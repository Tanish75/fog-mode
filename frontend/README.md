# Fog Mode — Frontend

Indian railway departure-board web app for checking two-train winter fog connections (`React + Vite + TypeScript + Tailwind CSS`).

## Run locally
```bash
npm install
npm test        # runs Vitest connection logic tests
npm run dev     # starts Vite dev server
```

## Build
```bash
npm run build
```

## Architecture
- `src/data/trains.json` — 20 Indian corridor trains (Delhi, Agra, Jhansi, Kanpur, Lucknow, Prayagraj, Varanasi, Patna).
- `src/lib/connection.ts` — pure connection math (`actualArrivalA`, `buffer`, `margin`, `SAFE | TIGHT | AT RISK | MISSED`, midnight crossover, fallback train sorting).
- `src/api/delayProvider.ts` — `DelayProvider` interface + deterministic `MockDelayProvider` scaled by `FogIntensity`. Replace `getDelay()` with `fetch(\`\${VITE_API_URL}/...\`)` for live AWS API Gateway + Lambda.
- `src/api/snsAdapter.ts` — adapter stub for Amazon SNS margin threshold alerts.
