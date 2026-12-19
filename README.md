# Fog Mode

**Know before you leave home whether North Indian winter fog will make you miss your connecting train — and which next service you can actually catch.**

In December and January, dense fog across the Indo-Gangetic plain delays trains by hours. Students and travelers taking a two-leg journey (e.g., New Delhi → Kanpur Central → Lucknow) often find out too late that their connection is impossible, leaving them stranded on a freezing platform at 3 AM. **Fog Mode** computes your real-time transfer margin, shows an honest arrival uncertainty window, lists feasible onward trains, and sends automated email alerts via Amazon SNS before you panic.

---

## Live Deployment

- **Frontend (Amazon S3 Static Website):** http://fog-mode-ui-314944603749.s3-website.ap-south-1.amazonaws.com
- **Backend API (Amazon API Gateway HTTP API):** https://u21l3xz978.execute-api.ap-south-1.amazonaws.com

---

## Features

- **5,212 Trains & 8,993 Stations:** Full Indian Railways timetable indexed in Amazon S3 (from the CC0 DataMeet dataset, enriched with modern Vande Bharat/Shatabdi corridors and updated codes like `PRYJ` and `VGLJ`).
- **Fuzzy & Bilingual Search:** Search by train number, partial name, common misspellings (`rajdani`), or Hindi Devanagari (`कानपुर`, `नई दिल्ली`).
- **Connection Margin & Uncertainty Engine:** Handles midnight and multi-day crossovers, platform-walk sliders (`5–30 min`), and classifies transfers into **SAFE** (`>= 15m`), **TIGHT** (`5–14m`), **AT RISK** (`0–4m`), and **MISSED** (`< 0m`).
- **Patchy Data Honesty:** Displays a *Simulated delay data* badge, arrival uncertainty range, and stale-data confidence indicator.
- **Next Feasible Services:** Lists onward trains from the change station to your destination, marking each as *You'd make it* or *You'd miss it* and highlighting the best backup option.
- **Automated Email Alerts (Amazon SNS):**
  - Client & server email validation (rejects malformed/disposable addresses), max 3 active alerts per email, 10 alert creations/IP/hour rate limit.
  - Per-alert SNS `SubscriptionFilterPolicy` on `alertId`, confirmation polling (`PENDING_CONFIRMATION` → `ACTIVE`), *Send test email* (60s cooldown), and one-click *Unsubscribe* (deletes data).
  - Deduplicated notifications (10-minute cooldown + conditional DynamoDB writes) + SQS Dead-Letter Queue & CloudWatch Alarm.
- **Live AWS Activity Log:** Displays real DynamoDB-backed events tagged by AWS service (`EventBridge`, `Lambda`, `DynamoDB`, `SNS`).

---

## Architecture

```mermaid
flowchart LR
  User["Traveler Browser (React + Vite on S3)"] -->|HTTPS + CORS| APIGW["Amazon API Gateway (HTTP API)"]
  APIGW --> ApiLambda["AWS Lambda: ApiFunction (Node 20)"]
  ApiLambda -->|Cold-start cache| S3["Amazon S3 (5,212 Trains JSON)"]
  ApiLambda -->|Read/Write| DDB["Amazon DynamoDB (Delays, Alerts, Config, Events)"]
  ApiLambda -->|Subscribe / Test / Unsubscribe| SNS["Amazon SNS (FogAlertTopic)"]

  EB["Amazon EventBridge (rate: 1 minute)"] --> UpdaterLambda["AWS Lambda: DelayUpdaterFunction"]
  UpdaterLambda -->|Update delays & evaluate alerts| DDB
  UpdaterLambda -->|Filtered alert email| SNS
  UpdaterLambda -->|Failed invocations| DLQ["Amazon SQS (DelayUpdaterDLQ)"]
  DLQ --> CW["CloudWatch Alarm"]
```

### How Each AWS Service Is Used
- **Amazon S3:** Hosts the built React frontend (`dist/`) and the 5,212-train JSON timetable archive (`trains-index.json`, `stations.json`, `station-trains.json`, `trains/*.json`).
- **Amazon API Gateway (HTTP API):** Routes REST endpoints with stage throttling (`100` burst / `50` req/s) and CORS.
- **AWS Lambda (Node.js 20 / TypeScript):**
  - `ApiFunction`: Serves search, connection checks, alert lifecycle, fog config, and `/events` with Zod validation.
  - `DelayUpdaterFunction`: Runs every 1 minute to update simulated fog delays and dispatch SNS alerts.
