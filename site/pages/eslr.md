---
title: Enhanced Supplementary Leverage Ratio
short: eSLR
category: Capital
summary: The extra leverage buffer that the largest U.S. banks hold above the 3% supplementary leverage ratio, whatever the risk of their assets.
cfr: 12 CFR 217; 12 CFR 3; 12 CFR 324
watch: supplementary leverage ratio; total leverage exposure; leverage capital standards; eSLR
---
## In short
- The supplementary leverage ratio (SLR) is tier 1 capital divided by total leverage exposure. The minimum is 3%.
- The enhanced SLR (eSLR) adds a buffer for U.S. global systemically important banks (G-SIBs).
- Holding company buffer: half of the firm's method 1 G-SIB surcharge, with no cap.
- Bank subsidiary buffer: the same figure, capped at 1%, so the total is never above 4%.
- This calibration took effect on April 1, 2026. It replaced a flat 2% holding company buffer and a 6% well-capitalized threshold for bank subsidiaries.

## Who it applies to
- **3% SLR:** [Category I, II and III](#/tailoring) firms. Category IV firms are outside it.
- **eSLR buffer:** the eight U.S. G-SIB holding companies and their insured bank subsidiaries.

The Federal Reserve and FDIC define covered banks as G-SIB subsidiaries. The OCC instead covers national banks and federal savings associations whose holding company has more than $700 billion in total assets or more than $10 trillion in custody. When the rule was adopted, that test captured only G-SIB subsidiaries.

## Requirements
A firm must hold tier 1 capital above 3% plus its buffer to avoid limits on dividends, buybacks and discretionary bonuses. The limits tighten in quarters: a payout cap of 60%, then 40%, 20% and 0% of eligible retained income as the buffer is used up.

**Requirement by method 1 surcharge**

| Method 1 surcharge | Holding company buffer | Bank buffer | Holding company total | Bank total |
|---|---|---|---|---|
| 1.0% | 0.50% | 0.50% | 3.50% | 3.50% |
| 1.5% | 0.75% | 0.75% | 3.75% | 3.75% |
| 2.0% | 1.00% | 1.00% | 4.00% | 4.00% |
| 2.5% | 1.25% | 1.00% (cap) | 4.25% | 4.00% |
| 3.5% | 1.75% | 1.00% (cap) | 4.75% | 4.00% |
| 4.5% | 2.25% | 1.00% (cap) | 5.25% | 4.00% |

Use the method 1 figure, not the surcharge a firm reports. A [G-SIB's surcharge](#/gsib) is the higher of method 1 and method 2. The firm table there does not show method 1 separately. To work it out, use the [method 1 formula and bands](#/gsib/how-it-is-calculated).

The holding company leverage buffer for [total loss-absorbing capacity](#/tlac) uses the same calibration.

## How it is calculated
SLR = tier 1 capital ÷ total leverage exposure. Exposure has no risk weights, so a Treasury bond counts the same as a corporate loan. On-balance-sheet assets are a daily average over the quarter. Off-balance-sheet exposures are the average of the three month-ends.

**What counts in total leverage exposure**

| Component | Measurement |
|---|---|
| On-balance-sheet assets | Carrying value, less amounts deducted from tier 1 capital |
| Derivatives | For firms using the standardized approach for counterparty credit risk (SA-CCR): replacement cost plus potential future exposure, multiplied by 1.4 unless the counterparty is a commercial end-user |
| Sold credit protection | Effective notional amount, less qualifying offsets |
| Repo and securities lending | Gross receivables unless netting criteria are met, plus counterparty credit risk |
| Other off-balance-sheet items | Notional times the credit conversion factor, with a 10% floor. Commitments that are not unconditionally cancelable convert at 20% up to one year and 50% beyond |

Custody banks exclude certain central bank deposits, up to the amount of custody clients' linked deposits. No general exclusion exists for Treasuries or reserves.

**Worked example: a hypothetical G-SIB holding company with a 2.0% method 1 surcharge**

| Item | Amount |
|---|---|
| On-balance-sheet assets, excluding repo and derivatives | $3,500 billion |
| Derivatives | $42 billion |
| Repo and securities lending | $658 billion |
| Off-balance-sheet items after conversion | $70 billion |
| **Total leverage exposure** | **$4,270 billion** |
| Tier 1 capital | $200 billion |
| SLR (200 ÷ 4,270) | 4.68% |
| Requirement (3.00% + 50% × 2.0%) | 4.00% |
| Headroom | 0.68 percentage points, or about $29 billion of tier 1 capital |

## Key concepts
- **Backstop:** the agencies want risk-based requirements to bind first. When leverage binds, low-risk activity such as Treasury market intermediation costs as much capital as riskier lending.
- **Effect of the 2026 calibration:** the agencies estimated that it lowers tier 1 requirements for affected holding companies by less than 2% in aggregate. Bank subsidiaries see larger cuts, but holding company requirements generally keep that capital inside the group.

## History
- 2014-04-08: Agencies adopt the eSLR, effective January 1, 2018.
- 2020-04-01: The Federal Reserve temporarily excludes Treasuries and reserves from holding companies' exposure.
- 2021-03-31: The temporary exclusion expires.
- 2025-06-27: Agencies propose tying the buffer to the method 1 surcharge.
- 2025-11-25: Agencies adopt the final rule and add the 1% cap for bank subsidiaries.
- 2026-01-01: Optional early adoption begins.
- 2026-04-01: The final rule takes effect.

## Sources
- [12 CFR part 217, sections 217.10 and 217.11](https://www.ecfr.gov/current/title-12/chapter-II/subchapter-A/part-217)
- [12 CFR 3.11, OCC leverage buffer](https://www.ecfr.gov/current/title-12/section-3.11)
- [90 FR 55248, eSLR final rule (December 1, 2025)](https://www.federalregister.gov/documents/2025/12/01/2025-21626/regulatory-capital-rule-modifications-to-the-enhanced-supplementary-leverage-ratio-standards-for-us)
- [Agencies' press release on the final rule (November 25, 2025)](https://www.federalreserve.gov/newsevents/pressreleases/bcreg20251125b.htm)
- [90 FR 30780, eSLR proposal (July 10, 2025)](https://www.federalregister.gov/documents/2025/07/10/2025-12787/regulatory-capital-rule-modifications-to-the-enhanced-supplementary-leverage-ratio-standards-for-us)
- [Agencies' press release on the proposal (June 27, 2025)](https://www.federalreserve.gov/newsevents/pressreleases/bcreg20250627a.htm)
- [Temporary exclusion announcement (April 1, 2020)](https://www.federalreserve.gov/newsevents/pressreleases/bcreg20200401a.htm)
- [Expiry of the temporary exclusion (March 19, 2021)](https://www.federalreserve.gov/newsevents/pressreleases/bcreg20210319a.htm)
- [79 FR 24528, original eSLR rule (May 1, 2014)](https://www.federalregister.gov/documents/2014/05/01/2014-09367/regulatory-capital-rules-regulatory-capital-enhanced-supplementary-leverage-ratio-standards-for)
- [Federal Reserve press release on the 2014 rule (April 8, 2014)](https://www.federalreserve.gov/newsevents/pressreleases/bcreg20140408a.htm)
