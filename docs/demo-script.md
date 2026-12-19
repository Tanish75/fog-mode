# Fog Mode — 3-Minute Demo Video Script

**Target Duration:** ~2 minutes 45 seconds (under the 3-minute limit)

---

### 0:00 – 0:25 | The Problem
- **Visual:** Open on the Fog Mode live S3 website (`http://fog-mode-ui-314944603749.s3-website.ap-south-1.amazonaws.com`) or a quick winter fog map/station board.
- **Narration:** "In North Indian winters, dense fog routinely delays trains by hours. If you're a student or traveler taking two trains home — say from New Delhi to Kanpur, then changing to Lucknow — a 45-minute delay on Train A can leave you stranded on a freezing platform at 3 AM. Existing apps only show where one train is right now. **Fog Mode** tells you before you leave home whether your connection is safe, tight, at risk, or missed — and which next train you can actually catch."

### 0:25 – 1:30 | Live Walkthrough (Real 5,212-Train Dataset)
- **Visual:** Type `12418` (Prayagraj Express) in **Train A**, select boarding `NDLS` and change station `CNB` (Kanpur Central). Show the yellow station boards updating.
- **Visual:** Pick **Train B** (`13238` Mathura–Patna Express) to `LKO` (Lucknow). Set platform change time to `15 min`, fog intensity to `Clear`, and click **Check my connection**.
- **Narration:** "Searching across all 5,212 Indian Railways trains indexed in Amazon S3, Fog Mode computes your connection margin. Right now under Clear fog, the ticket stub stamps **SAFE** with your exact buffer bar."
- **Visual:** Switch Fog Intensity to **Dense** (`PUT /config/fog`) and click **Check my connection** (or wait for the 30s auto-refresh).
- **Narration:** "When dense winter fog hits, the simulated delay feed updates via AWS Lambda and DynamoDB. The verdict flips, the uncertainty window adjusts, and the **Next trains you can take** board highlights the best feasible backup train and platform."
- **Visual:** Switch the header toggle to **HI (हिंदी)** to show full Devanagari station/verdict support.

### 0:30 – 2:20 | Real Email Alerts & AWS Architecture
- **Visual:** Scroll to the **Alert** strip, enter an email address, set threshold `10 min`, and click **Arm email alert**. Show the `PENDING_CONFIRMATION` state, then click **Send test email** (or show the confirmed SNS email arriving).
- **Visual:** Scroll to the **Live Activity** panel at the bottom showing real DynamoDB-backed events tagged with `EventBridge`, `Lambda`, `DynamoDB`, and `SNS`.
- **Narration:** "Every 1 minute, Amazon EventBridge triggers our `DelayUpdater` Lambda, which writes simulated fog delays to DynamoDB and evaluates active alerts. When your margin drops below your threshold, Amazon SNS sends a plain-language email with the best backup train — protected by email confirmation, per-alert filter policies, a 10-minute cooldown, and an SQS dead-letter queue."

### 2:20 – 2:45 | Wrap-Up
- **Visual:** Show the `sam deploy` / CloudFormation stack or `README.md` architecture diagram.
- **Narration:** "Fog Mode runs 100% serverless on AWS — API Gateway, Lambda, DynamoDB, S3, EventBridge, SNS, and SQS — staying comfortably within the AWS Free Tier. Thank you!"