- **Amazon DynamoDB:** Pay-per-request tables for `Delays` (6h TTL), `Alerts` (18h TTL + email GSI), `Config`, and `Events` (last 50 live activity items).
- **Amazon EventBridge:** Triggers `DelayUpdaterFunction` every 1 minute.
- **Amazon SNS:** Sends plain-language email alerts scoped to each user via `SubscriptionFilterPolicy`.
- **Amazon SQS + CloudWatch:** Captures failed `DelayUpdater` events in `DelayUpdaterDLQ` with a CloudWatch Alarm and 14-day Lambda log retention.

---

## Setup, Test & Deploy

### Prerequisites
- Node.js 20+
- AWS CLI v2 & AWS SAM CLI configured with credentials

### Local Development
```bash
# 1. Backend tests & typecheck
cd services/api
npm ci
npm run typecheck
npm test

# 2. Frontend dev server & tests
cd ../../frontend
npm ci
npm run test:unit
npm run dev
```

### Deploy to AWS
```bash
# Build & deploy SAM stack
sam build
sam deploy --stack-name fog-mode-app --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM

# Build & sync frontend to S3
cd frontend
npm run build
aws s3 sync dist/ s3://fog-mode-ui-314944603749/ --delete --region ap-south-1
```

---

## Environment Variables
See [`.env.example`](.env.example) for all frontend (`VITE_API_URL`) and Lambda runtime variables (`TIMETABLE_BUCKET`, `DELAYS_TABLE`, `ALERTS_TABLE`, `CONFIG_TABLE`, `EVENTS_TABLE`, `SNS_TOPIC_ARN`).

---

## API Reference

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Service status, loaded train/station counts, fog intensity |
| `GET` | `/trains/search?q=&limit=50` | Fuzzy & Hindi search across 5,212 trains |
| `GET` | `/trains/{number}` | Full stop list for a train |
| `GET` | `/stations/search?q=` | Fuzzy & Hindi station search |
| `GET` | `/stations/{code}/trains?after=HH:MM&to=CODE` | Onward trains (supports `PRYJ`/`ALD`, `VGLJ`/`JHS` aliases) |
| `GET` | `/delay/{trainNo}/{stationCode}` | Current simulated delay + freshness |
| `POST` | `/connection/check` | Evaluates transfer verdict, margin, uncertainty, and next options |
| `POST` | `/alerts` | Creates SNS email alert (`PENDING_CONFIRMATION`) |
| `GET` | `/alerts/{alertId}` | Polls SNS subscription confirmation status |
| `POST` | `/alerts/{alertId}/test` | Sends a sample test email (60s cooldown) |
| `GET` | `/alerts/{alertId}/unsubscribe` | Unsubscribes SNS & deletes alert data |
| `GET/PUT` | `/config/fog` | Reads or sets fog intensity (`clear` / `light` / `dense`) |
| `GET` | `/events` | Returns last 50 DynamoDB activity log entries |

---

## Testing & Scenario Verification

- **Backend Unit & Integration Tests (`services/api`):** `npm test` — 3 files, 12 tests passed (verdict boundaries `15/14/5/4/0/-1`, midnight/multi-day crossovers, invalid routes, zero/negative/24h+/missing delays, fuzzy & Hindi search, endpoint validation & SNS alert trigger).
- **Frontend Component Tests (`frontend`):** `npm run test:unit` — 1 file, 4 tests passed (`TicketResult` all 4 verdicts in EN/HI + simulated badge + patchy warning, `TrainCombobox`, `AlertStrip` email validation & privacy note).
- **Live Scenario Suite (`scripts/scenarios.ts`):** 29/30 passed against the deployed API (average score **4.77 / 5.00**; see `reports/scenarios.md`).

---

## Cost Estimate (AWS Free Tier)
- **Lambda + API Gateway + EventBridge:** Well within 1M free requests/month and 43,200 scheduled invocations/month.
- **DynamoDB (On-Demand) + S3 + SNS (Email):** Negligible (< \$0.50/month even outside free tier).

---

## Known Limitations & Future Work
- **Simulated Delays:** Delays are generated by `DelayUpdaterFunction` behind a swappable `getDelay()` interface; real-time NTES/RailYatri feeds can be plugged in without changing the UI or connection engine.
- **Timetable Accuracy:** Static schedule data is sourced from the public CC0 DataMeet dataset plus enriched Northern Railway corridors; always verify live departures before travel.
- **Email Confirmation & Granularity:** Amazon SNS requires clicking the inbox confirmation link before alerts become `ACTIVE`, and EventBridge evaluates alerts on a 1-minute cadence.

---

## License
MIT — see [`LICENSE`](LICENSE) and [`THIRD_PARTY_DATA.md`](THIRD_PARTY_DATA.md).
