/* Checks every file in site/ against the format. Usage: node scripts/check.mjs [--no-dates]
   Prints one line per problem (file:line message) and exits 1 if there is any. --no-dates skips checks that fail with time. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PAGES, CATEGORIES, SECTIONS, LINK, slug, parsePage, parseGlossary, parseCfr } from '../site/format.js';

const DATES = !process.argv.includes('--no-dates');
const TODAY = new Date().toISOString().slice(0, 10);
const SITE = new URL('../site/', import.meta.url);

const OFFICIAL = ['federalreserve.gov', 'occ.gov', 'occ.treas.gov', 'fdic.gov', 'treasury.gov', 'federalregister.gov',
  'govinfo.gov', 'ecfr.gov', 'congress.gov', 'bis.org', 'fsb.org', 'ffiec.gov', 'ncua.gov', 'fincen.gov',
  'uscode.house.gov', 'sec.gov', 'cftc.gov', 'regulations.gov', 'reginfo.gov'];
const OPTIONAL = ['How it is calculated', 'Key concepts', 'What changes in 2028'];
const OWNERS_OF_2028 = ['endgame', 'gsib'];
/* Capitals that need no explanation: agencies, citations, regulation letters, Roman numerals, ratings and company names. */
const KNOWN = new Set(('US USC CFR FR SR FDIC OCC SEC CFTC NCUA CEO CFO LLC II III IV VI VII VIII IX WW YY QQ LL Y-9LP ' +
  'USA GE BBB JPMorgan BNY PNC HSBC UBS TD MUFG BMO RBC DB DWS M&T').split(' '));
/* Status words belong in status.json. "Expected" counts only as a forecast: "the rule is expected to", "expected in 2027",
   "Expected: ...". Expected losses and what supervisors expect of firms ("firms are expected to") are fine. */
const MOVING = /\b(is expected to|expected (?:in|by) (?:early |mid-?|late |the |Q[1-4] |\d|January|February|March|April|May|June|July|August|September|October|November|December)|expected:|pending|proposed|not yet|currently)/gi;

let problems = 0;
const problem = (file, line, message) => { problems++; console.error(`site/${file}${line ? `:${line}` : ''}  ${message}`); };
const read = file => {
  try { return readFileSync(new URL(file, SITE), 'utf8').replace(/\r/g, ''); }
  catch { problem(file, 0, 'File is missing.'); return ''; }
};

const isDate = d => /^\d{4}(-\d\d){0,2}$/.test(d) && !Number.isNaN(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d);
const isFullDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && isDate(d);

function checkUrl(file, line, url) {
  let host = '';
  try { host = new URL(url).hostname; } catch { /* reported below */ }
  if (!url.startsWith('https://') || !OFFICIAL.some(d => host === d || host.endsWith(`.${d}`))) {
    problem(file, line, `Not a link to an official source: ${url}`);
  }
}

