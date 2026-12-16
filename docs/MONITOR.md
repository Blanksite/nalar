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
- **Promise Tracker** reads [the reviewed public list](../config/promises.json). The list covers 19 project milestones and three Solana network commitments. Each scan evaluates deadlines in UTC, compares reviewed evidence and checks configured GitHub pull requests and release tags. The two Agave keyword searches cover Rotor and post-quantum mentions in the latest 20 releases. A release mention is a lead for review. An overdue entry is missing qualifying evidence.
- **Memory** retains the latest good comparison, daily baselines, changes to recorded evidence, and the latest detected revision per project over 24 hours. The first observation sets a baseline. A change between polls can go undetected. Counting scans shows actual coverage, including when sources were incomplete.

## Promise discovery

The [hourly scan](../src/discovery.mjs) sets a baseline the first time it reads each source successfully. It skips existing posts and older dated stories. Later scans look for new commitments and keep earlier detections if a source fails. The report shows coverage, names incomplete checks and flags discoveries from the last 24 hours. A successful check means the source was readable. Some publishers post infrequently.

| Projects | Public sources |
| --- | --- |
| [AgenC, Orca, Meteora DAMM v2 and pump.fun](../src/feeds-market.mjs) | Roadmap, blog RSS, changelog and developer notices respectively. |
| [Hylo, Raydium and Jupiter Perps](../src/feeds-market.mjs) | Public Telegram announcement pages, including visible excerpts from the project's own X account. Jupiter commitments must mention Perps or perpetuals. Reading these pages needs no Telegram account. |
| [Jito and marginfi](../src/feeds-staking.mjs) | GitHub release notes for StakeNet and marginfi v2. |
| [Sanctum, Marinade, Drift and Save](../src/feeds-staking.mjs) | Blog, learning articles, project updates and RSS respectively. |
| [Streamflow, Phantom, deBridge, Ondo and Solana Name Service](../src/feeds-products.mjs) | Project blog pages or RSS. |
| [DEX Screener](../src/feeds-products.mjs) | iOS version history and release notes only. |

The [English rules](../src/intent.mjs) look for explicit future actions and roadmap items. They skip common speculation, cancellations and questions. A detection carries a short statement, source link, publication date when known and first observation time. Only explicit calendar dates with a year can set a deadline. The same normalized commitment from one project gets one entry across reposts. Paraphrases can still duplicate a commitment. A new deadline on a repost does not overwrite the original.

**Auto-detected** entries start without delivery evidence. Rules can misread a statement or miss an announcement on another channel, a truncated preview or a post that disappears between scans. The tracker does not monitor all of X. Archive any unwanted detection locally.

Each source has a fixed address. For six blogs with index pages, Nalar also reads up to three new articles per project per scan, retrying the rest later. It constructs each address from an approved HTTPS prefix and a single validated article slug. It follows no redirects or links inside articles.

## Public X profiles

The [profile reader](../src/x-posts.mjs) checks 20 public profiles for the same 19 projects. It reads the original posts that X makes visible on the public profile page without a login, API token or paid requests. It checks both the handle and numeric author ID. It ignores quoted content, reposts and links embedded in posts. It keeps a link to the latest verified post for each account. Links in a detection point to the specific post that matched.

