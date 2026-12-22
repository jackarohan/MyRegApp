---
title: Liquidity Coverage Ratio
short: LCR
category: Liquidity
summary: Large banks must hold enough high-quality liquid assets to cover projected net cash outflows over a 30-day stress.
cfr: 12 CFR 249; 12 CFR 50; 12 CFR 329
watch: liquidity coverage ratio; LCR; high-quality liquid assets; liquidity risk measurement standards; liquidity framework; liquidity reform; discount window collateral; Regulation WW
---
## In short
- The Liquidity Coverage Ratio (LCR) is high-quality liquid assets (HQLA) divided by total net cash outflows over 30 days. The minimum is 100%.
- The outflow side is scaled by category: 100% for global systemically important banks (G-SIBs) and Category II, 100% or 85% for Category III, 70% for covered Category IV firms.
- Category IV firms are covered only if they have $50 billion or more in weighted short-term wholesale funding.
- Most covered firms calculate the ratio every business day. Category IV firms calculate it on the last business day of the month.
- Inflows can offset at most 75% of outflows.

## Who it applies to
Categories are explained on the [tailoring page](#/tailoring). Wholesale funding is the average over four quarters.

| Firm | Share of net outflows to cover | Calculated |
|---|---|---|
| G-SIB, and its bank subsidiaries with $10 billion or more in assets | 100% | Each business day |
| Category II | 100% | Each business day |
| Category III, weighted short-term wholesale funding of $75 billion or more | 100% | Each business day |
| Category III, below $75 billion | 85% | Each business day |
| Category IV, weighted short-term wholesale funding of $50 billion or more | 70% | Last business day of the month |
| Category IV, below $50 billion | Not subject | Not applicable |

U.S. intermediate holding companies of foreign banks are covered on the same category scale. U.S. branches and agencies of foreign banks are not covered by this rule.

Bank subsidiaries of Category II and III firms are also covered once they reach $10 billion in assets. They must meet the ratio on their own.

The Federal Reserve rule is [12 CFR 249](https://www.ecfr.gov/current/title-12/part-249). The OCC and FDIC versions are 12 CFR 50 and 12 CFR 329.

## Requirements
**Minimum.** HQLA must be at least equal to total net cash outflows. The minimum ratio is 100% for every covered firm, because the category percentage reduces the outflow amount and not the ratio.

**Eligible assets.** HQLA must be unencumbered and under the control of the function that manages liquidity risk. The firm must be able to monetize it and must periodically sell or repo a sample.

**Liquidity held in subsidiaries.** A parent may count a consolidated subsidiary's HQLA up to that subsidiary's net cash outflows, whether or not the subsidiary has its own LCR requirement. It may count more only if the extra could be transferred to the parent in stress without legal or supervisory restriction, including the limits in [Regulation W](#/reg-w).

**Shortfall.** A firm must notify its regulator on any business day the ratio falls below 100%. For firms on daily calculation, three consecutive business days below the minimum triggers a written remediation plan.

**Disclosure.** Covered holding companies publish their LCR each quarter.

## How it is calculated
LCR = HQLA amount ÷ total net cash outflows

Total net cash outflows = category percentage × (outflows − the lesser of inflows and 75% of outflows + maturity mismatch add-on)

**HQLA levels, haircuts and caps (12 CFR 249.20 and 249.21)**

| Level | Main assets | Haircut | Cap |
|---|---|---|---|
| Level 1 | Reserve Bank balances, U.S. Treasuries, securities backed by the full faith and credit of the U.S. (such as Ginnie Mae), qualifying sovereign and multilateral debt with a 0% risk weight | 0% | None |
| Level 2A | Investment-grade senior debt and guaranteed securities of U.S. government-sponsored enterprises (GSEs), qualifying sovereign and multilateral debt with a risk weight of 20% or less | 15% | Level 2A and 2B together: 40% of HQLA |
| Level 2B | Investment-grade corporate debt, Russell 1000 common shares, investment-grade municipal obligations | 50% | 15% of HQLA |

Agency and other sovereign securities in Level 1, and everything in Level 2, must also be liquid and readily marketable. Corporate debt and shares issued by financial companies do not qualify. Level 1 is counted net of any reserve balance requirement. The caps are tested as held and again after unwinding secured transactions that mature within 30 days.

**Main outflow rates (12 CFR 249.32)**

| Funding or commitment | Rate |
|---|---|
| Stable retail deposits | 3% |
| Other retail deposits, insured or not | 10% |
| Operational deposits, fully insured and not in escrow | 5% |
| Other operational deposits | 25% |
| Non-operational, non-financial wholesale, fully insured and not brokered | 20% |
| Other non-operational, non-financial wholesale | 40% |
| Non-operational, financial wholesale | 100% |
| Secured funding backed by Level 1 | 0% |
| Secured funding backed by Level 2A | 15% |
| Secured funding from 20% risk-weight sovereigns, GSEs and multilateral banks, not backed by Level 1 or 2A | 25% |
| Secured funding backed by Level 2B | 50% |
| Secured funding backed by assets that are not HQLA | 100% |
| Undrawn committed credit and liquidity lines to retail customers | 5% |
| Undrawn committed credit lines to non-financial companies | 10% |
| Undrawn committed liquidity lines to non-financial companies | 30% |
| Undrawn committed credit and liquidity lines to banks and their holding companies | 50% |
| Undrawn committed credit lines to other financial companies | 40% |
| Undrawn committed liquidity lines to other financial companies | 100% |
| Undrawn committed lines to special purpose entities that issue commercial paper or securities | 100% |

Wholesale and secured rates apply to funding that matures within 30 days. Brokered and sweep deposits, deposits placed by a third party for a retail customer, derivatives and collateral calls have their own rates. Main inflow rates are 50% for retail and non-financial wholesale payments due and 100% for payments due from financial companies.

### Worked example
A firm at the 100% category percentage has $20 billion of HQLA after haircuts and caps. No wholesale deposit is fully insured and there is no maturity mismatch add-on.

| Item | Balance ($ billions) | Rate | Outflow ($ billions) |
|---|---|---|---|
| Stable retail deposits | 40 | 3% | 1.2 |
| Other retail deposits | 25 | 10% | 2.5 |
| Operational deposits | 30 | 25% | 7.5 |
| Non-financial, non-operational deposits | 15 | 40% | 6.0 |
| Financial, non-operational deposits | 5 | 100% | 5.0 |
| Undrawn retail lines | 10 | 5% | 0.5 |
| Undrawn non-financial credit lines | 8 | 10% | 0.8 |
| Secured funding, not backed by HQLA | 4 | 100% | 4.0 |
| **Total outflows** | | | **27.5** |

1. Inflows are $10.0 billion. The cap is 75% × 27.5 = $20.6 billion, so all inflows count.
2. Net cash outflows are 27.5 − 10.0 = $17.5 billion.
3. LCR = 20.0 ÷ 17.5 = **114%**.

At an 85% category percentage, net outflows would be $14.9 billion and the LCR 134%.

## Key concepts
**Stable retail deposit.** A deposit that is fully insured and either sits in a transactional account or belongs to a customer with another established relationship with the bank.

**Operational deposit.** A wholesale deposit needed for services such as clearing, custody or cash management that meets the tests in 12 CFR 249.4(b).

**Maturity mismatch add-on.** An extra outflow amount for firms whose net outflows with a contractual maturity peak before day 30. It is the largest cumulative net outflow on any day in the window, less the day-30 figure, with each floored at zero.

## History
- 2013-01-07: The Basel Committee publishes the LCR standard.
- 2014-10-10: The U.S. final rule is published.
- 2015-01-01: The requirement starts at 80%, rising to 90% in 2016.
- 2017-01-01: The full 100% minimum applies.
- 2018-08-31: Investment-grade municipal obligations are added to Level 2B.
- 2019-12-31: The category percentages of 100%, 85% and 70% take effect.

## Sources
- [12 CFR 249, Liquidity Risk Measurement, Standards, and Monitoring (Regulation WW)](https://www.ecfr.gov/current/title-12/part-249)
- [79 FR 61440, LCR final rule (October 10, 2014)](https://www.federalregister.gov/documents/2014/10/10/2014-22520/liquidity-coverage-ratio-liquidity-risk-measurement-standards)
- [83 FR 44451, municipal obligations as HQLA (August 31, 2018)](https://www.federalregister.gov/documents/2018/08/31/2018-18610/liquidity-coverage-ratio-rule-treatment-of-certain-municipal-obligations-as-high-quality-liquid)
- [84 FR 59230, category thresholds for capital and liquidity rules (November 1, 2019)](https://www.federalregister.gov/documents/2019/11/01/2019-23800/changes-to-applicability-thresholds-for-regulatory-capital-and-liquidity-requirements)
- [Federal Reserve, LCR frequently asked questions](https://www.federalreserve.gov/supervisionreg/topics/liquidity-coverage-ratio-faqs.htm)
- [Basel Committee, LCR standard (January 2013)](https://www.bis.org/publ/bcbs238.htm)
