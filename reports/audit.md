# Fog Mode — Repository Audit Report

**Audit Date:** 2026-12-18  
**Scope:** Full repository (`services/api`, `frontend`, `scripts`, `template.yaml`, legacy `backend/`)

## 1. What Works
- **AWS Infrastructure (`template.yaml`):** API Gateway HTTP API, `ApiFunction` (Node 20 TS), `DelayUpdaterFunction` (EventBridge `rate(1 minute)`), S3 `TimetableBucket`, and 4 DynamoDB tables (`Delays`, `Alerts`, `Config`, `Events`) are deployed and live in `ap-south-1`.
- **Dataset Pipeline (`scripts/build-data.ts`):** Parses CC0 `datameet/railways` + modern Northern Railway additions into `5,212` trains and `8,993` stations with Hindi station names.
- **Core UI (`frontend/`):** Light Indian Railways printed-ticket & yellow station-signage UI is wired to `src/api/client.ts` with zero hardcoded verdicts or local JSON data in the UI path.

## 2. Dead Code & Clutter Found
- **Legacy `backend/` directory:** Unused `.mjs` prototype (`api.mjs`, `monitor.mjs`, `riskEngine.mjs`, `stations.mjs`, `weather.mjs`) superseded by `services/api/`. **Action:** Delete `backend/`.
- **Compiled `scripts/build-data.mjs`:** Build artifact alongside `scripts/build-data.ts`. **Action:** Ignore/remove build artifact and run `build-data.ts` via `esbuild`/`tsx`.

## 3. Logic, API & Security Gaps to Fix
1. **Fuzzy Search:** `/trains/search` uses exact `.includes()` — misspellings like `"rajdani"` fail. **Fix:** Add edit-distance / subsequence fuzzy scoring.
2. **Connection Edge Cases:** `evaluateConnection` needs explicit handling for `trainA === trainB`, `changeStation` missing/invalid order, `actualArrivalA` multi-day / next-morning fallback date indicator, and huge/negative/missing delays.
3. **Alert System (Phase 4):** `POST /alerts` lacks disposable email rejection, per-email (3) & per-IP (10/hr) rate limits, SNS `SubscriptionFilterPolicy` on `alertId`, status polling (`PENDING_CONFIRMATION` → `ACTIVE` → `TRIGGERED` → `EXPIRED` → `UNSUBSCRIBED`), 10-min cooldown + conditional DynamoDB write, unsubscribe endpoint, `"Send test email"` (60s cooldown), SQS DLQ + CloudWatch Alarm, and email masking (`t***@gmail.com`).
4. **Ops & Observability:** Add 14-day CloudWatch LogGroup retention, API Gateway throttling (`ThrottlingBurstLimit` / `ThrottlingRateLimit`), and least-privilege IAM per Lambda.
5. **Testing & Docs:** Expand unit, endpoint integration, search latency (<300ms warm), frontend component, and Playwright E2E tests; run 30+ scenario experiments (`scripts/scenarios.ts`); add `LICENSE`, `THIRD_PARTY_DATA.md`, `.gitignore`, `.editorconfig`, CI workflow, `docs/demo-script.md`, `docs/writeup.md`, and `reports/FINAL.md`.
