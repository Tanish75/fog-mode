import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAW_DIR = path.join(__dirname, 'raw');
const OUT_DIR = path.join(__dirname, '..', 'data', 'generated');
const TRAINS_OUT_DIR = path.join(OUT_DIR, 'trains');

interface RawScheduleRow {
  id: number;
  train_number: string;
  train_name: string;
  station_code: string;
  station_name: string;
  arrival: string;
  departure: string;
  day: number | null;
}

interface RawTrainFeature {
  properties: {
    number: string;
    name: string;
    from_station_code: string;
    to_station_code: string;
  };
}

interface RawStationFeature {
  properties: {
    code: string;
    name: string;
  };
}

const STATION_HI_MAP: Record<string, string> = {
  NDLS: 'नई दिल्ली',
  DLI: 'दिल्ली',
  ANVT: 'आनंद विहार',
  NZM: 'हज़रत निज़ामुद्दीन',
  CNB: 'कानपुर सेंट्रल',
  LKO: 'लखनऊ चारबाग़',
  LJN: 'लखनऊ जंक्शन',
  PRYJ: 'प्रयागराज जंक्शन',
  ALD: 'प्रयागराज (इलाहाबाद)',
  BSB: 'वाराणसी जंक्शन',
  PNBE: 'पटना जंक्शन',
  AGC: 'आगरा कैंट',
  JHS: 'झाँसी',
  VGLJ: 'वीरांगना लक्ष्मीबाई झाँसी',
  GZB: 'ग़ाज़ियाबाद',
  ALJN: 'अलीगढ़',
  TDL: 'टूंडला',
  MB: 'मुरादाबाद',
  BE: 'बरेली',
  GKP: 'गोरखपुर',
  UMB: 'अंबाला कैंट',
  ASR: 'अमृतसर',
  CDG: 'चंडीगढ़',
  DDN: 'देहरादून',
  HW: 'हरिद्वार',
  JAT: 'जम्मू तवी',
  HWH: 'हावड़ा',
  CSMT: 'मुंबई छत्रपति शिवाजी टर्मिनस',
  BCT: 'मुंबई सेंट्रल',
  SBC: 'बेंगलुरु',
  MAS: 'चेन्नई सेंट्रल',
  JP: 'जयपुर',
  ADI: 'अहमदाबाद',
  BPL: 'भोपाल',
};

