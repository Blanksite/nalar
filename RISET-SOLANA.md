# Is this Solana project really growing?

**Product research notes · December 16, 2026 · Nalar is a working name**

I propose testing an agent that checks growth claims about Solana projects. A user shares an announcement link or a project name. The agent shows which metrics rose, who contributed to the increase, and what evidence is still missing. If the user adds a project to their watchlist, the agent alerts them when the conclusion changes.

## A sample answer for a community

> **AgenC · Is demand broadening?** The total value of completed tasks rose 79%, while the number of tasks fell 84%. One creator address accounted for 90% of the value in the latest period. The data supports a shift toward higher-value tasks. Evidence that more customers are arriving remains weak.

On December 16, 2026, I recalculated the figures for two full periods using the [500 most recent task settlements from the AgenC API](https://api.agenc.ag/api/settlements?limit=500). Both periods use UTC day boundaries.

| Metric | Oct 17–Nov 15 | Nov 16–Dec 15 |
|---|---:|---:|
| Completed tasks with unique IDs | 204 | 32 |
| Distinct task creator addresses | 10 | 7 |
| Recorded settlement value | 1.0251 SOL | 1.8384 SOL |
| Median value per task | 0.005 SOL | 0.010 SOL |
| Largest creator address’s share of value in each period | 21.95% | 90.19% |

**What explains the change?** In the second period, one address created 19 of the 32 tasks, worth a total of 1.6581 SOL. The other six addresses accounted for about 0.1803 SOL. That concentration makes the total highly sensitive to one creator’s decisions. Possible explanations worth checking include a large customer returning, a change in the mix of work, and internal testing.

**What remains unproven?** Addresses and customers do not necessarily correspond one to one. The settlement history cannot identify every internal transaction. Total settlement value and platform revenue are different measures. The [AgenC API documentation](https://agenc.ag/docs/api) distinguishes the settlement history from the activity feed, which can flag internal transactions. These data are insufficient to infer manipulation or quantify organic demand.

**How to reproduce the calculation.** The API response reported the source as `indexed`. The oldest entry at the time of the check was dated July 5, 2026. I grouped `settledAtUnix` into two intervals bounded by midnight UTC on October 17, November 16, and December 16, excluding each interval’s end. Every row in the two intervals had a unique `pda` and `settleSignature`, and all `rewardMint` fields were empty. The totals were 1,025,062,593 and 1,838,362,116 lamports respectively, at 1 billion lamports per SOL. I summed the value by `creator` in each period and divided the largest sum by that period’s total. The endpoint returns a rolling window, so older rows can drop out.

## What drew interest in December 2026?

| Signal | Evidence | Interpretation |
|---|---|---|
| Developers are building data-driven agents | The [Solana Long Tail hackathon, December 1–15](https://superteam.fun/earn/hackathon/long-tail/) recorded [1,056 AI agent submissions](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/), [907 in analytics](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data), [838 in trading](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/), [777 consumer apps](https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/), and [430 Seeker apps](https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data). | Agents ranked first at this event. Prizes influence developer interest. The counts say nothing about active users or paying customers. |
| Traders use Telegram bots | At the time of the check, [DefiLlama](https://defillama.com/protocol/trojan) showed about US$28.21 million in trading volume through Trojan on Solana over 30 days. | This confirms trading activity through Telegram. Volume alone cannot tell us profits, user counts, or how much autonomy AI had. |
| Agents pay for data access | The [Solana Foundation](https://solana.com/news/payments-on-solana-september-2026-in-five-stories) reported a weekly record for agents buying Nansen data on Solana in September, at about US$0.01 per call. | There is demand for machine-to-machine data access. We still need to learn how many people would pay for our reports. |
| Transaction quality needs scrutiny | [Enterprise Onchain](https://www.enterpriseonchain.com/state-of-agents) estimated that 25% of x402 payment value on Solana from January through November 2026 met its criteria for independent purchases. | The filter checks funding sources and requires at least three independent buyers per seller per month. It can exclude genuine transactions with few buyers. The remaining volume cannot automatically be classified as fake. |

## Why build an agent to check claims?

[Surf](https://asksurf.ai/products) already combines news, documents, and market data. [Dune Agent](https://dune.com/docs/docs/agents/dune-agent) writes and runs queries. [Birdeye](https://birdeye.so/data-api/blog/detail/birdeye-data-skills-on-chain-crypto-research-skills-for-ai-agents) provides tools to check Solana wallets and tokens. The question to test is whether users value repeated checks of one specific claim, including alerts when new evidence overturns the original conclusion.

**Hylo** offers a second example. On December 16, [DefiLlama](https://defillama.com/fees/chain/solana) showed a 2,792% increase in weekly fees. [CoinDesk reported on December 12](https://www.coindesk.com/business/2026/12/12/defi-protocol-collected-usd2-68-million-in-fees-as-a-hack-wiped-out-usd9-9-million-in-its-deposits) that about US$2.68 million in fees were linked to the attacker’s transactions. A useful agent would flag that period and request a fresh calculation excluding the incident window before concluding that the project grew. Before subtracting one fee figure from the other, check that both sources calculate fees the same way.

## Test the idea before building an app

1. **Choose early users.** Invite five Indonesian Solana community managers or research writers to try this format. Ask each for one public claim they doubt. No participants have been contacted.
2. **Write two versions.** Compare a standard news summary with a short report covering the claim, evidence for and against it, and the next check. Link figures to sources, state when they were collected, and flag gaps in the data.
3. **Monitor for seven days.** Send updates only for projects participants choose and only when something meaningful changes. Start with two or three protocols that publish data. This monitoring is still a proposal.
4. **Decide whether to continue.** As an initial experimental threshold, proceed if at least three of the five participants request a second check and at least one is willing to try a paid service. A sample this small can guide a decision but cannot represent the wider market.

For the first test, links, public data, and short messages are enough. Wallets, transactions, a new token, and a marketplace of our own can wait until we see repeat demand.
