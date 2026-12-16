# The Nalar monitor

[Daily brief](https://github.com/Blanksite/nalar/blob/nalar-reports/README.md) · [Latest scan](https://github.com/Blanksite/nalar/blob/nalar-reports/latest.md) · [Archive](https://github.com/Blanksite/nalar/tree/nalar-reports/daily) · [Runs and manual refresh](https://github.com/Blanksite/nalar/actions/workflows/nalar.yml)

## Schedule and delivery

[GitHub Actions](../.github/workflows/nalar.yml) starts a scan at minute 17 of every hour, including weekends. It runs on a GitHub-hosted machine. You can close the dashboard and switch off your computer. Each job exits after publishing.

The first successful run at or after 08:00 in Asia/Jakarta writes the daily edition, normally at 08:17 WIB (01:17 UTC). The latest complete UTC day ends at 07:00 WIB. If a job misses the morning slot, the next successful run that day catches up. A partial report explains what was missing. The original daily edition stays intact as the hourly report updates.

Check the time at the top of the report before sharing. [GitHub may delay or skip scheduled runs and may disable schedules after 60 days without repository activity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). If the last scan is old, check the Actions run log. From **Actions → Nalar monitor**, enable the workflow if needed, then choose **Run workflow** on `main`. A second run on the same day refreshes the hourly scan only.

## Telegram delivery

[Pair a dedicated Telegram bot](TELEGRAM.md) once. The final GitHub Actions step uses the two repository secrets to send a private Indonesian summary with a link to the full edition. The step skips delivery while both secrets are absent. A separate receipt records the calendar day and delivery status only.

## What the monitor checks

- **Reality Check** compares the value of settled AgenC tasks across 30-day periods and weekly Solana fees for [18 products](../src/projects.mjs). It includes 19 projects and products overall. It checks the same periods again without the dominant contributor and reports breadth. The table also shows how the same calculation looked one day earlier. [Calculation rules](FITUR.md)
- **Coverage** is per project. When a fee source lags, the monitor labels the most recent complete comparison and displays its actual end date. It marks missing data as unavailable. The next scan retries the public sources. The monitor never substitutes the historical demo.
- **Promise Tracker** reads [the reviewed public list](../config/promises.json). The list covers 19 project milestones and three Solana network commitments. Each scan evaluates deadlines in UTC, compares reviewed evidence and checks configured GitHub pull requests and release tags. The two Agave keyword searches cover Rotor and post-quantum mentions in the latest 20 releases. Rows labeled **Manual review only** rely on public references reviewed by a person. The monitor never fetches arbitrary announcement URLs. A release mention is a lead for editorial review. A missed deadline means qualifying evidence is still missing. Only a reviewed reference at the target stage can satisfy a promise.
- **Memory** retains the latest good comparison, daily baselines, changes to recorded evidence, and the latest detected revision per project over 24 hours. The first observation sets a baseline. A change between polls can go undetected. Counting scans shows actual coverage, including when sources were incomplete.

## Public and private data

The only outputs on the separate `nalar-reports` branch are the hourly `latest.md`, the most recent daily `README.md`, dated `daily/YYYY-MM-DD.md` files, a compact `state.json` checkpoint, and, after pairing, `dispatch.json` with only the delivery day and status. The checkpoint contains public aggregates, timestamps, status labels, release signals, and fingerprints used to detect changes. Every branch file and its Git history are public.

The runner starts with a clean checkout of `main`. It never reads your local `.nalar/promises.json` or your private report history. Avoid putting personal notes, private project URLs, or credentials in the public watchlist. The monitor does not move funds or require a wallet, a personal token, or an AI API key.

Only scheduled and manual jobs from `Blanksite/nalar` on `main` can publish. They run the test suite, read the last checkpoint without executing report branch files, and publish the allowed outputs together in a fast-forward commit. The built-in repository token is passed to the publish and delivery steps. No force push is used. The workflow uses [job-level permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions) for repository contents.

## Run a single scan locally

With Node.js 24 or later, run `npm run monitor` to save the results under `.nalar/monitor/`. The local command uses the public watchlist, keeps its own checkpoint, and never publishes. Run one instance at a time in that folder. Use `npm test` for offline checks of the schedule, evidence rules, fallbacks, and state handling.