const MODERN_NORTHERN_TRAINS = [
  {
    number: '22436',
    name: 'New Delhi - Varanasi Vande Bharat Express',
    nameHi: 'नई दिल्ली - वाराणसी वंदे भारत एक्सप्रेस',
    stops: [
      { station: 'New Delhi', code: 'NDLS', arr: '06:00', dep: '06:00', day: 1, platform: '16' },
      { station: 'Kanpur Central', code: 'CNB', arr: '10:08', dep: '10:13', day: 1, platform: '01' },
      { station: 'Prayagraj Jn', code: 'PRYJ', arr: '12:08', dep: '12:13', day: 1, platform: '01' },
      { station: 'Varanasi Jn', code: 'BSB', arr: '14:00', dep: '14:00', day: 1, platform: '04' },
    ],
  },
  {
    number: '22435',
    name: 'Varanasi - New Delhi Vande Bharat Express',
    nameHi: 'वाराणसी - नई दिल्ली वंदे भारत एक्सप्रेस',
    stops: [
      { station: 'Varanasi Jn', code: 'BSB', arr: '15:00', dep: '15:00', day: 1, platform: '04' },
      { station: 'Prayagraj Jn', code: 'PRYJ', arr: '16:30', dep: '16:35', day: 1, platform: '01' },
      { station: 'Kanpur Central', code: 'CNB', arr: '18:30', dep: '18:35', day: 1, platform: '01' },
      { station: 'New Delhi', code: 'NDLS', arr: '23:00', dep: '23:00', day: 1, platform: '16' },
    ],
  },
  {
    number: '22426',
    name: 'Anand Vihar - Ayodhya Cantt Vande Bharat Express',
    nameHi: 'आनंद विहार - अयोध्या कैंट वंदे भारत एक्सप्रेस',
    stops: [
      { station: 'Anand Vihar Terminal', code: 'ANVT', arr: '06:10', dep: '06:10', day: 1, platform: '01' },
      { station: 'Kanpur Central', code: 'CNB', arr: '10:30', dep: '10:35', day: 1, platform: '03' },
      { station: 'Lucknow Charbagh', code: 'LKO', arr: '11:45', dep: '11:50', day: 1, platform: '02' },
      { station: 'Ayodhya Cantt', code: 'AYC', arr: '14:30', dep: '14:30', day: 1, platform: '01' },
    ],
  },
  {
    number: '22416',
    name: 'New Delhi - Varanasi Vande Bharat (Evening)',
    nameHi: 'नई दिल्ली - वाराणसी वंदे भारत एक्सप्रेस',
    stops: [
      { station: 'New Delhi', code: 'NDLS', arr: '15:00', dep: '15:00', day: 1, platform: '14' },
      { station: 'Kanpur Central', code: 'CNB', arr: '19:12', dep: '19:17', day: 1, platform: '02' },
      { station: 'Prayagraj Jn', code: 'PRYJ', arr: '21:10', dep: '21:15', day: 1, platform: '02' },
      { station: 'Varanasi Jn', code: 'BSB', arr: '23:05', dep: '23:05', day: 1, platform: '05' },
    ],
  },
  {
    number: '12004',
    name: 'Lucknow Swarna Shatabdi Express',
    nameHi: 'लखनऊ स्वर्ण शताब्दी एक्सप्रेस',
    stops: [
      { station: 'New Delhi', code: 'NDLS', arr: '06:10', dep: '06:10', day: 1, platform: '01' },
      { station: 'Ghaziabad', code: 'GZB', arr: '06:40', dep: '06:42', day: 1, platform: '02' },
      { station: 'Aligarh Jn', code: 'ALJN', arr: '07:45', dep: '07:47', day: 1, platform: '02' },
      { station: 'Tundla Jn', code: 'TDL', arr: '08:38', dep: '08:40', day: 1, platform: '01' },
      { station: 'Kanpur Central', code: 'CNB', arr: '11:20', dep: '11:25', day: 1, platform: '02' },
      { station: 'Lucknow Charbagh', code: 'LKO', arr: '12:55', dep: '12:55', day: 1, platform: '01' },
    ],
  },
];

function toHindiTrainHint(name: string): string | undefined {
  const lower = name.toLowerCase();
  if (lower.includes('rajdhani')) return name.replace(/rajdhani/i, 'राजधानी');
  if (lower.includes('shatabdi')) return name.replace(/shatabdi/i, 'शताब्दी');
  if (lower.includes('vande bharat')) return name.replace(/vande bharat/i, 'वंदे भारत');
  if (lower.includes('duronto')) return name.replace(/duronto/i, 'दुरंतो');
  if (lower.includes('garib rath')) return name.replace(/garib rath/i, 'गरीब रथ');
  if (lower.includes('kanpur')) return name.replace(/kanpur/i, 'कानपुर');
  if (lower.includes('lucknow')) return name.replace(/lucknow/i, 'लखनऊ');
  return undefined;
}

function normalizeHHMM(val: string | null | undefined, fallback: string): string {
  if (!val || val === 'None' || val === 'null') return fallback;
  const parts = String(val).trim().split(':');
  if (parts.length >= 2) {
    const h = parts[0].padStart(2, '0');
    const m = parts[1].padStart(2, '0');
    if (/^\d{2}$/.test(h) && /^\d{2}$/.test(m)) return `${h}:${m}`;
  }
  return fallback;
}

function deterministicPlatform(trainNo: string, stationCode: string): string {
  let h = 0;
  const s = `${trainNo}:${stationCode}`;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 12;
  return String((h % 10) + 1).padStart(2, '0');
}

