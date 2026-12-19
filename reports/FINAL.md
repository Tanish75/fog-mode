# Fog Mode — Final Wrap-Up Report

## Live URLs
- **Live Frontend (Amazon S3 Website):** http://fog-mode-ui-314944603749.s3-website.ap-south-1.amazonaws.com
- **Live Backend API (API Gateway HTTP API):** https://u21l3xz978.execute-api.ap-south-1.amazonaws.com
- **AWS Region & Stack:** `ap-south-1` / `fog-mode-app`

---

## Test & Verification Summary

| Suite | Passed | Failed | Notes |
|---|---|---|---|
| Backend Unit & Integration (`services/api` Vitest) | 12 | 0 | 3 files (`connection.test.ts`, `search.test.ts`, `api.integration.test.ts`), `npm test` |
| Backend Typecheck (`services/api`) | Pass | 0 | `npm run typecheck` |
| Frontend Component Tests (`frontend` Vitest) | 4 | 0 | `Components.test.tsx` (`TicketResult` EN/HI & patchy, `TrainCombobox`, `AlertStrip`) |
| Frontend Typecheck & Build (`frontend`) | Pass | 0 | `tsc --noEmit && npm run build` |
| Live Scenario Suite (`scripts/scenarios.ts`) | 29 | 1 | Avg score **4.77 / 5.00** (`reports/scenarios.md`); only #30 (50 parallel burst) hit API Gateway burst throttling (`100` burst / `50` rate) |
| Secrets Scan | Clean | 0 | No AWS keys or private keys in working tree |

---

## AWS Infrastructure & Security Hardening
- **Amazon S3:** Timetable bucket (`fog-mode-app-timetablebucket-rzfav1sqi65q`) holding 5,212 trains & 8,993 stations + static UI bucket (`fog-mode-ui-314944603749`).
- **Amazon API Gateway + Lambda (Node 20):** Throttling (`100` burst / `50` rate), CORS enabled, 14-day CloudWatch log retention applied on all Lambda log groups.
- **Amazon DynamoDB:** `Delays` (6h TTL), `Alerts` (18h TTL + email GSI), `Config`, `Events` (50 latest events).
- **Amazon EventBridge + SNS + SQS:** 1-minute `DelayUpdaterFunction` sweep, SNS `SubscriptionFilterPolicy` scoped per `alertId`, 10-minute alert cooldown with conditional DynamoDB claim, `DelayUpdaterDLQ` + `DelayUpdaterDLQAlarm` (`State: OK`).

---

## Manual Steps Remaining for Submission
1. **Push to GitHub:** Add your remote and push `main` (`git remote add origin <your-repo-url> && git push -u origin main`).
2. **Real Email Alert Confirmation:** Enter your email in the **Warn me** strip on the live site, click the **Confirm subscription** link in your inbox (check spam if needed), and click **Send test email** to verify live SNS delivery.
3. **Record Demo Video:** Follow `docs/demo-script.md` (< 3 minutes) and paste `docs/writeup.md` into the hackathon submission form.
