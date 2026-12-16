# Checking claims and promises in Nalar

Use **Reality Check** to see how much a trend depends on one contributor. Use **Promise Tracker** to document whether a project reached a specific milestone.

## Open the local dashboard

Run `npm start` in the project folder with Node.js 24 or later. Keep that terminal open and visit [the dashboard](http://127.0.0.1:4177) in your browser. Press **Ctrl+C** in the terminal to stop the server.

The dashboard runs on this computer only. Refreshing data and checking public sources require an internet connection. Local checks run on demand. **Daily brief** opens the [public monitor’s report](https://github.com/Blanksite/nalar/blob/nalar-reports/README.md). It runs [on GitHub Actions](MONITOR.md) and never reads your local promises. All dates use UTC. A new day starts at 07:00 in Jakarta.

## Reality Check

Search the [19 projects and products](../src/projects.mjs) by name or ID. Open the [sample](../examples/watchlist.json) through December 15, 2026, and select AgenC. The value of completed tasks rose **79.3%**. One creator address accounted for **90.2%** of the latest total. Excluding that address from both periods turns the increase into an **82.4% decline**. The number of tasks from other creators fell from 204 to 13. The data gives little support to a claim of broader demand.

| Project | Comparison | Additional check |
|---|---|---|
| [AgenC](https://api.agenc.ag/api/settlements?limit=500) | Compare two 30-day periods of completed tasks paid in SOL. Recalculate both without the creator address that accounted for the most value in the latest period. | The number of tasks from other addresses must move in the same direction as the total value. |
| [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees), [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees), [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) | The same fee check covers all 18 fee products. Compare two weeks of Solana protocol fees in USD from DefiLlama. Exclude the latest week’s peak day and the same weekday a week earlier. | At least four of the six remaining weekday pairs must move in the same direction as the weekly total. |

| Result | How to read it |
|---|---|
| **Holds up** | The original and adjusted changes are each at least 10% in the same direction, and the additional check passes. |
| **Fragile claim** | The original change reaches 10%, but the adjustment or additional check weakens the claim. |
| **Small change** | The original change is less than 10% in either direction. |
| **Insufficient evidence** | Coverage is incomplete or either comparison starts from zero. |

The AgenC index returns up to 500 recent settlements. An address can represent several people, and one person can use several addresses. Legitimate activity can also drive a peak day. These checks help you decide which claims to revisit. Investigate causes and user adoption separately. See the [full methodology](METODE.md).

### Run a check from the terminal

| Command | Result |
|---|---|
| `npm run reality` | Generate an offline Markdown report for the 19 projects in the dashboard snapshot. |
| `npm run reality -- --live agenc hylo` | Report on AgenC and Hylo through the last complete UTC day. Live mode retrieves only the selected sources. |

## Promise Tracker

The [public watchlist](../config/promises.json) includes one milestone for each project in Reality Check plus three Solana commitments. Search the watchlist by project, title or status. For example, type **Overdue** to find entries whose deadlines passed without recorded evidence at the target stage. Press Enter to open the first match.

The source date can be a proposal, announcement or published release date. Some projects first announced a feature when it shipped. Compare the target with the dated evidence before drawing conclusions about usage. An overdue entry means Nalar still needs evidence and does not establish that the project missed its rollout.

The dashboard adds new public entries when it opens. It keeps your existing local records, evidence and archived entries. **Archive** hides a local copy from the active list. The public monitor has its own copy and never reads your local edits.

### Newly detected promises

GitHub Actions checks [project announcements](MONITOR.md#promise-discovery) and [public X profiles](MONITOR.md#public-x-profiles) hourly, even when your computer is off. The tracker syncs when opened and every five minutes while visible. The two counts show how many feeds and X profiles the latest scan could read. Select the **auto-detected** count to see new entries first. Clear the search to return to the full list.

Open a project milestone to see the X handle and the latest post Nalar could verify. Its publication date can be older than the scan time. **Check unavailable** means the profile could not be verified on the last scan. If Nalar kept a link from an earlier scan, it says **Last known post**. For **Auto-detected on X** entries, **Read the X post** opens the original statement even if a different post is now the latest.

When the hosted scan misses a profile, the open dashboard can check it from your computer. **+ 3 local** means three additional profiles were readable locally. The X fraction still shows coverage on GitHub. A **Local check** or a promise detected locally stays on this device until the hosted monitor independently sees the post. The local scan runs only while Promise Tracker is in use.

Use **Read the source** to check the wording. **First seen** replaces the source date when the publisher provides no date. Nalar infers a target stage and leaves the deadline blank for phrases such as “next quarter.” **Archive** keeps a false positive out of your list after the next sync. The morning brief and latest scan list detections separately from the reviewed watchlist.

### Automatic checks

When you open Promise Tracker, Nalar retrieves the latest public scan from GitHub. For the 13 projects with official source checks, **Hourly check** shows the result, time and source. Results older than three hours are marked as the last known result. You can run **Check sources** again locally at any time.

For Save, Phantom and Solana Name Service, **Automatic match** means that a specific statement or market configuration matched the [published criteria](MONITOR.md#official-source-checks). The date marks the first observation. The public monitor verifies the other ten records against their existing evidence and flags changed or unavailable sources for retry.

### Add your own promise

1. Select **Add promise**. Enter a specific commitment, project name, public HTTPS announcement URL, announcement date, and target stage. Add a deadline only if the project gave one.
2. Open **Set sources**. Add a GitHub repository such as `anza-xyz/agave` with a PR number or release tag, or enter a Solana program ID. Select **Check sources**.
3. Review each finding against the promise. Select **Record evidence** and include the link, event date, stage, title, and why it matters. For personal promises, only recorded evidence changes the status.

| Stage | What to verify |
|---|---|
| PR merged | GitHub confirms the change was merged. Read the code to check its scope. |
| Release | Read the release notes and check whether the version is still a prerelease. |
| Mainnet | Look for confirmation that the feature is active. The RPC check only establishes whether the program is executable at the time of the check. |
| Feature usage | Inspect the relevant transaction instructions. Nalar samples up to 20 recent transactions. A successful transaction mentioning the program address alone cannot establish feature usage. |

The [Alpenglow example](../examples/promises.json) separates a [supporting PR](https://github.com/anza-xyz/agave/pull/15657), an [Agave release](https://github.com/anza-xyz/agave/releases/tag/v4.3.2), and [Votor activation](https://solana.com/upgrades/alpenglow). Track Rotor separately because its rollout is independent of Votor.

For recorded evidence, the earliest active item **at the target stage** determines the status.

- **Evidence recorded** means the event happened by the deadline or there was no deadline. A later date yields **Evidence after deadline**.
- Without matching evidence, the status is **Monitoring**, **Due today**, or **Overdue**. An overdue promise may simply be missing evidence.

Use **Withdraw evidence** to correct a manual entry and recalculate the status. Nalar saves changes in `.nalar/promises.json`, which Git ignores. Copy this file to move your records to another machine.