function main() {
  console.log('Reading raw datameet/railways files...');
  const rawTrains = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'trains.json'), 'utf8'));
  const rawStations = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'stations.json'), 'utf8'));
  const rawSchedules: RawScheduleRow[] = JSON.parse(
    fs.readFileSync(path.join(RAW_DIR, 'schedules.json'), 'utf8')
  );

  const trainFeatures: RawTrainFeature[] = rawTrains.features || rawTrains;
  const stationFeatures: RawStationFeature[] = rawStations.features || rawStations;

  const trainMeta = new Map<string, { name: string; fromCode: string; toCode: string }>();
  for (const f of trainFeatures) {
    const p = f.properties;
    if (!p?.number) continue;
    trainMeta.set(String(p.number).trim(), {
      name: String(p.name || p.number).trim(),
      fromCode: String(p.from_station_code || '').trim(),
      toCode: String(p.to_station_code || '').trim(),
    });
  }

  const stationMap = new Map<string, { code: string; name: string; nameHi?: string }>();
  for (const f of stationFeatures) {
    const p = f.properties;
    if (!p?.code) continue;
    const code = String(p.code).trim().toUpperCase();
    const name = String(p.name || code).trim();
    stationMap.set(code, {
      code,
      name,
      ...(STATION_HI_MAP[code] ? { nameHi: STATION_HI_MAP[code] } : {}),
    });
  }

  // Group schedule rows by train_number
  const schedulesByTrain = new Map<string, RawScheduleRow[]>();
  for (const row of rawSchedules) {
    const num = String(row.train_number || '').trim();
    if (!num) continue;
    if (!schedulesByTrain.has(num)) schedulesByTrain.set(num, []);
    schedulesByTrain.get(num)!.push(row);

    const sc = String(row.station_code || '').trim().toUpperCase();
    if (sc && !stationMap.has(sc)) {
      stationMap.set(sc, {
        code: sc,
        name: String(row.station_name || sc).trim(),
        ...(STATION_HI_MAP[sc] ? { nameHi: STATION_HI_MAP[sc] } : {}),
      });
    }
  }

  fs.mkdirSync(TRAINS_OUT_DIR, { recursive: true });

  const trainsIndex: {
    number: string;
    name: string;
    nameHi?: string;
    fromCode: string;
    toCode: string;
    stationNames: string;
  }[] = [];

  const stationTrains: Record<string, { trainNo: string; arr: string; dep: string }[]> = {};

  for (const [num, rows] of schedulesByTrain.entries()) {
    rows.sort((a, b) => {
      const da = a.day ?? 1;
      const db = b.day ?? 1;
      if (da !== db) return da - db;
      const ta = normalizeHHMM(a.departure, normalizeHHMM(a.arrival, '00:00'));
      const tb = normalizeHHMM(b.departure, normalizeHHMM(b.arrival, '00:00'));
      return ta.localeCompare(tb);
    });

    const stops = rows.map((r) => {
      const code = String(r.station_code || '').trim().toUpperCase();
      const depNorm = normalizeHHMM(r.departure, normalizeHHMM(r.arrival, '00:00'));
      const arrNorm = normalizeHHMM(r.arrival, depNorm);
      const stInfo = stationMap.get(code);
      return {
        station: stInfo?.name || String(r.station_name || code).trim(),
        code,
        arr: arrNorm,
        dep: depNorm,
        day: r.day ?? 1,
        platform: deterministicPlatform(num, code),
      };
    });

    if (stops.length < 2) continue;

    const meta = trainMeta.get(num);
    const name = meta?.name || String(rows[0].train_name || num).trim();
    const fromCode = meta?.fromCode || stops[0].code;
    const toCode = meta?.toCode || stops[stops.length - 1].code;
    const nameHi = toHindiTrainHint(name);

    trainsIndex.push({
      number: num,
      name,
      ...(nameHi ? { nameHi } : {}),
      fromCode,
      toCode,
      stationNames: stops.slice(0, 6).map((s) => `${s.station} ${s.code}`).join(' '),
    });

    fs.writeFileSync(
      path.join(TRAINS_OUT_DIR, `${num}.json`),
      JSON.stringify({ number: num, name, ...(nameHi ? { nameHi } : {}), stops })
    );

    for (const stop of stops) {
      if (!stationTrains[stop.code]) stationTrains[stop.code] = [];
      stationTrains[stop.code].push({
        trainNo: num,
        arr: stop.arr,
        dep: stop.dep,
      });
    }
  }

  // Ensure modern station codes (PRYJ, VGLJ, AYC) exist in stations.json
  if (!stationMap.has('PRYJ')) {
    stationMap.set('PRYJ', { code: 'PRYJ', name: 'Prayagraj Jn', nameHi: STATION_HI_MAP.PRYJ });
  }
  if (!stationMap.has('VGLJ')) {
    stationMap.set('VGLJ', { code: 'VGLJ', name: 'Virangana Lakshmibai Jhansi', nameHi: STATION_HI_MAP.VGLJ });
  }
  if (!stationMap.has('AYC')) {
    stationMap.set('AYC', { code: 'AYC', name: 'Ayodhya Cantt' });
  }

  // Add/update modern Northern Railway trains (Vande Bharat, Swarna Shatabdi)
  const existingNums = new Set(trainsIndex.map((t) => t.number));
  for (const mt of MODERN_NORTHERN_TRAINS) {
    if (!existingNums.has(mt.number)) {
      trainsIndex.unshift({
        number: mt.number,
        name: mt.name,
        nameHi: mt.nameHi,
        fromCode: mt.stops[0].code,
        toCode: mt.stops[mt.stops.length - 1].code,
        stationNames: mt.stops.map((s) => `${s.station} ${s.code}`).join(' '),
      });
    }
    fs.writeFileSync(
      path.join(TRAINS_OUT_DIR, `${mt.number}.json`),
      JSON.stringify({ number: mt.number, name: mt.name, nameHi: mt.nameHi, stops: mt.stops })
    );
    for (const st of mt.stops) {
      if (!stationTrains[st.code]) stationTrains[st.code] = [];
      if (!stationTrains[st.code].some((e) => e.trainNo === mt.number)) {
        stationTrains[st.code].push({ trainNo: mt.number, arr: st.arr, dep: st.dep });
      }
    }
  }

  // Alias ALD -> PRYJ and JHS -> VGLJ in stationTrains so modern codes find all legacy Northern trains too
  if (stationTrains.ALD && stationTrains.PRYJ) {
    const seen = new Set(stationTrains.PRYJ.map((e) => e.trainNo));
    for (const e of stationTrains.ALD) {
      if (!seen.has(e.trainNo)) stationTrains.PRYJ.push(e);
    }
  }
  if (stationTrains.JHS && stationTrains.VGLJ) {
    const seen = new Set(stationTrains.VGLJ.map((e) => e.trainNo));
    for (const e of stationTrains.JHS) {
      if (!seen.has(e.trainNo)) stationTrains.VGLJ.push(e);
    }
  }

  const stationsList = Array.from(stationMap.values());

  fs.writeFileSync(path.join(OUT_DIR, 'trains-index.json'), JSON.stringify(trainsIndex));
  fs.writeFileSync(path.join(OUT_DIR, 'station-trains.json'), JSON.stringify(stationTrains));
  fs.writeFileSync(path.join(OUT_DIR, 'stations.json'), JSON.stringify(stationsList));

  console.log(`Built timetable dataset in ${OUT_DIR}:`);
  console.log(`  Trains:   ${trainsIndex.length}`);
  console.log(`  Stations: ${stationsList.length}`);

  if (trainsIndex.length < 1000) {
    console.error('ERROR: Dataset has fewer than 1000 trains! Stopping.');
    process.exit(1);
  }
}

main();
