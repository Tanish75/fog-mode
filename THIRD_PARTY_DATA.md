# Third-Party Data Attribution

## Indian Railways Timetable & Station Dataset
- **Source:** [DataMeet Indian Railways Dataset](https://github.com/datameet/railways)
- **License:** Creative Commons Zero v1.0 Universal (CC0 1.0 Public Domain Dedication)
- **Usage in Fog Mode:**
  - `scripts/build-data.ts` parses the open-source `trains.json`, `schedules.json`, and `stations.json` files from DataMeet, enriches Northern India fog-corridor services (including modern Vande Bharat and Shatabdi trains and updated station codes such as `PRYJ`/`ALD` and `VGLJ`/`JHS`), and builds `trains-index.json`, `stations.json`, `station-trains.json`, and per-train `trains/<number>.json` files stored in Amazon S3.
  - **Total indexed:** 5,212 trains and 8,993 stations.

## Delay Feed Disclaimer
- Real-time delay numbers in this hackathon build are **simulated** by the `DelayUpdater` AWS Lambda (scheduled via Amazon EventBridge every 1 minute) behind a swappable `getDelay(trainNo, stationCode)` provider interface. Always verify live train running status with official Indian Railways / NTES sources before travel.
