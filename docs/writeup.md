# Fog Mode — Project Writeup

In December and January, dense fog across North India delays hundreds of trains every night. Travelers taking a two-leg journey — such as New Delhi to Kanpur Central, then catching an onward train to Lucknow or Varanasi — often find out too late that their connection is impossible, leaving them stranded on cold platforms in the middle of the night.

**Fog Mode** is a serverless AWS web application that answers one question clearly before you leave home: *Will you make your connection, and if not, what is the next train you can actually catch?*

### What It Does
- **Full Indian Railways Coverage:** Indexes **5,212 trains** and **8,993 stations** (from the CC0 DataMeet dataset enriched with modern Vande Bharat/Shatabdi services and updated station codes like `PRYJ` and `VGLJ`), searchable in English, fuzzy misspellings (`rajdani`), and Hindi (`कानपुर`).
- **Connection Margin & Uncertainty Engine:** Computes `actualArrivalA = scheduledArrivalA + delayA`, handles midnight and multi-day crossovers, and classifies the transfer as **SAFE** (`>= 15m`), **TIGHT** (`5–14m`), **AT RISK** (`0–4m`), or **MISSED** (`< 0m`) based on your personal platform-walk time (`5–30 min`).
- **Patchy Data Honesty:** Displays an uncertainty arrival window, data freshness timestamp, and a clear *Simulated delay data* badge when real-time feeds are unavailable.
- **Next Feasible Services:** Automatically lists onward trains from the change station to your destination, marking each as *You'd make it* or *You'd miss it* and highlighting the best option.
- **Email Alerts via Amazon SNS:** Users can arm an alert with a custom margin threshold. After confirming their email subscription (scoped via SNS `SubscriptionFilterPolicy` on `alertId`), an **Amazon EventBridge** 1-minute schedule invokes a **Lambda** sweep that evaluates active alerts and dispatches plain-language emails via **SNS** with a 10-minute cooldown and conditional **DynamoDB** writes.

### How AWS Fits In
- **Amazon S3:** Hosts the static React frontend and the 5,212-train JSON timetable archive.
- **Amazon API Gateway (HTTP API) + AWS Lambda (Node 20 / TypeScript):** Serves search, connection checks, alert lifecycle (`/alerts`, `/test`, `/unsubscribe`), and live activity logs with Zod validation and rate limiting.
- **Amazon DynamoDB:** Stores simulated delays (6-hour TTL), active alerts (auto-expiring TTL), fog configuration, and the last 50 live platform events.
- **Amazon EventBridge + Amazon SNS + Amazon SQS:** Runs 1-minute delay evaluations, sends filtered email alerts, and captures failed evaluations in a dead-letter queue monitored by CloudWatch Alarms.
