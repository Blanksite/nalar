# How Nalar measures change

Rules v1 · [Calculations](../src/checks.mjs) · [Priority rules](../src/report.mjs) · [Data collection](../src/sources.mjs)

## 1. Timing and coverage

Each check uses the last complete UTC calendar day. Midnight UTC is 07:00 in Jakarta. Sources may update late or revise published values. Nalar records the observation period and retrieval time separately.

- **AgenC** returns up to 500 recent settlements from its [public index](https://api.agenc.ag/api/settlements?limit=500). The [AgenC API documentation](https://agenc.ag/docs/api) describes indexed mode and limits on internal activity data. Use only indexed transactions where `rewardMint` is null. Determine coverage from the raw page before filtering by token. If the page is full, discard its potentially truncated oldest day. Two periods require 60 complete days. Count identical records once and withhold judgment on conflicting IDs or signatures. Sum lamports before converting to SOL. An empty day inside the index coverage counts as zero recorded settlements. Indexing gaps remain possible.
- **DefiLlama** provides [daily fees](https://github.com/DefiLlama/api-docs/blob/main/llms-free.txt) for [18 tracked products](../src/projects.mjs) including [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees), [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees), and [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees). Sum only Solana components in `totalDataChartBreakdown`. Any missing day in a 14-day window makes coverage incomplete. An explicit zero is valid.
- The collector limits each response to 8 MiB and 15 seconds, rejects redirects, and retains up to 90 days. A full live run queries 19 public sources with at most three requests in flight at once. CLI project arguments limit collection to the selected sources. The replay keeps the original four-project cohort.

## 2. Two checks for concentration

Percentage change = 100 × (current value − previous value) ÷ previous value. The percentage is undefined when the previous value is zero. Reports round displayed figures.

**AgenC over consecutive 30-day periods.** Find the creator address contributing the most task value in the latest period. Recalculate both periods without that address. Break ties by choosing the lexicographically first identifier. Returning addresses are those in both sets of task creators. A creator may use several addresses, and the data may include internal work. The check does not assess creator reputation or worker quality.

**Protocol fees over consecutive weeks.** Find the highest-fee day of the latest week, choosing the earliest day in a tie. Exclude that day and the same weekday seven days earlier. Both periods now contain the same six weekdays. Choosing the peak from the latest period biases the result toward a weaker trend. This test measures how sensitive the conclusion is to that choice. Removing a day also removes legitimate activity.

## 3. What changed since yesterday?

The daily brief flags a reversal if the original and adjusted changes have opposite signs. Otherwise, an original change below 10% counts as small. A change that drops below 10% only after adjustment signals a weaker trend. In all other measurable cases the direction holds. Thresholds use absolute magnitudes. The dashboard’s [Reality Check](FITUR.md) adds a separate test of how widely the trend appears.

The brief highlights four types of changes.

1. A reversal with both magnitudes at least 10% begins, ends, or changes direction.
2. An increase that survives adjustment changes directly to a decrease that survives adjustment, or vice versa.
3. Growth first reaches 100% or more while one component accounts for at least 90% of the latest value. We added this rule after observing Hylo. The replay also calculates results under the earlier rules.
4. Revised inputs change saved figures or components for the same end date and a compatible method version. Nalar checks the latest successful local record for the current or previous evaluation day. It does not rescan the full archive.

Priority findings appear in Markdown. Nalar sends no external alerts. The replay recalculates past dates using a single snapshot. Reproducing a provider revision requires an archive collected at the time.

## 4. The next threshold

Move both windows forward one day. The next comparison period is already complete. In the new current period, only tomorrow’s value is unknown.

**Tomorrow’s minimum = max(0, next comparison total − value carried into the new window).**

For Orca on December 15, 2026, the next comparison total was $1,784,019. The six days remaining in the new period contributed $611,301. Fees on December 16 would need to reach $1,172,718 for the seven-day total to match the previous period. This arithmetic threshold says nothing about the likelihood of reaching it. If tomorrow’s value can be zero, the report says “Already covered.”

On the next check on the same computer, Nalar uses the last saved threshold for the preceding date if available. Otherwise it labels the threshold as reconstructed. Records in `.nalar/history/` are unsigned and editable by the device owner.

## 5. Limits of interpretation

Task settlement values and protocol fees have different units and meanings. Nalar keeps them separate. It cannot count unique people, filter all bot activity, connect transactions to incidents, verify feature usage automatically, or establish causality. Trace uncertain findings back to the original source before publishing.
