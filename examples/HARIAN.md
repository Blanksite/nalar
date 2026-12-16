# Nalar · Dec 15, 2026

**Sample data replay.**
Data retrieved at 2026-12-16T06:05:29.530Z. Days start at midnight UTC.

## What needs review before publication?

No new flags among projects with complete comparisons. The table still shows which conclusions change after adjustment.

| Project | Original change | Adjusted change | Status |
|---|---:|---:|---|
| [AgenC](https://api.agenc.ag/api/settlements?limit=500) | +79.3% | -82.4% | rise turns into a decline |
| [Hylo](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees) | +2,792.1% | -68.5% | rise turns into a decline |
| [Orca](https://api.llama.fi/summary/fees/orca?dataType=dailyFees) | -56.6% | -62.4% | down after adjustment |
| [Raydium](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) | -34.4% | -35.3% | down after adjustment |

For AgenC, Nalar excludes the top creator address by value in the latest period from both 30-day windows. For protocol fees, it excludes the latest week’s peak day and the same weekday in the previous week.

## What to check next

How much does each project need on Dec 16, 2026 for its rolling total to match or exceed the next baseline? The minimum equals the shortfall after carrying over the remaining days. Source revisions can change it.

| Project | Carryover | Next baseline | Minimum for the next day |
|---|---:|---:|---:|
| AgenC | 1.83836 SOL | 1.02506 SOL | Already covered |
| Hylo | US$2,765,608 | US$97,106 | Already covered |
| Orca | US$611,301 | US$1,784,019 | US$1,172,718 |
| Raydium | US$1,204,503 | US$2,165,135 | US$960,632 |

## Evidence and suggested wording

### AgenC · Monitor

> In the 30 days ending Dec 15, 2026, the value of completed AgenC tasks rose 79.3%. With the latest period’s top creator address excluded from both periods, the total fell 82.4%.

- Dec 14, 2026 · +80.7% → -81.8% (**rise turns into a decline**). Dec 15, 2026 · **rise turns into a decline**.
- Yesterday’s reconstructed threshold was 0 SOL. The daily total on Dec 15, 2026 was 0 SOL. The carryover already met the threshold.
- Original totals 1.02506 SOL → 1.83836 SOL. Adjusted totals 1.02506 SOL → 0.18026 SOL.
- The top creator address accounted for 90.2% of the latest total (19 of 32 tasks). Its task value went from 0 SOL to 1.6581 SOL.
- Completed tasks 204 → 32. Creator addresses 10 → 7. No addresses appeared in both periods.
- Check whether other creators return. Several people can share an address, and one person can use several. The index may include internal activity.

[Source](https://api.agenc.ag/api/settlements?limit=500) · Oct 17, 2026 through Nov 15, 2026 vs. Nov 16, 2026 through Dec 15, 2026 (UTC).

### Hylo · Monitor

> In the 7 days ending Dec 15, 2026, Hylo’s protocol fees on Solana rose 2,792.1%. With the peak on Dec 11, 2026 and its counterpart on Dec 4, 2026 excluded, the total fell 68.5%.

- Dec 14, 2026 · +2,760.2% → -63.9% (**rise turns into a decline**). Dec 15, 2026 · **rise turns into a decline**.
- Yesterday’s reconstructed threshold was US$0. The daily total on Dec 15, 2026 was US$2,468. The carryover already met the threshold.
- Original totals US$95,929 → US$2,774,349. Adjusted totals US$71,323 → US$22,462.
- The peak on Dec 11, 2026 accounted for 99.2% of the week’s fees (US$2,751,887). Fees on the same weekday a week earlier totaled US$24,606.
- Check again on Dec 18, 2026, when the peak leaves the latest window. Fees do not measure unique users.

[Source](https://api.llama.fi/summary/fees/hylo?dataType=dailyFees) · Dec 2, 2026 through Dec 8, 2026 vs. Dec 9, 2026 through Dec 15, 2026 (UTC).

### Orca · Monitor

> In the 7 days ending Dec 15, 2026, Orca’s protocol fees on Solana fell 56.6%. With the peak on Dec 9, 2026 and its counterpart on Dec 2, 2026 excluded, the total fell 62.4%.

- Dec 14, 2026 · -54.3% → -59.9% (**down after adjustment**). Dec 15, 2026 · **down after adjustment**.
- Yesterday’s reconstructed threshold was US$1,108,166. The daily total on Dec 15, 2026 was US$104,733. The total fell short.
- Original totals US$1,771,630 → US$768,197. Adjusted totals US$1,627,123 → US$611,301.
- The peak on Dec 9, 2026 accounted for 20.4% of the week’s fees (US$156,896). Fees on the same weekday a week earlier totaled US$144,507.
- Check again on Dec 16, 2026, when the peak leaves the latest window. Fees do not measure unique users.

[Source](https://api.llama.fi/summary/fees/orca?dataType=dailyFees) · Dec 2, 2026 through Dec 8, 2026 vs. Dec 9, 2026 through Dec 15, 2026 (UTC).

### Raydium · Monitor

> In the 7 days ending Dec 15, 2026, Raydium’s protocol fees on Solana fell 34.4%. With the peak on Dec 9, 2026 and its counterpart on Dec 2, 2026 excluded, the total fell 35.3%.

- Dec 14, 2026 · -37% → -38.4% (**down after adjustment**). Dec 15, 2026 · **down after adjustment**.
- Yesterday’s reconstructed threshold was US$1,043,615. The daily total on Dec 15, 2026 was US$252,588. The total fell short.
- Original totals US$2,297,962 → US$1,506,935. Adjusted totals US$1,862,703 → US$1,204,503.
- The peak on Dec 9, 2026 accounted for 20.1% of the week’s fees (US$302,432). Fees on the same weekday a week earlier totaled US$435,259.
- Check again on Dec 16, 2026, when the peak leaves the latest window. Fees do not measure unique users.

[Source](https://api.llama.fi/summary/fees/raydium?dataType=dailyFees) · Dec 2, 2026 through Dec 8, 2026 vs. Dec 9, 2026 through Dec 15, 2026 (UTC).

Nalar recalculates yesterday’s comparison from the latest data. Detecting revisions requires a prior local record. A reversal shows how much the result depends on the excluded day or address. Establishing the cause takes further research.
