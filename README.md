# <img src="assets/nalar.png" width="52" alt="Nalar’s mouse-deer mascot"> Nalar

**Which claim in yesterday’s Solana report needs a second look?**

Nalar helps researchers and community teams check growth claims and track project promises. Each report shows how the numbers change when you remove one dominant contributor and what to look for in the next update.

[**Read the daily brief**](https://github.com/Blanksite/nalar/blob/nalar-reports/README.md) · [Latest scan](https://github.com/Blanksite/nalar/blob/nalar-reports/latest.md) · [Daily archive](https://github.com/Blanksite/nalar/tree/nalar-reports/daily) · [Monitor status](https://github.com/Blanksite/nalar/actions/workflows/nalar.yml)

## Every morning

GitHub Actions checks the [public watchlist](config/promises.json) and [19 Solana projects and products](src/projects.mjs) every hour at minute 17. The first successful run after **08:00 in Jakarta** publishes one dated brief, normally at 08:17 WIB (01:17 UTC). Later scans keep the latest figures and evidence up to date. The monitor runs independently of your computer. [How the monitor works](docs/MONITOR.md)

You can [connect a private Telegram bot](docs/TELEGRAM.md) to receive an Indonesian summary and a link to the full English report. Once paired, GitHub Actions sends it even when your computer is off.

The public agent reads only public sources. The promises you add in the local dashboard stay on your computer.

[App guide](docs/FITUR.md) · [Sample report](examples/HARIAN.md) · [Nansen and Surf comparison](docs/PESAING.md) · [28-day replay](examples/REPLAY.md) · [Methodology](docs/METODE.md)

## Two ways to check a project

**Reality Check** shows whether a trend holds up without the busiest day or largest task creator. Search 19 projects, including Jupiter Perpetual Exchange, Meteora DAMM V2, pump.fun, and Jito Liquid Staking. Inspect the daily figures and download a report with sources. The dashboard opens with historical data. Select **Refresh data** for the latest public figures.

**Promise Tracker** starts with [22 public entries](config/promises.json). Each of the 19 projects in Reality Check has a milestone, alongside three Solana network commitments. Search by project, milestone or status. Select **View promise** in Reality Check to open the matching record, or **View project data** to return.

Every hour, GitHub Actions scans [19 announcement sources](docs/MONITOR.md#promise-discovery) and [20 public X profiles](docs/MONITOR.md#public-x-profiles) across the 19 projects. The first successful scan sets a baseline for each source. New **Auto-detected** entries appear in the tracker and reports with a link and the time Nalar first saw them. X shows a limited set of public posts, so coverage can be incomplete. Delivery needs separate evidence.

All 22 original entries have scheduled checks. [Thirteen source checks](docs/MONITOR.md#official-source-checks) revisit project announcements, market listings, documentation and reports. For Save, Phantom and Solana Name Service, a specific confirmation can trigger **Automatic match**. The other ten checks revisit existing evidence. The dashboard reads the latest public results when you open Promise Tracker. Your private records and archive choices stay on this computer.

![Reality Check showing the historical Hylo sample](docs/reality-check.png)

<details>
<summary>View Promise Tracker</summary>

![Promise Tracker showing the Jupiter Perps CLI release](docs/promise-tracker.png)

</details>

## An example edit

> **Draft**
>
> Demand for AgenC is broadening because the value of completed tasks rose 79%.
>
> **Suggested revision**
>
> In the 30 days through December 15, 2026, the value of completed tasks rose 79.3%. One creator address accounted for 90.2% of that value. Excluding the same address from both periods turns the increase into an 82.4% decline. The number of creator addresses fell from 10 to 7. These figures offer little support for broader demand.

[AgenC source](https://api.agenc.ag/api/settlements?limit=500) · [Reproducible snapshot](examples/observations.json)

## Run locally

Use Node.js 24 or later. No package installation, wallet connection, or API key is required.

```sh
git clone https://github.com/Blanksite/nalar.git
cd nalar
npm start
```

Open [Reality Check](http://127.0.0.1:4177/#reality) or [Promise Tracker](http://127.0.0.1:4177/#promises). Press Ctrl+C to stop the server. Set the `PORT` environment variable to use a different port. Run one server per data directory.

| Command | Result |
|---|---|
| `npm start` | Start the local dashboard. |
| `npm run reality` | Run Reality Check on the local sample. Append `-- --live` for the latest data. |
| `npm run telegram:setup` | Pair your own Telegram bot and private chat with GitHub Actions. |
| `npm run monitor` | Run one live scan locally and save the checkpoint and reports in `.nalar/monitor/`. |
| `npm run demo` | Generate an offline report using the December 16, 2026 snapshot. |
| `npm run replay` | Replay 112 checks across four projects over 28 days. |
| `npm run brief` | Generate a fresh report from the public AgenC and DefiLlama APIs. |
| `npm run brief -- agenc hylo` | Fetch only the selected projects. See [project IDs](src/projects.mjs) for all live options. |
| `npm test` | Run local tests, including checks against the sample data. |

Each live brief saves new Markdown and JSON files in the Git-ignored `.nalar/history/` directory. Reports cover the last complete UTC day. Run the brief again when the next day’s data is available to check the previous threshold. Exit code 2 indicates incomplete data for a selected project. The [dashboard snapshot](examples/watchlist.json) covers 19 projects. The original [four-project snapshot](examples/observations.json) remains available for the historical brief and replay. Both samples use public API data with aliases for task creators.

## Use Nalar in GitHub Copilot

The optional [Nalar agent](.github/agents/nalar.agent.md) can read and search files. In clients that support [GitHub Copilot custom agents](https://docs.github.com/en/copilot/reference/custom-agents-configuration), select **Nalar** manually and supply a draft and report. Try this prompt with the historical sample.

> Use examples/HARIAN.md to check the sentence “Hylo’s fee spike proves adoption was widespread throughout the week.” Identify the evidence against it, then write a two-sentence revision for Telegram.

For a current check, provide the output of `npm run brief`. The agent cannot run terminal commands or send messages. Review reports before sharing them with an AI service. Copilot access depends on your account and client settings. The command-line calculations run without an AI model.

## What have we tested?

The [28-day replay](examples/REPLAY.md) recorded 27 changes in classification, with five priority findings across four days. This selected sample motivates testing a pre-publication review workflow. Customer retention remains unproven.

- [Solana and AgenC research](RISET-SOLANA.md)
- [Competitor analysis and product opportunities](docs/PESAING.md)
- [14-day user study plan](docs/UJI-PENGGUNA.md)
- [Methods, limitations, and data failures](docs/METODE.md)

This version applies transparent rules to two kinds of metrics. The public monitor runs hourly. You can also check sources on demand in the local dashboard. Nalar can send a private Telegram digest after pairing. It does not fetch X posts or move funds. Providers may revise indexed data. Investigate concentrated activity before using it to make claims about adoption.

[Mouse-deer icon](assets/README.md) · [Project logos and sources](assets/projects/README.md) · [Plus Jakarta Sans license](web/OFL.txt)
