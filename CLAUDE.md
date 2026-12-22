# MyRegApp: project guide

A free, searchable reference to U.S. bank capital and liquidity rules at myreg.app, for bank treasury and regulatory readers. One maintainer. Static files on Netlify, no server, no database, no framework, no packages, no build step that changes files.

## Where things are

| Path | What it is |
|---|---|
| `site/` | The only folder Netlify publishes |
| `site/pages/<id>.md` | One page per rule: how the rule works today. Settled content only |
| `site/status.json` | Everything that moves: per page, the last-checked date, where the rule stands, and what is next |
| `site/glossary.md` | One line per term |
| `site/guide.json` | Every number in the final rule guide, with rule section and PDF page |
| `site/format.js` | Page list and Markdown parser, shared by the app and the check |
| `site/app.js`, `guide.js`, `sec-sa.js`, `style.css`, `sw.js` | The app, the guide, the securitization formula, styles, offline support |
| `scripts/check.mjs` | The check. Run `node scripts/check.mjs --no-dates` before every push |
| `scripts/guide-test.mjs` | Tests for the guide's numbers and formula |
| `scripts/watch.mjs` | The weekly rule watcher, run by `.github/workflows/watch.yml` |
| `docs/content-style-guide.md` | How to write pages, and the file formats |

## Making a change

- **A rule changed:** run `/update-page <page or issue>`. It normally touches two files: the page and `site/status.json`.
- **By hand or from a phone:** edit a file under `site/` on GitHub and commit to main. Netlify runs the check first. If the check fails, the old site stays up and GitHub shows a red cross on the commit with the file and line.
- Nothing needs a version number or a cache bump. Dates live only in `site/status.json`. Offline support is network-first, so an edit shows on the next load.
- To undo a change: `git revert <commit>` and push. The site before the December 2026 rebuild is the tag `before-overhaul`.

## What watches the site

Every Monday the watcher compares each page's `cfr` and `watch` lines with agency press releases, the Federal Register and the eCFR. It opens one GitHub issue per real change, labeled `rule-watch`, naming the page. It also reports dates in `site/status.json` that have passed and pages not checked in 13 months. A source that fails gets its own issue. No issue means nothing changed.

## Rules for edits

- Facts come only from official sources, linked on the page. Someone other than the writer opens the source again before publishing. The role is `.claude/agents/fact-checker.md`.
- Never fill a gap from memory. Leave it out or say it is unconfirmed.
- Each fact has one home, other pages link to it. Owners are listed in the style guide.
- Keep old links working. The alias map is in `site/app.js`.
- This repository is public. Never commit private summaries or anything from an employer. `_working/` is ignored by git for drafts.
- No em-dash-heavy or promotional writing. Follow the style guide.
