# Fog Mode — Real-Life Scenario Experiments

Target API: `https://u21l3xz978.execute-api.ap-south-1.amazonaws.com`  
Run Date: 2026-12-18T08:46:55.860Z

| # | Category | Scenario | Result | Score (1–5) | Latency | Notes |
|---|---|---|---|---|---|---|
| 1 | Kanpur/Lucknow Dense Fog | Student NDLS->CNB->LKO (12418 -> 12420, 10m) | PASS | 5/5 | 201ms | SAFE (994m, 04:00–04:07) |
| 2 | Kanpur/Lucknow Dense Fog | Prayagraj 12418 -> Mathura-Patna 13238 at CNB (10m) | PASS | 5/5 | 201ms | SAFE (45m) |
| 3 | Kanpur/Lucknow Dense Fog | Vande Bharat 22436 -> 22416 at CNB->BSB (10m) | PASS | 5/5 | 204ms | SAFE |
| 4 | Kanpur/Lucknow Dense Fog | Shatabdi 12004 -> 22426 at CNB->AYC (10m) | PASS | 4/5 | 101ms | Train 22426 (10:35) departs before Train 12004 arrives at CNB (11:20). |
| 5 | Kanpur/Lucknow Dense Fog | Lucknow change 22426 -> 14204 at LKO->BSB (10m) | PASS | 4/5 | 103ms | Train 14204 (07:00) departs before Train 22426 arrives at LKO (11:45). |
| 6 | Fog Intensity Scaling | 12418 -> 13238 under clear fog | PASS | 5/5 | 134ms | clear: delay=37m, verdict=SAFE (40m) |
| 7 | Fog Intensity Scaling | 12418 -> 13238 under light fog | PASS | 5/5 | 85ms | light: delay=37m, verdict=SAFE (40m) |
| 8 | Fog Intensity Scaling | 12418 -> 13238 under dense fog | PASS | 5/5 | 100ms | dense: delay=37m, verdict=SAFE (40m) |
| 9 | Platform Walk Variation | Long walk 25 min needed at CNB (12418 -> 13238) | PASS | 5/5 | 79ms | 25m walk: SAFE (30m) |
| 10 | Platform Walk Variation | Max walk 30 min needed at CNB (12418 -> 12420) | PASS | 5/5 | 85ms | 30m walk: SAFE (974m) |
| 11 | Search & Hindi | Misspelled search "rajdani" | PASS | 5/5 | 118ms | matches=48 |
| 12 | Search & Hindi | Hindi station search "कानपुर" | PASS | 5/5 | 81ms | matches=1 |
| 13 | Search & Hindi | Hindi station search "नई दिल्ली" | PASS | 5/5 | 74ms | matches=1 |
| 14 | Search & Hindi | Vande Bharat 22436 lookup | PASS | 5/5 | 86ms | matches=1 |
| 15 | Search & Hindi | Warm search latency <300ms | PASS | 5/5 | 119ms | 50 trains in 119ms |
| 16 | Search & Hindi | Unknown train 00000 returns 404 cleanly | PASS | 5/5 | 50ms | status=404 |
| 17 | Validation & Edge Cases | Same train A & B rejected cleanly (400) | PASS | 5/5 | 43ms | Train A and Train B cannot be the same train. |
| 18 | Validation & Edge Cases | Change station not on Train A rejected (400) | PASS | 5/5 | 40ms | Train 12004 does not stop at PNBE. |
| 19 | Validation & Edge Cases | Disposable email rejected on POST /alerts (400) | PASS | 5/5 | 45ms | Disposable email domains are not allowed for alerts. |
| 20 | Validation & Edge Cases | Station trains PRYJ->BSB alias check | PASS | 5/5 | 7712ms | found=2 |
| 21 | Validation & Edge Cases | Station trains VGLJ->LKO alias check | PASS | 5/5 | 7424ms | found=8 |
| 22 | Validation & Edge Cases | GET /events returns live DynamoDB events | PASS | 5/5 | 54ms | events=50 |
| 23 | Northern Corridor Matrix | 12002 -> 12179 via AGC to LKO | PASS | 4/5 | 81ms | Train 12179 does not continue from AGC to LKO. |
| 24 | Northern Corridor Matrix | 12191 -> 14114 via AGC to PRYJ | PASS | 4/5 | 54ms | Train 14114 does not stop at AGC. |
| 25 | Northern Corridor Matrix | 12302 -> 15160 via PRYJ to PNBE | PASS | 4/5 | 53ms | Train 12302 does not stop at PRYJ. |
| 26 | Northern Corridor Matrix | 12560 -> 22436 via CNB to BSB | PASS | 5/5 | 78ms | SAFE |
| 27 | Northern Corridor Matrix | 22435 -> 14204 via PRYJ to LKO | PASS | 4/5 | 50ms | Train 14204 does not stop at PRYJ. |
| 28 | Northern Corridor Matrix | 12418 -> 12004 via CNB to LKO | PASS | 5/5 | 76ms | SAFE |
| 29 | Northern Corridor Matrix | 12310 -> 12556 via CNB to LKO | PASS | 5/5 | 124ms | SAFE |
| 30 | Concurrency & Load | 50 parallel /trains/search requests | FAIL | 4/5 | 2391ms | 10/50 succeeded in 2391ms |

**Average Score:** 4.77 / 5.00