| Project and source for the account | Public profile |
| --- | --- |
| [AgenC](https://agenc.ag/about) | [@a_g_e_n_c](https://x.com/a_g_e_n_c) |
| [Hylo](https://docs.hylo.so/introduction) | [@hylo_so](https://x.com/hylo_so) |
| [Orca](https://www.orca.so/) | [@orca_so](https://x.com/orca_so) |
| [Raydium](https://docs.raydium.io/) | [@Raydium](https://x.com/Raydium) |
| [Meteora DAMM V2](https://docs.meteora.ag/get-started) | [@MeteoraAG](https://x.com/MeteoraAG) |
| [Jupiter Perps](https://jup.ag/) | [@JupiterExchange](https://x.com/JupiterExchange) |
| [pump.fun](https://pump.fun/pump-token) | [@Pumpfun](https://x.com/Pumpfun) |
| [Jito](https://www.jito.network/) | [@jito](https://x.com/jito) |
| [Sanctum](https://sanctum.so/) | [@sanctumso](https://x.com/sanctumso) |
| [Marinade](https://docs.marinade.finance/official-links/) | [@MarinadeFinance](https://x.com/MarinadeFinance) |
| [Drift](https://docs.drift.trade/) / [Velocity](https://velocity.exchange/) | [@VelocityDEX](https://x.com/VelocityDEX) |
| [Save](https://save.finance/) | [@save_finance](https://x.com/save_finance) |
| [marginfi](https://app.marginfi.com/) and [Project 0](https://www.0.xyz/) | [@marginfi](https://x.com/marginfi) and [@project0](https://x.com/project0) |
| [Streamflow](https://streamflow.finance/blog) | [@streamflow_fi](https://x.com/streamflow_fi) |
| [Phantom](https://phantom.com/) | [@phantom](https://x.com/phantom) |
| [deBridge](https://debridge.com/) | [@debridge](https://x.com/debridge) |
| [DEX Screener](https://marketplace.dexscreener.com/) | [@dexscreener](https://x.com/dexscreener) |
| [Ondo](https://ondo.finance/) | [@Ondo](https://x.com/Ondo) |
| [Solana Name Service](https://docs.sns.id/collection) | [@sns](https://x.com/sns) |

Drift's account now uses the Velocity name. The marginfi app points to Project 0, so the tracker watches both profiles. Only explicit mentions of marginfi from Project 0 qualify for that project. Jupiter statements must mention Perps or perpetuals. Other profiles may announce work outside the particular product measured in Reality Check.

Each account has its own starting time, independent of the existing feeds. Older pins stay out of the tracker. The same normalized promise on X and a project feed produces one entry. For simultaneous detections the X link takes priority. An earlier entry keeps its original source.

Profiles can show a short, cached selection of posts. High posting volume, image-only text, truncation, profile changes or access limits can hide announcements. An unreadable profile is marked unavailable and retried on the next run. Nalar keeps the last successful check time, post link and previous detections. An HTTP 429 rate limit pauses the remaining X requests for that run. The separate X coverage count measures readable profiles, without guaranteeing every post was seen.

### Local coverage during outages

If the GitHub scan misses a profile, the local dashboard checks its public page while Promise Tracker is open. The server limits local requests to one per missing profile per hour per running instance. It never sends private records, credentials or cookies. The dashboard shows the extra local count separately. Local detections are kept in server memory for the session. A hosted detection of the same promise takes priority. The public reports only include what GitHub Actions observed.

### Optional X API access

The default public profile reader requires no credentials. GitHub runners can receive HTTP 403 or limited previews from X. A repository owner who wants to use the [official recent search API](https://docs.x.com/x-api/posts/search-recent-posts) can opt in. [X bills API usage](https://docs.x.com/x-api/getting-started/pricing). Check the developer account's access and spending limit first.

1. Add a repository **Actions secret** named `NALAR_X_BEARER_TOKEN` for the app's bearer token. Keep the token out of chat, source files and workflow logs.
2. Set a separate **Actions variable** named `NALAR_X_USE_API` to `true` to authorize API usage. With both configured, the hosted monitor uses one recent-search request per run in place of public profile reads. Remove the variable to switch back.

The query groups all handles and excludes replies and reposts. Nalar checks the numeric author IDs and searches from the previous scan with a short overlap, looking back at most 24 hours. A response with more pages or incomplete results is marked unavailable. The reader caps each run at 100 posts and never paginates automatically. The local dashboard always uses public pages for its own checks.

## Official source checks

The monitor runs [13 project-specific checks](../src/official-checks.mjs) each hour, including when the dashboard is closed. These rules use fixed public URLs. Entering a link in a private tracker record never adds it to the public scan.

| Coverage | What Nalar checks |
| --- | --- |
| [AgenC, Hylo, Orca and Raydium](../src/watch-market.mjs) | Specific deployment, reopening and release details in the projects’ announcements and documentation. |
| [Sanctum, Marinade and Drift](../src/watch-staking.mjs) | A SHA-256 match against the reviewed Sanctum report, the mSOL deployment log and Drift’s dated collateral confirmation. |
| [Streamflow, DEX Screener and Ondo](../src/watch-products.mjs) | The NFT lock release, the exact iOS version with its date and the USDY integration on Solana. |
| [Save](../src/watch-staking.mjs) | A public Save market that names the collateral pair and lists the expected assets, or an explicit release statement in the official feed. |
| [Phantom and Solana Name Service](../src/watch-rollouts.mjs) | Explicit release language for Solana backup keys inside Phantom, or activation of SRS-based .sol resolution. Plans, schedules and domain delivery alone do not qualify. |

For the first ten records, a match confirms that the source still contains the reviewed evidence. A changed PDF, a missing passage or a failed request leaves that historical evidence intact. Nalar retries on the next scan.

For the three open targets, a positive result creates an **Automatic match** with a source link and first observation date. A subsequent outage keeps the last match with an unavailable warning. If the source stops matching, the item returns to monitoring and the report flags the change. A target can go undetected if a publisher changes its wording or posts only on an unmonitored channel.

The local dashboard reads the public checkpoint when Promise Tracker opens and refreshes it every five minutes while visible. It displays the newer of the hosted and local checks. Only expected IDs, rule fingerprints, outcomes and dates are accepted. Links are rebuilt from the checked-in source list.

## Public and private data

The only outputs on the separate `nalar-reports` branch are the hourly `latest.md`, the most recent daily `README.md`, dated `daily/YYYY-MM-DD.md` files, a compact `state.json` checkpoint, and, after pairing, `dispatch.json` with only the delivery day and status. The checkpoint contains public aggregates, timestamps, status labels, release signals, detected statements and their sources, and fingerprints used to detect changes. Every branch file and its Git history are public.

The runner starts with a clean checkout of `main`. It never reads your local `.nalar/promises.json` or your private report history. Avoid putting personal notes, private project URLs, or credentials in the public watchlist. The monitor does not move funds or require a wallet, a personal token, or an AI API key.

Only scheduled and manual jobs from `Blanksite/nalar` on `main` can publish. They run the test suite, read the last checkpoint without executing report branch files, and publish the allowed outputs together in a fast-forward commit. The built-in repository token is passed to the publish and delivery steps. No force push is used. The workflow uses [job-level permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions) for repository contents.

## Run a single scan locally

With Node.js 24 or later, run `npm run monitor` to save the results under `.nalar/monitor/`. The local command uses the public watchlist, keeps its own checkpoint, and never publishes. Run one instance at a time in that folder. Use `npm test` for offline checks of the schedule, evidence rules, fallbacks, and state handling.
