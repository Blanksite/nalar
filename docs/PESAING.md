# Why would people open Nalar every day?

**Product research, December 16, 2026** · [Sample report](../examples/HARIAN.md) · [28-day replay](../examples/REPLAY.md) · [User test plan](UJI-PENGGUNA.md)

## Where to start

Start with Solana research writers and community managers in Indonesia who already publish regular updates. Help them answer one question before they hit send.

> Which of yesterday’s claims can I still stand behind today? If something changed, what should I write instead, and what evidence supports it?

Give them a short draft they can copy, two calculations they can check, and a threshold to test when the next data arrives. Occasional price watchers have less reason to come back. This initial audience is a hypothesis. We haven’t interviewed Indonesian users yet.

## What competitors already cover

We reviewed public documentation, sample reports, release notes, and community projects. We did not test paid accounts or run a representative survey. Integrations or custom prompts may support features we couldn’t find in the documentation.

| User task | Nansen | Surf | Implication for Nalar |
|---|---|---|---|
| Check a viral post | [X link verification](https://academy.nansen.ai/changelog/see-a-thesis-on-x-verify-it-in-seconds) has been available since October 15, 2026. | [Research](https://asksurf.ai/products) cross-checks market data, news, and onchain evidence. A [Solana briefing](https://asksurf.ai/pulse/en/solana-frontier-traders-liquidity-capture) already questioned an apparent surge in adoption. | Users can already paste a link elsewhere to check it. |
| Get a morning briefing | [Nansen Pro](https://academy.nansen.ai/help/articles/9412804-nansen-pro) supports custom daily summaries and alerts. [Agent memory](https://academy.nansen.ai/changelog/nansen-agent-now-has-memory) stores preferences. | [Crypto Pulse](https://asksurf.ai/products) reports more than 80 AI briefings a day. [Studio](https://asksurf.ai/blog/en/introducing-surf-studio-and-agent-stack) supports automated reports and notification integrations. | Scheduled summaries, local languages, and Telegram help reach users. They offer little competitive advantage on their own. |
| See whether activity lasts | [Chain God Mode](https://academy.nansen.ai/help/articles/1025513-chain-god-mode-101) covers active addresses and fees. A [NEAR report](https://nansen.ai/post/near-q3-2026-report) connects releases to usage. | The [Pantera × Surf case study](https://agents.asksurf.ai/prediction-market/case-study) shows wallet cohorts, retention, and daily updates. | Competitors already measure retention and examine how incentives affect activity. |
| Correct yesterday’s post | [Nansen Pulse](https://github.com/eljunie1996-droid/nansen-pulse), a community project, stores hypotheses about fund flows for manual review. [Then](https://github.com/winsznx/then) checks claims against historical labels. | [Surf’s initial Hylo report](https://asksurf.ai/pulse/en/hylo-pause-hyusd-solana-venue-contagion) documented early uncertainty. [CoinDesk](https://www.coindesk.com/business/2026/12/12/defi-protocol-collected-usd2-68-million-in-fees-as-a-hack-wiped-out-usd9-9-million-in-its-deposits) published investigative findings the same day. We couldn’t confirm which appeared first. | Test whether writers want a tool that identifies affected sentences, preserves the original data, reruns the numbers, and drafts a correction for the original audience. We found no evidence of a single ready-to-use feature covering all four steps. |

**One technical constraint worth testing.** Surf lists Solana in its [token holder documentation](https://platform.asksurf.ai/docs/data-api/token/holders). The network lists we checked for [DEX swaps](https://platform.asksurf.ai/docs/data-api/token/dex-trades) and [transaction lookup by hash](https://platform.asksurf.ai/docs/data-api/onchain/tx) omit Solana. This finding applies only to those endpoints. Test direct access to Solana transactions before promising transaction-level evidence.

## Closer competitors than expected

- [NOP Intel](https://nopintel.com/crypto-token-watchlist-alerts) saves a baseline, keeps a decision journal, and sends alerts when evidence changes.
- [CryptoDetective](https://cryptodetective.ai/) advertises project monitoring and explains changes in the context of the original hypothesis.
- [RWA Sonar](https://rwasonar.com/watch.html) checks issuer documents and onchain data. It distinguishes failed data retrieval from a successful check that found no change.
- [Open Ledger Crypto](https://www.openledgercrypto.com/call-ledger) revisits price direction forecasts after 24 hours.

Nalar’s narrower opportunity is to **recheck claims about growth in Solana product usage before writers repeat them**. A lasting advantage could emerge if users save their claims, refine metric definitions, and mark which alerts actually changed their writing. Access to public data alone is easy to replicate.

## How strong is the evidence of demand?

Two comments in a [CryptoMarkets discussion](https://www.reddit.com/r/CryptoMarkets/comments/1xzaldm/is_there_any_website_which_compiles_all_relevant/) asked for short explanations of what changed and a way to group stories that copy the same source. In a [CoinMarketCap discussion](https://www.reddit.com/r/CoinMarketCap/comments/1ygcntp/diamond_notifications/), one user said repeated promotions led them to disable all notifications. These are individual experiences with other products. A [small make.fun contest](https://make.fun/bounty/u-cukimbekk-the-daily-solana-research-formula-6210d10f) asked for an automated daily Solana research workflow. Its US$2 prize offers only a weak signal of interest.

We have no evidence that Nansen or Surf users would switch, dislike alerts in general, or pay for Nalar. Compare writing time and quality against the tools they already use.

## Testing the hypothesis with real data

We selected two promising cases, then added Orca and Raydium to see whether the test always reversed the trend. We collected the data on December 16, 2026. All comparisons end on December 15 UTC and can be reproduced from the [local snapshot](../examples/observations.json).

| Project | Overall change | After exclusion | What the evidence supports |
|---|---:|---:|---|
| [AgenC](https://api.agenc.ag/api/settlements?limit=500) | +79.3% | −82.4% | One creator address accounted for 90.2% of the latest total. Broader demand remains unproven. |
| [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees) | +2,792.1% | −68.5% | One day accounted for 99.2% of weekly fees. Read the figures alongside reports of the incident. |
| [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees) | −56.6% | −62.4% | The decline persisted after removing the peak day. |
| [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) | −34.4% | −35.3% | Removing the peak day had little effect on the result. |

For AgenC, we identified the creator address with the highest settlement value in the latest 30 days and excluded it from both 30-day periods. For the other three protocols, we removed the peak day in the latest seven days and the same weekday a week earlier. The [methodology](METODE.md) explains potential biases. This test measures how much the result depends on one component. It cannot prove manipulation, quantify organic activity, or count people.

## What surprised us in the replay

The [November 18–December 15 replay](../examples/REPLAY.md) recorded 27 status changes across 112 checks. Only five checks warranted review, spread over **4 of 28 days**. Four projects are too few to generalize from. Even so, the result challenges the idea that notifications alone will bring people back every day.

The initial December 2–15 test missed Hylo’s December 11 spike because the decline after exclusion was only 6.3%. After seeing that result, we added a rule for extreme concentration. The number of flagged checks in that period rose from three to four. Replaying November 18–December 1 yielded one flag. The windows overlap, and we used the sample to develop the rule. The next test needs fresh data.

**Product decision.** Give daily publishers a review of their previous writing and a draft they can edit. Give project followers updates when the evidence changes materially. Measure how often users adopt a draft or revise a claim. If the benefit turns out to be weekly, adjust the schedule.
