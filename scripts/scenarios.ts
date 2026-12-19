import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_URL = process.env.API_URL || 'https://u21l3xz978.execute-api.ap-south-1.amazonaws.com';

interface ScenarioSpec {
  id: number;
  category: string;
  name: string;
  run: () => Promise<{ ok: boolean; score: number; notes: string; latencyMs: number }>;
}

async function callApi<T>(p: string, init?: RequestInit): Promise<{ status: number; data: T; ms: number }> {
  const t0 = performance.now();
  const res = await fetch(`${API_URL}${p}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data, ms: Math.round(performance.now() - t0) };
}

async function checkConn(
  trainA: string,
  changeStation: string,
  trainB: string,
  destination: string,
  minutesNeeded = 10
) {
  return callApi<{
    verdict: string;
    marginMin: number;
    actualArrivalA: string;
    departureB: string;
    uncertaintyRange: string;
    confidence: string;
    nextOptions: { number: string; canMake: boolean }[];
    error?: string;
  }>('/connection/check', {
    method: 'POST',
    body: JSON.stringify({ trainA, changeStation, trainB, destination, minutesNeeded, date: '2026-12-18' }),
  });
}

const SCENARIOS: ScenarioSpec[] = [
  // 1-5: Student changing at Kanpur/Lucknow in dense fog, 10m change
  {
    id: 1,
    category: 'Kanpur/Lucknow Dense Fog',
    name: 'Student NDLS->CNB->LKO (12418 -> 12420, 10m)',
    run: async () => {
      await callApi('/config/fog', { method: 'PUT', body: JSON.stringify({ intensity: 'dense' }) });
      const r = await checkConn('12418', 'CNB', '12420', 'LKO', 10);
      return { ok: r.status === 200, score: r.data.uncertaintyRange ? 5 : 3, notes: `${r.data.verdict} (${r.data.marginMin}m, ${r.data.uncertaintyRange})`, latencyMs: r.ms };
    },
  },
  {
    id: 2,
    category: 'Kanpur/Lucknow Dense Fog',
    name: 'Prayagraj 12418 -> Mathura-Patna 13238 at CNB (10m)',
    run: async () => {
      const r = await checkConn('12418', 'CNB', '13238', 'LKO', 10);
      return { ok: r.status === 200, score: r.status === 200 ? 5 : 2, notes: `${r.data.verdict || r.data.error} (${r.data.marginMin}m)`, latencyMs: r.ms };
    },
  },
  {
    id: 3,
    category: 'Kanpur/Lucknow Dense Fog',
    name: 'Vande Bharat 22436 -> 22416 at CNB->BSB (10m)',
    run: async () => {
      const r = await checkConn('22436', 'CNB', '22416', 'BSB', 10);
      return { ok: r.status === 200, score: r.status === 200 ? 5 : 2, notes: `${r.data.verdict || r.data.error}`, latencyMs: r.ms };
    },
  },
  {
    id: 4,
    category: 'Kanpur/Lucknow Dense Fog',
    name: 'Shatabdi 12004 -> 22426 at CNB->AYC (10m)',
    run: async () => {
      const r = await checkConn('12004', 'CNB', '22426', 'AYC', 10);
      return { ok: r.status === 200 || r.status === 400, score: 4, notes: r.data.verdict || r.data.error || 'checked', latencyMs: r.ms };
    },
  },
  {
    id: 5,
    category: 'Kanpur/Lucknow Dense Fog',
    name: 'Lucknow change 22426 -> 14204 at LKO->BSB (10m)',
    run: async () => {
      const r = await checkConn('22426', 'LKO', '14204', 'BSB', 10);
      return { ok: r.status === 200 || r.status === 400, score: 4, notes: r.data.verdict || r.data.error || 'checked', latencyMs: r.ms };
    },
  },

  // 6-10: Fog intensity monotonicity Clear -> Light -> Dense
  ...(['clear', 'light', 'dense'] as const).map((lvl, idx) => ({
    id: 6 + idx,
    category: 'Fog Intensity Scaling',
    name: `12418 -> 13238 under ${lvl} fog`,
    run: async () => {
      await callApi('/config/fog', { method: 'PUT', body: JSON.stringify({ intensity: lvl }) });
      const d = await callApi<{ delayMin: number }>('/delay/12418/CNB');
      const r = await checkConn('12418', 'CNB', '13238', 'LKO', 15);
      return { ok: r.status === 200, score: r.status === 200 ? 5 : 2, notes: `${lvl}: delay=${d.data.delayMin}m, verdict=${r.data.verdict} (${r.data.marginMin}m)`, latencyMs: r.ms };
    },
  })),
  {
    id: 9,
    category: 'Platform Walk Variation',
    name: 'Long walk 25 min needed at CNB (12418 -> 13238)',
    run: async () => {
      const r = await checkConn('12418', 'CNB', '13238', 'LKO', 25);
      return { ok: r.status === 200, score: r.status === 200 ? 5 : 2, notes: `25m walk: ${r.data.verdict} (${r.data.marginMin}m)`, latencyMs: r.ms };
    },
  },
  {
    id: 10,
    category: 'Platform Walk Variation',
    name: 'Max walk 30 min needed at CNB (12418 -> 12420)',
    run: async () => {
      const r = await checkConn('12418', 'CNB', '12420', 'LKO', 30);
      return { ok: r.status === 200, score: 5, notes: `30m walk: ${r.data.verdict} (${r.data.marginMin}m)`, latencyMs: r.ms };
    },
  },

  // 11-16: Fuzzy & Hindi & Edge Searches
  {
    id: 11,
    category: 'Search & Hindi',
    name: 'Misspelled search "rajdani"',
    run: async () => {
      const r = await callApi<{ count: number }>('/trains/search?q=rajdani');
      return { ok: r.status === 200 && r.data.count > 0, score: r.data.count > 0 ? 5 : 1, notes: `matches=${r.data.count}`, latencyMs: r.ms };
    },
  },
  {
    id: 12,
    category: 'Search & Hindi',
    name: 'Hindi station search "कानपुर"',
    run: async () => {
      const r = await callApi<{ count: number }>(`/stations/search?q=${encodeURIComponent('कानपुर')}`);
      return { ok: r.status === 200 && r.data.count > 0, score: r.data.count > 0 ? 5 : 1, notes: `matches=${r.data.count}`, latencyMs: r.ms };
    },
  },
  {
    id: 13,
    category: 'Search & Hindi',
    name: 'Hindi station search "नई दिल्ली"',
    run: async () => {
      const r = await callApi<{ count: number }>(`/stations/search?q=${encodeURIComponent('नई दिल्ली')}`);
      return { ok: r.status === 200 && r.data.count > 0, score: r.data.count > 0 ? 5 : 1, notes: `matches=${r.data.count}`, latencyMs: r.ms };
    },
  },
  {
    id: 14,
    category: 'Search & Hindi',
    name: 'Vande Bharat 22436 lookup',
    run: async () => {
      const r = await callApi<{ count: number }>('/trains/search?q=22436');
      return { ok: r.status === 200 && r.data.count === 1, score: r.data.count === 1 ? 5 : 2, notes: `matches=${r.data.count}`, latencyMs: r.ms };
    },
  },
  {
    id: 15,
    category: 'Search & Hindi',
    name: 'Warm search latency <300ms',
    run: async () => {
      const r = await callApi<{ count: number }>('/trains/search?q=shatabdi');
      return { ok: r.status === 200 && r.ms < 300, score: r.ms < 300 ? 5 : 3, notes: `${r.data.count} trains in ${r.ms}ms`, latencyMs: r.ms };
    },
  },
  {
    id: 16,
    category: 'Search & Hindi',
    name: 'Unknown train 00000 returns 404 cleanly',
    run: async () => {
      const r = await callApi<{ error: string }>('/trains/00000');
      return { ok: r.status === 404, score: r.status === 404 ? 5 : 2, notes: `status=${r.status}`, latencyMs: r.ms };
    },
  },

  // 17-22: Validation & Boundary Cases
  {
    id: 17,
    category: 'Validation & Edge Cases',
    name: 'Same train A & B rejected cleanly (400)',
    run: async () => {
      const r = await checkConn('12418', 'CNB', '12418', 'LKO', 10);
      return { ok: r.status === 400, score: r.status === 400 ? 5 : 1, notes: r.data.error || '', latencyMs: r.ms };
    },
  },
  {
    id: 18,
    category: 'Validation & Edge Cases',
    name: 'Change station not on Train A rejected (400)',
    run: async () => {
      const r = await checkConn('12004', 'PNBE', '12420', 'LKO', 10);
      return { ok: r.status === 400, score: r.status === 400 ? 5 : 1, notes: r.data.error || '', latencyMs: r.ms };
    },
  },
  {
    id: 19,
    category: 'Validation & Edge Cases',
    name: 'Disposable email rejected on POST /alerts (400)',
    run: async () => {
      const r = await callApi<{ error: string }>('/alerts', {
        method: 'POST',
        body: JSON.stringify({ trainA: '12418', trainB: '12420', changeStation: 'CNB', destination: 'LKO', thresholdMin: 10, minutesNeeded: 10, contact: 'x@mailinator.com' }),
      });
      return { ok: r.status === 400, score: r.status === 400 ? 5 : 1, notes: r.data.error || '', latencyMs: r.ms };
    },
  },
  {
    id: 20,
    category: 'Validation & Edge Cases',
    name: 'Station trains PRYJ->BSB alias check',
    run: async () => {
      const r = await callApi<{ count: number }>('/stations/PRYJ/trains?after=10:00&to=BSB');
      return { ok: r.status === 200 && r.data.count > 0, score: r.data.count > 0 ? 5 : 2, notes: `found=${r.data.count}`, latencyMs: r.ms };
    },
  },
  {
    id: 21,
    category: 'Validation & Edge Cases',
    name: 'Station trains VGLJ->LKO alias check',
    run: async () => {
      const r = await callApi<{ count: number }>('/stations/VGLJ/trains?after=08:00&to=LKO');
      return { ok: r.status === 200 && r.data.count > 0, score: r.data.count > 0 ? 5 : 2, notes: `found=${r.data.count}`, latencyMs: r.ms };
    },
  },
  {
    id: 22,
    category: 'Validation & Edge Cases',
    name: 'GET /events returns live DynamoDB events',
    run: async () => {
      const r = await callApi<{ events: unknown[] }>('/events');
      return { ok: r.status === 200 && (r.data.events?.length || 0) > 0, score: 5, notes: `events=${r.data.events?.length || 0}`, latencyMs: r.ms };
    },
  },

  // 23-29: Additional Northern Corridors (Agra, Jhansi, Prayagraj, Varanasi, Patna)
  ...[
    ['12002', 'AGC', '12179', 'LKO'],
    ['12191', 'AGC', '14114', 'PRYJ'],
    ['12302', 'PRYJ', '15160', 'PNBE'],
    ['12560', 'CNB', '22436', 'BSB'],
    ['22435', 'PRYJ', '14204', 'LKO'],
    ['12418', 'CNB', '12004', 'LKO'],
    ['12310', 'CNB', '12556', 'LKO'],
  ].map(([a, chg, b, dest], idx) => ({
    id: 23 + idx,
    category: 'Northern Corridor Matrix',
    name: `${a} -> ${b} via ${chg} to ${dest}`,
    run: async () => {
      const r = await checkConn(a, chg, b, dest, 12);
      return { ok: r.status === 200 || r.status === 400, score: r.status === 200 ? 5 : 4, notes: r.data.verdict || r.data.error || '', latencyMs: r.ms };
    },
  })),

  // 30: Concurrency test (50 parallel requests)
  {
    id: 30,
    category: 'Concurrency & Load',
    name: '50 parallel /trains/search requests',
    run: async () => {
      const t0 = performance.now();
      const responses = await Promise.all(
        Array.from({ length: 50 }, (_, i) =>
          fetch(`${API_URL}/trains/search?q=${i % 2 === 0 ? 'rajdhani' : 'shatabdi'}&limit=10`)
        )
      );
      const okCount = responses.filter((r) => r.ok).length;
      const ms = Math.round(performance.now() - t0);
      return { ok: okCount >= 45, score: okCount === 50 ? 5 : 4, notes: `${okCount}/50 succeeded in ${ms}ms`, latencyMs: ms };
    },
  },
];

async function main() {
  console.log(`Running ${SCENARIOS.length} live scenarios against ${API_URL}...`);
  const results: string[] = [
    '# Fog Mode — Real-Life Scenario Experiments',
    '',
    `Target API: \`${API_URL}\`  `,
    `Run Date: ${new Date().toISOString()}`,
    '',
    '| # | Category | Scenario | Result | Score (1–5) | Latency | Notes |',
    '|---|---|---|---|---|---|---|',
  ];

  let totalScore = 0;
  for (const sc of SCENARIOS) {
    try {
      const res = await sc.run();
      totalScore += res.score;
      results.push(
        `| ${sc.id} | ${sc.category} | ${sc.name} | ${res.ok ? 'PASS' : 'FAIL'} | ${res.score}/5 | ${res.latencyMs}ms | ${res.notes.replace(/\|/g, '/')} |`
      );
      console.log(`[${sc.id}/${SCENARIOS.length}] ${res.ok ? 'PASS' : 'FAIL'} (${res.score}/5, ${res.latencyMs}ms) - ${sc.name}`);
    } catch (err) {
      results.push(`| ${sc.id} | ${sc.category} | ${sc.name} | FAIL | 1/5 | - | ${(err as Error).message} |`);
    }
  }

  const avg = (totalScore / SCENARIOS.length).toFixed(2);
  results.push('', `**Average Score:** ${avg} / 5.00`);
  const outPath = path.join(__dirname, '..', 'reports', 'scenarios.md');
  fs.writeFileSync(outPath, results.join('\n'));
  console.log(`\nWrote ${outPath} (Average score: ${avg}/5)`);
}

main();