/* Links, plus any Markdown or HTML the site would show as raw text. */
function checkText(file, line, text) {
  for (const [, , url] of text.matchAll(LINK)) {
    if (url.startsWith('https:')) { checkUrl(file, line, url); continue; }
    const [, id, section, more] = url.split('/');
    const known = ['timeline', 'glossary'].includes(id) ? !section
      : id === 'guide' ? !section || guideItems.includes(`${section}/${more}`)
      : pages[id] && !more && (!section || section === 'status' || pages[id].sections.some(s => s.slug === section));
    if (!known) problem(file, line, `Link goes nowhere: ${url}`);
  }
  const rest = text.replace(LINK, '$1\u0001').replace(/\*\*([^*]+)\*\*/g, '$1');
  const bad = rest.match(/\] ?\(|\(#\/|\u0001\)(?![^(]*$)|<\/?[a-z][^>]*>|`|\*|!\[|&[a-z]+;|(?<!\w)_\w[^_]*_(?!\w)|https?:\/\//i);
  if (bad) problem(file, line, `Not allowed or badly formed near "${rest.slice(Math.max(0, bad.index - 15), bad.index + 25)}".`);
}

function checkLine(file, line, text) {
  if (/^\s+[#|]|^[–—•] /.test(text)) problem(file, line, `Start the line with "## ", "| " or "- ", without a space before it: "${text.slice(0, 40)}"`);
  if (/^\s+(-|\*|\d+\.) /.test(text)) problem(file, line, 'Nested lists are not allowed. Start the line with "- ".');
  else if (/^(#|####+)( |$)|^[*+] |^>|^(---|___)|^#+[^# ]/.test(text)) problem(file, line, `Markdown outside the allowed set: "${text.slice(0, 40)}"`);
  checkText(file, line, text.replace(/^### /, ''));
}

/* ---------- Pages ---------- */

const pages = {}, texts = {};
let guideItems = [];
try { guideItems = JSON.parse(read('guide.json')).groups.flatMap(g => g.items.map(i => `${g.id}/${i.id}`)); } catch { /* reported with the app files below */ }
for (const id of PAGES) {
  texts[id] = read(`pages/${id}.md`);
  if (texts[id]) pages[id] = parsePage(texts[id]);
}
for (const file of readdirSync(new URL('pages/', SITE))) {
  if (!PAGES.includes(file.replace(/\.md$/, ''))) problem(`pages/${file}`, 0, 'Not in the PAGES list in site/format.js.');
}
const glossaryText = read('glossary.md');
const glossary = parseGlossary(glossaryText);
const terms = new Set(glossary.flatMap(g => [g.term, ...g.term.split(' ')]));

for (const [id, page] of Object.entries(pages)) {
  const file = `pages/${id}.md`;
  const { meta, sections } = page;
  if (!texts[id].startsWith('---\n')) problem(file, 1, 'The file must start with a "---" line.');
  for (const key of ['title', 'short', 'category', 'summary', 'watch']) if (!meta[key]) problem(file, 1, `Front matter has no "${key}".`);
  if (!('cfr' in meta)) problem(file, 1, 'Front matter has no "cfr" line. Leave it empty if no regulation holds the rule.');
  for (const { text, url } of parseCfr(meta.cfr)) if (!url) problem(file, 1, `cfr entry should look like "12 CFR 249": "${text}"`);
  for (const key of ['cfr', 'watch']) if (meta[key]?.includes(',')) problem(file, 1, `Separate the entries in "${key}" with ";", not ",".`);
  if (meta.watch && !/[^;\s]/.test(meta.watch)) problem(file, 1, '"watch" has no phrase.');
  for (const key of ['title', 'summary']) checkText(file, 1, meta[key] || '');
  if (meta.category && !CATEGORIES.includes(meta.category)) problem(file, 1, `Unknown category "${meta.category}".`);

  let last = -1;
  for (const { name, line, lines } of sections) {
    const order = SECTIONS.indexOf(name);
    if (order < 0) problem(file, line, `Unknown section "${name}". Allowed: ${SECTIONS.join(', ')}.`);
    else if (order <= last) problem(file, line, `Section "${name}" is out of order or repeated.`);
    if (name === 'What changes in 2028' && !OWNERS_OF_2028.includes(id)) problem(file, line, `Only ${OWNERS_OF_2028.join(' and ')} may have this section.`);
    if (!lines.some(l => l.trim())) problem(file, line, `Section "${name}" is empty.`);
    last = Math.max(last, order);
  }
  for (const name of SECTIONS) {
    if (!OPTIONAL.includes(name) && !sections.some(s => s.name === name)) problem(file, 0, `Section "${name}" is missing.`);
  }

  const start = texts[id].split('\n').indexOf('---', 1) + 1;
  texts[id].split('\n').slice(start, (sections[0]?.line || 1) - 1).forEach((l, i) => {
    if (l.trim()) problem(file, start + i + 1, 'Text before the first section is not shown.');
  });
  checkAcronyms(file, 1, meta.summary || '', texts[id]);

  for (const section of sections) {
    section.lines.forEach((text, i) => {
      if (!text.trim()) return;
      const line = section.line + i + 1;
      checkLine(file, line, text);
      if (section.name === 'Sources') {
        if (!/^- \[[^\]]+\]\(https:\/\/[^\s)]+\)[^[]*$/.test(text)) problem(file, line, 'A source must look like "- [title](https://...)".');
        return;
      }
      checkAcronyms(file, line, text, texts[id]);
      if (section.name === 'History') return checkHistory(file, line, text);
      if (section.name === 'What changes in 2028') return;
      for (const [word] of text.replace(LINK, '$1').matchAll(MOVING)) problem(file, line, `"${word}" sounds like moving content, which belongs in status.json.`);
    });
    checkTables(file, section);
  }
}

function checkHistory(file, line, text) {
  const [, date] = text.match(/^- (\S+): \S/) || [];
  if (!date) problem(file, line, 'A History line must look like "- 2014-09-03: event".');
  else if (!isDate(date)) problem(file, line, `Not a valid date: "${date}"`);
  else if (date > TODAY) problem(file, line, `History date ${date} is in the future. It belongs in status.json.`);
}

function checkTables(file, { line, lines }) {
  const width = l => l.trim().replace(/^\||\|$/g, '').split('|').length;
  lines.forEach((text, i) => {
    if (!text.startsWith('|') || lines[i - 1]?.startsWith('|')) return;
    if (!/^\|[\s:|-]+\|$/.test(lines[i + 1] || '')) problem(file, line + i + 1, 'A table needs a header row, then a "|---|---|" row.');
    for (let j = i; lines[j]?.startsWith('|'); j++) {
      if (width(lines[j]) !== width(text)) problem(file, line + j + 1, `Table row has ${width(lines[j])} cells, its header has ${width(text)}.`);
    }
  });
}

/* Words with two capitals together (so not KeyCorp) must be in the glossary, in KNOWN, or written out on the page as "Long Name (LN)". */
function checkAcronyms(file, line, text, pageText) {
  const known = word => terms.has(word) || KNOWN.has(word) || pageText.includes(`(${word})`) || pageText.includes(`(${word}s)`);
  const words = text.replace(LINK, '$1').match(/[A-Za-z0-9][A-Za-z0-9&-]*/g) || [];
  for (const word of new Set(words)) {
    const single = word.replace(/s$/, '');
    if (known(word) || known(single)) continue;
    const unknown = single.split('-').filter(p => /[A-Z][0-9&]*[A-Z]/.test(p) && !known(p) && !known(p.replace(/s$/, '')));
    const hyphenated = /^([A-Z]+-)+[A-Z]+$/.test(single) && !single.split('-').every(known);  // such as G-SIB
    if (unknown.length || hyphenated) problem(file, line, `"${single}" is not in glossary.md and not written out on this page.`);
  }
}

/* ---------- Glossary ---------- */

glossaryText.split('\n').forEach((text, i) => {
  if (text.trim() && !/^\*\*[^*]+\*\*: \S/.test(text)) problem('glossary.md', i + 1, 'A term must look like "**TERM**: definition".');
});
glossary.forEach(({ term, def, line }, i) => {
  checkText('glossary.md', line, def);
  const before = glossary[i - 1]?.term;
  if (before && before.localeCompare(term, 'en', { sensitivity: 'base' }) > 0) problem('glossary.md', line, `"${term}" should come before "${before}".`);
  if (glossary.findIndex(g => slug(g.term) === slug(term)) !== i) problem('glossary.md', line, `"${term}" is listed twice.`);
});

/* ---------- status.json ---------- */

const statusText = read('status.json');
let status;
try { status = JSON.parse(statusText); } catch (error) {
  problem('status.json', jsonErrorLine(statusText, error), `Not valid JSON, often a missing or extra comma just before this line. ${error.message}`);
}
if (status !== undefined && (!status || typeof status !== 'object' || Array.isArray(status))) { problem('status.json', 1, 'It must be one { } block with an entry per page.'); status = null; }
if (status) {
  for (const id of PAGES) if (statusText.split(`\n  "${id}": {`).length > 2) problem('status.json', 0, `"${id}" is listed twice.`);
  const lineOf = (id, text) => {
    const from = statusText.indexOf(`"${id}": {`);
    const at = text ? statusText.indexOf(JSON.stringify(text), from) : from;
    return at < 0 ? 0 : statusText.slice(0, at).split('\n').length;
  };
  for (const id of Object.keys(status)) if (!PAGES.includes(id)) problem('status.json', lineOf(id), `"${id}" is not a page.`);
  for (const id of PAGES) checkStatus(id, status[id], text => lineOf(id, text));
}

function checkStatus(id, entry, lineOf) {
  const fail = (text, message) => problem('status.json', lineOf(text), `${id}: ${message}`);
  if (!entry || !Object.keys(entry).length) return fail('', 'no entry yet. It needs "checked", "now" and "next".');
  const { checked, now, next } = entry;
  if (typeof now !== 'string' || !now) fail('', '"now" is missing.');
  else checkText('status.json', lineOf(now), now);
  if (!isFullDate(checked)) fail(checked, '"checked" must be a date like 2026-12-22.');
  else if (Date.parse(checked) > Date.parse(TODAY) + 864e5) fail(checked, `"checked" is in the future: ${checked}`);
  else if (DATES && Date.parse(TODAY) - Date.parse(checked) > 400 * 864e5) fail(checked, `last checked ${checked}, over 13 months ago.`);
  if (!Array.isArray(next)) return fail('', '"next" must be a list. Use [] if nothing is known.');
  for (const { date, text, url } of next) {
    if (!isFullDate(date)) fail(date, `a "next" entry needs a date like 2028-01-01, found "${date}".`);
    else if (DATES && date < TODAY) fail(text, `"next" date ${date} has passed. Move it to History or update it.`);
    if (typeof text !== 'string' || !text) fail(date, 'a "next" entry has no "text".');
    else checkText('status.json', lineOf(text), text);
    checkUrl('status.json', lineOf(text), String(url));
  }
}

/* Node words JSON errors in several ways: with a line, with a position, or with only a quoted snippet. */
function jsonErrorLine(text, { message }) {
  const line = message.match(/line (\d+)/)?.[1];
  if (line) return Number(line);
  const position = message.match(/position (\d+)/)?.[1];
  const snippet = message.match(/"((?:.|\n)*)" is not valid JSON/)?.[1].replace(/^\.\.\.|\.\.\.$/g, '');
  const at = position ? Number(position) : snippet ? text.indexOf(snippet) + snippet.length / 2 : text.length;
  return text.slice(0, at).split('\n').length;
}

/* ---------- App files. A typo here would leave a blank site. ---------- */

for (const file of readdirSync(SITE).filter(f => f.endsWith('.js'))) {
  const { status: code, stderr } = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: read(file), encoding: 'utf8' });
  if (code) problem(file, 0, `Does not run: ${stderr.trim().split('\n').slice(0, 5).join(' ')}`);
}
for (const file of readdirSync(SITE).filter(f => f.endsWith('.json') && f !== 'status.json')) {
  try { JSON.parse(read(file)); } catch (error) { problem(file, 0, `Not valid JSON. ${error.message}`); }
}
for (const [, path] of read('index.html').matchAll(/(?:src|href)="\/([^"#]+)"/g)) {
  if (!existsSync(new URL(path, SITE))) problem('index.html', 0, `Uses a missing file: ${path}`);
}

console.log(problems ? `\n${problems} problem${problems > 1 ? 's' : ''} found.`
  : `All good: ${PAGES.length} pages, ${glossary.length} glossary terms${DATES ? '' : ' (date checks skipped)'}.`);
process.exitCode = problems ? 1 : 0;
