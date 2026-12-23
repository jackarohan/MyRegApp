# Content style guide

## Writing
- Plain words for a busy treasury reader. Answer first, numbers first. Define each acronym the first time a page uses it. No semicolons, few em dashes.
- Say each thing once. About 300 to 600 words of prose a page. Tables, worked examples, History and Sources do not count.
- Pages state the rule in force, in the present tense. Anything proposed, upcoming or adopted but not yet effective goes in `site/status.json`. Exception: `endgame` and `gsib` have a "What changes in 2028" section because they own those final rules.
- Give dates, not "recently" or "currently". Tables of firm figures carry their publication date in the caption.
- No commentary on individual banks beyond published regulatory figures.
- Official sources only: the agencies, the Federal Register, the eCFR, Congress, the Basel Committee. If a fact cannot be confirmed, leave it out or say so.

## One owner per fact
| Topic | Page |
|---|---|
| Categories I to IV, thresholds | tailoring |
| Minimum ratios, buffers, payout limits | cap-adequacy |
| Final capital rule of December 10, 2026 | endgame, and the guide for risk weights |
| G-SIB scores and surcharges | gsib |
| Stress capital buffer, firm by firm | scb |
| Stress tests and scenarios | stress-testing |

## Page file: `site/pages/<id>.md`
```
---
title: Liquidity Coverage Ratio
short: LCR
category: Liquidity
summary: One plain sentence.
cfr: 12 CFR 249; 12 CFR 50
watch: liquidity coverage ratio; LCR
---
## In short
```
Sections, in this order, only as needed: In short, Who it applies to, Requirements, How it is calculated, Key concepts, What changes in 2028, History, Sources. In short, Who it applies to, Requirements, History and Sources are always there.

- `cfr` makes the eCFR links and tells the watcher which parts to follow. `watch` holds phrases the watcher looks for in press releases and the Federal Register.
- Markdown allowed: paragraphs, `- ` and `1. ` lists, `### ` subheads, `**bold**`, links, tables with a header row. A bold line right above a table is its caption. Link pages as `[LCR](#/lcr)` or `[text](#/lcr/requirements)`.
- History lines: `- 2014-09-03: What happened.` A month or a year alone is fine.

## Moving content: `site/status.json`
```
"lcr": {
  "checked": "2026-12-22",
  "now": "One to three sentences on where the rule stands.",
  "next": [
    {"date": "2028-01-01", "text": "What happens.", "url": "https://..."}
  ]
}
```
`date` is the last day the entry can still be true. After it, the check and the weekly job report the page. Add `"when": "early 2027"` for a looser label. Leave out dates from a yearly calendar the page already shows, and dates another page already carries. Change `checked` only after comparing the page with its sources.

## Glossary: `site/glossary.md`
`**CET1**: Definition in one or two sentences.` One term per line, alphabetical, a blank line between.

## Final rule guide: `site/guide.json`
A reference for most cases, not every case. At most 25 items, one table per item, five conditions per item at most. Name a rare case in `leavesOut` instead of adding it.
```
"title": "Business loans",
"today": "100%",
"by": "Type of loan",
"rows": [ { "name": "Investment grade company", "sa": 95, "erba": 65, "note": "optional" } ],
"details": ["Conditions that commonly change the number. What happens if it does not qualify comes first."],
"leavesOut": "One line."
```
In a row, a number is a risk weight in percent, or a conversion factor with `"factor": true`. Text is an answer in words. `sa` and `erba` below the rows hold the rule section and PDF pages. `today` is today's standardized weight, copied from the Capital Adequacy page. Delete that field everywhere in 2028. If an item's id changes, add its old address to `MOVED` in `site/guide.js`.
