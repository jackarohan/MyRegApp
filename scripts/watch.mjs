/* Weekly rule watcher. Usage: node scripts/watch.mjs [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--dry-run] [--pages DIR]
   Reads official sources, matches them with the "cfr" and "watch" lines of each page, and opens one GitHub issue per change.
   --dry-run prints instead of writing. With --since it replays week by week, as if no issue existed before.
   --pages reads page files from another folder, to test other terms. Exits 1 if a source failed. */
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parsePage, parseCfr } from '../site/format.js';

const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? '' : process.argv[i + 1] || ''; };
const DRY = process.argv.includes('--dry-run');
const addDays = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
const daysApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const UNTIL = arg('--until') || new Date().toISOString().slice(0, 10);
const SINCE = arg('--since') || addDays(UNTIL, -30);  // Longer than a week, so a late or failed run loses nothing.
for (const d of [SINCE, UNTIL]) if (!/^\d{4}-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d))) throw new Error(`Not a date: ${d}`);
const inWindow = date => date >= SINCE && date <= UNTIL;

/* ---------- Pages and their terms ---------- */

const DIR = arg('--pages') || fileURLToPath(new URL('../site/pages/', import.meta.url));
const pages = readdirSync(DIR).filter(f => f.endsWith('.md')).map(file => {
  const { meta } = parsePage(readFileSync(join(DIR, file), 'utf8'));
  return {
    id: file.slice(0, -3),
    short: meta.short,
    parts: parseCfr(meta.cfr).map(c => c.url?.match(/title-(\d+)\/part-(\d+)$/)).filter(Boolean).map(m => `${m[1]} CFR ${m[2]}`),
    // "12 CFR 208.43" is watched in the eCFR for that section only.
    sections: parseCfr(meta.cfr).map(c => c.url?.match(/title-(\d+)\/section-(\d+)(\.\d+)$/)).filter(Boolean).map(m => `${m[1]} CFR ${m[2]}${m[3]}`),
    // Acronyms match exactly, other phrases in any case, both also as a plural.
    terms: (meta.watch || '').split(';').map(t => t.trim()).filter(Boolean).map(term => ({ term,
      regex: new RegExp(`(?<![\\w-])${plain(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+')}s?(?![\\w])`, /[a-z]{2}/.test(term) ? 'i' : '') })),
  };
});
if (!pages.some(p => p.terms.length)) throw new Error(`No watch terms found in ${DIR}`);

function plain(html) {
  const names = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', reg: '', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', mdash: '—', ndash: '–', sect: '§' };
  return html.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<!--.*?-->|<(script|style).*?<\/\1>/gs, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
    .replace(/&(\w+);/g, (all, n) => names[n] ?? all).replace(/[‘’]/g, "'").replace(/[‐‑]/g, '-').replace(/\s+/g, ' ').trim();
}

/* ---------- Sources. Each returns items { source, title, text, url, date, parts, rins } or throws. ---------- */

async function get(url, missingOk) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; rule-watcher)' }, signal: AbortSignal.timeout(60000) });
      if (missingOk && res.status === 404) return '';
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = await res.arrayBuffer(), start = new TextDecoder().decode(bytes.slice(0, 100));
      return new TextDecoder(/encoding="windows-1252"/i.test(start) ? 'windows-1252' : 'utf-8').decode(bytes);
    } catch (error) {
      if (attempt === 3) throw new Error(`${error.cause?.code || error.message} at ${url}`);
      await new Promise(done => setTimeout(done, attempt * 3000));
    }
  }
}
const need = (value, what) => { if (!value || value.length === 0) throw new Error(`${what} not found. The page or feed may have changed shape.`); return value; };
const isoDate = text => { const t = Date.parse(`${text} UTC`); return need(!Number.isNaN(t) && new Date(t).toISOString().slice(0, 10), `Date in "${text}"`); };
const years = () => [...new Set([SINCE, UNTIL].map(d => d.slice(0, 4)))];
/* A year page may not exist until the year's first item. After January (press) or April (SR letters) it must. */
const newYear = (year, months) => UNTIL.startsWith(year) && Number(UNTIL.slice(5, 7)) <= months;
const FED = 'https://www.federalreserve.gov';
const article = html => plain('<i' + need(html.split('id="article"')[1], 'Article text').split('id="lastUpdate"')[0]).replace(/^.{0,900}?For (immediate )?release.*? Share /i, '');

async function fedReleases() {
  const items = [];
  for (const year of years()) {
    const html = await get(`${FED}/newsevents/pressreleases/${year}-press.htm`, newYear(year, 1));
    if (!html) continue;
    const rows = [...html.matchAll(/<time>(\d+)\/(\d+)\/(\d{4})<\/time>.*?<a href="([^"]+)">(.*?)<\/a>.*?eventlist__press'?"?>(.*?)<\/p>/gs)];
    for (const [, m, d, y, path, title, type] of need(rows, 'Fed press releases')) {
      const date = `${y}-${m.padStart(2, 0)}-${d.padStart(2, 0)}`;
      if (!inWindow(date) || /Enforcement|Orders on Banking|Monetary Policy/.test(type)) continue;
      const url = new URL(path, FED).href;
      items.push({ source: 'Federal Reserve', title: plain(title), url, date, text: url.startsWith(FED) && url.endsWith('.htm') ? article(await get(url)) : '' });
    }
  }
  return items;
}

async function fedLetters() {
  const items = [];
  for (const year of years()) {
    const html = await get(`${FED}/supervisionreg/srletters/${year}.htm`, newYear(year, 4));
    if (!html) continue;
    for (const path of need([...new Set(html.match(/\/supervisionreg\/srletters\/SR\d+\w*\.htm/gi))], 'SR letters')) {
      const url = FED + path, page = await get(url), text = article(page);
      const date = isoDate(need(text.match(/\b[A-Z][a-z]+ \d{1,2}, \d{4}/), `Date of ${path}`)[0]);
      if (inWindow(date)) items.push({ source: 'Federal Reserve SR letter', title: plain(need(page.match(/<h3 id="title">(.*?)<\/h3>/s), `Title of ${path}`)[1]), url, date, text });
    }
  }
  return items;
}

const rss = xml => need([...xml.matchAll(/<item>(.*?)<\/item>/gs)], 'Feed items').map(([, item]) => {
  const tag = name => need(item.match(new RegExp(`<${name}>(.*?)</${name}>`, 's')), `<${name}>`)[1].trim();
  return { title: plain(tag('title')).replace(/^Press Release: /, ''), url: plain(tag('link')), text: plain(tag('description')), date: isoDate(tag('pubDate').replace(/^\w+, | \d\d:.*$/g, '')) };
});

/* The OCC feed holds ten items, sometimes less than 30 days. Releases are numbered, so walk back from the oldest. */
async function occReleases() {
  const items = rss(await get('https://www.occ.gov/rss/occ_news.xml'));
  for (const item of items) if (inWindow(item.date)) item.text = occText(await get(item.url));
  const oldest = items.reduce((a, b) => (a.date < b.date ? a : b));
  let [, base, number] = need(oldest.url.match(/^(.*\/nr-(?:occ|ia)-\d{4}-)(\d+)\.html$/), 'OCC release number');
  let date = oldest.date, gaps = 0;
  while (date >= SINCE && --number > 0 && gaps < 5) {
    const url = base.replace('nr-ia', 'nr-occ') + number + '.html';
    const html = await get(url, true) || await get(url.replace('nr-occ', 'nr-ia'), true);  // Joint releases are "nr-ia".
    if (!html) { gaps++; continue; }
    gaps = 0;
    date = need(html.match(/name="date\.posted" content="(\d{4}-\d\d-\d\d)/), `Date of ${url}`)[1];
    items.push({ title: plain(need(html.match(/name="og:title" content="([^"]*)"/), `Title of ${url}`)[1]), url, date, text: occText(html) });
  }
  if (gaps >= 5) throw new Error('OCC releases: five numbers in a row are missing');
  return items.map(i => ({ ...i, source: 'OCC' }));
}
const occText = html => plain(need(html.split('occgov-issuance-content')[1], 'OCC release text').replace(/^[^>]*>/, '').split('Related Link')[0].split('</section>')[0]);

async function fdicReleases() {
  return rss(await get('https://public.govdelivery.com/topics/USFDIC_26/feed.rss')).map(i => ({ ...i, source: 'FDIC' }));
}

const AGENCIES = ['federal-reserve-system', 'comptroller-of-the-currency', 'federal-deposit-insurance-corporation',
  'treasury-department', 'national-credit-union-administration', 'financial-crimes-enforcement-network'];
async function register(field, types, agencies) {
  const query = [['per_page', 1000], [`conditions[${field}][gte]`, SINCE], [`conditions[${field}][lte]`, UNTIL],
    ...agencies.map(a => ['conditions[agencies][]', a]), ...types.map(t => ['conditions[type][]', t]),
    ...['title', 'abstract', 'html_url', 'publication_date', 'effective_on', 'cfr_references', 'regulation_id_numbers', 'type'].map(f => ['fields[]', f])];
  const results = [];
  let next = `https://www.federalregister.gov/api/v1/documents.json?${new URLSearchParams(query)}`, total = 0;
  while (next) {
    const page = JSON.parse(await get(next));
    results.push(...need(page.results, 'Federal Register documents'));
    [next, total] = [page.next_page_url, page.count];
  }
  if (results.length < total) throw new Error(`Federal Register returned ${results.length} of ${total} documents`);
  return results.map(r => ({ source: 'Federal Register', title: plain(r.title), text: plain(r.abstract || ''), url: r.html_url, date: r.publication_date,
    effective: r.effective_on, type: r.type, rins: r.regulation_id_numbers, parts: r.cfr_references.map(c => `${c.title} CFR ${c.part}`) }));
}
/* Notices matter only when their title names a topic (such as asset-size thresholds), so their text is not searched. */
const registerDocuments = async () => [...await register('publication_date', ['RULE', 'PRORULE'], AGENCIES),
  ...(await register('publication_date', ['NOTICE'], AGENCIES.slice(0, 3))).map(n => ({ ...n, text: '', parts: [] }))];

/* The safety net: a change to a watched part that no Federal Register rule published or effective that day explains. */
async function ecfrChanges() {
  const rules = [...await register('publication_date', ['RULE'], []), ...await register('effective_date', ['RULE'], [])];
  const watched = pages.flatMap(p => [...p.parts, ...p.sections]), changes = {};
  for (const part of new Set(watched.map(w => w.split('.')[0]))) {
    const [title, number] = part.split(' CFR ');
    const { content_versions: versions } = JSON.parse(await get(`https://www.ecfr.gov/api/versioner/v1/versions/title-${title}.json?part=${number}`));
    for (const v of need(versions, `eCFR versions of ${part}`)) {
      if (!need(v.date, 'eCFR date') || !v.substantive || !inWindow(v.date)) continue;
      if (!watched.includes(part) && !watched.includes(`${title} CFR ${v.identifier}`)) continue;
      const watchers = pages.filter(p => p.sections.includes(`${title} CFR ${v.identifier}`)).map(p => p.id);
      if (rules.some(r => r.parts.includes(part) && [r.date, r.effective].includes(v.date) && covers(r, watchers))) continue;
      (changes[`${v.date} ${part}`] ??= { date: v.date, part, number, title, sections: new Set() }).sections.add(v.identifier);
    }
  }
  return Object.values(changes).map(c => ({ source: 'eCFR', title: `The text of ${c.part} changed (${[...c.sections].slice(0, 6).join(', ')})`, text: '',
    url: `https://www.ecfr.gov/on/${c.date}/title-${c.title}/part-${c.number}`, date: c.date, parts: [c.part, ...[...c.sections].map(s => `${c.title} CFR ${s}`)] }));
}

/* The Federal Register names parts, not sections, so a page that watches one section needs its phrases to match as well. */
const covers = (rule, ids) => { const m = match(rule); return ids.every(id => m && [...m.pages, ...m.also].includes(id)); };

/* ---------- Matching ---------- */

/* Regular items that change no rule. */
const ROUTINE = /enforcement (action|order)|banks examined for CRA|CRA (examination schedule|evaluations|performance evaluations)|sunshine act|information collection|^formations of|^change in bank control|testif(y|ies)|testimony|deposit insurance application|board of directors meeting|civil money penalt|CRA evaluation schedule|^(acting )?comptroller |^secretary |^statement by/i;
const stageOf = ({ title, type }) => type === 'Rule' ? 'final' : type === 'Proposed Rule' || /propos|comment/i.test(title) ? 'proposal' : /final|adopt/i.test(title) ? 'final' : 'other';

function match(item) {
  if (ROUTINE.test(item.title)) return null;
  // News that neither proposes nor adopts anything often names other topics in passing, so only its title counts.
  const stage = stageOf(item), hits = {}, text = stage === 'other' ? item.title : `${item.title} | ${item.text}`;
  for (const p of pages) { const t = p.terms.filter(t => t.regex.test(text)).map(t => t.term); if (t.length) hits[p.id] = t; }
  const direct = pages.filter(p => hits[p.id]);
  // Pages that rest on the same part. A press release gives no parts, so use those of the pages it names.
  const parts = item.parts?.length ? item.parts : stage === 'other' ? [] : direct.flatMap(p => p.parts);
  // A page that watches one section of a part is named only in an issue that has another reason to exist.
  const rests = p => [...p.parts, ...(item.source === 'eCFR' ? p.sections : direct.length ? p.sections.map(s => s.split('.')[0]) : [])];
  const also = pages.filter(p => !hits[p.id] && rests(p).some(x => parts.includes(x))).map(p => p.id);
  return direct.length || also.length ? { ...item, stage, hits, terms: [...new Set(Object.values(hits).flat())],
    pages: direct.length ? direct.map(p => p.id) : also, also: direct.length ? also : [] } : null;
}

/* One change, one issue: the same stage within 45 days, and the same rule number, or a shared phrase with another source
   that is at most 3 days apart or has a similar title. A joined item is still shown, as a comment, so a wrong guess hides nothing. */
const COMMON = /^(agenc|final|propo|feder|reser|board|reque|comme|issue|rules|annou|banks|banki)/;
const stems = title => new Set((title.toLowerCase().match(/[a-z]{4,}/g) || []).map(w => w.slice(0, 5)).filter(w => !COMMON.test(w)));
function similar(a, b) {
  const [x, y] = [stems(a), stems(b)];
  return [...x].filter(w => y.has(w)).length >= Math.max(2, Math.min(x.size, y.size) / 2);
}
const joins = (issue, item) => issue.stage === item.stage && daysApart(issue.date, item.date) <= 45 && (issue.rins.some(r => item.rins?.includes(r)) ||
  (!issue.sources.includes(item.source) && item.terms.some(t => issue.terms.includes(t)) && (daysApart(issue.date, item.date) <= 3 || similar(issue.title, item.title))));

/* ---------- Issues ---------- */

const REPO = process.env.GITHUB_REPOSITORY || 'jackarohan/MyRegApp';
async function github(method, path, body) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60000),
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'rule-watcher' } });
  if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status} to ${method} ${path}`);
  return res.json();
}
const MARK = /<!-- rule-watch (\{.*\}) -->/;
const mark = memory => `<!-- rule-watch ${JSON.stringify(memory).replace(/[<>]/g, '')} -->`;
const safe = text => text.replace(/@/g, '@\u200b').replace(/[<>[\]]/g, ' ');  // No pings or markup from outside text.
const link = i => `[${safe(i.title)}](${i.url}) (${i.source}, ${i.date})`;
const pageLink = id => `[${pages.find(p => p.id === id)?.short || id}](https://myreg.app/#/${id})`;

async function loadIssues() {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = await github('GET', `issues?labels=rule-watch&state=all&per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

const describe = item => [`**What changed:** ${link(item)}`, item.text && `> ${safe(item.text.slice(0, 500))}${item.text.length > 500 ? '…' : ''}`,
  '**Pages to update:**', ...item.pages.map(id => `- ${pageLink(id)}: \`/update-page ${id}\`${item.hits[id] ? ` (matched "${item.hits[id].join('", "')}")` : ' (same regulation part)'}`),
  item.also.length && `**Rest on the same regulation part, check quickly:** ${item.also.map(pageLink).join(', ')}`].filter(Boolean).join('\n\n').replace(/\n\n- /g, '\n- ');

async function report(item, known) {
  if (known.some(k => k.urls.includes(item.url))) return;
  const issue = known.find(k => joins(k, item));
  if (issue) {
    issue.urls.push(item.url); issue.sources.push(item.source); issue.rins.push(...item.rins || []); issue.terms.push(...item.terms);
    if (DRY) return console.log(`    + joins #${issue.number}: ${item.date} ${item.source}: ${item.title}`);
    const { number, body, ...memory } = issue;
    await github('POST', `issues/${number}/comments`, { body: `Also published about this change:\n\n${describe(item)}` });
    issue.body = body.replace(MARK, () => mark(memory));
    await github('PATCH', `issues/${number}`, { body: issue.body });
    return;
  }
  const memory = { title: item.title, urls: [item.url], sources: [item.source], rins: item.rins || [], date: item.date, stage: item.stage, terms: item.terms };
  const verb = { final: 'Final rule', proposal: 'Proposal', other: 'News' }[item.stage];
  const names = item.pages.slice(0, 3).map(id => pages.find(p => p.id === id).short).join(', ') + (item.pages.length > 3 ? ` and ${item.pages.length - 3} more` : '');
  const title = `${verb} for ${names}: ${safe(item.title)}`.slice(0, 200), body = `${describe(item)}\n\n${mark(memory)}`;
  if (DRY) {
    known.push({ ...memory, number: known.length + 1 });
    console.log(`  #${known.length} ${item.date} ${title}\n      ${item.url}\n      pages: ${item.pages.map(p => `${p} (${item.hits[p]?.join(', ') || 'part'})`).join('; ')} | same part: ${item.also.join(', ')}`);
  } else known.push({ ...memory, body, number: (await github('POST', 'issues', { title, body, labels: ['rule-watch'] })).number });
}

/* One standing issue: opened when there is something to say, updated when that changes, closed when it is over. */
async function standing(title, lines, issues) {
  if (DRY) return lines.length && console.log(`\nWould open or update "${title}":\n${lines.map(l => `- ${l}`).join('\n')}`);
  const issue = issues.find(i => i.title === title && i.state === 'open'), body = lines.map(l => `- ${safe(l)}`).join('\n');
  if (lines.length && !issue) await github('POST', 'issues', { title, body, labels: ['rule-watch'] });
  else if (lines.length && issue.body !== body) {
    await github('PATCH', `issues/${issue.number}`, { body });
    await github('POST', `issues/${issue.number}/comments`, { body: `The list above changed. It is now:\n\n${body}` });
  } else if (!lines.length && issue) {
    await github('POST', `issues/${issue.number}/comments`, { body: 'Solved. Closed by the weekly watcher.' });
    await github('PATCH', `issues/${issue.number}`, { state: 'closed' });
  }
}

/* What check.mjs reports only when its date checks are on: passed dates and pages not checked for a year. */
function dateProblems() {
  const run = (...options) => {
    const { stdout, stderr, status } = spawnSync(process.execPath, [fileURLToPath(new URL('check.mjs', import.meta.url)), ...options], { encoding: 'utf8' });
    if (status > 1 || status === null || !/All good|problems? found/.test(stdout)) throw new Error(`check.mjs did not run: ${stderr.slice(0, 300)}`);
    return stderr.split('\n').filter(Boolean);
  };
  const always = new Set(run('--no-dates'));
  return run().filter(line => !always.has(line));
}

/* ---------- Run ---------- */

const SOURCES = { 'Federal Reserve press releases': fedReleases, 'Federal Reserve SR letters': fedLetters, 'OCC news releases': occReleases,
  'FDIC press releases': fdicReleases, 'Federal Register': registerDocuments, 'eCFR': ecfrChanges };
const failures = [], items = [];
await Promise.all(Object.entries(SOURCES).map(async ([name, source]) => {
  try {
    const found = await source(), kept = found.filter(i => inWindow(i.date));
    const oldest = found.map(i => i.date).sort()[0];
    items.push(...kept);
    console.log(`${name}: ${kept.length} items${kept.length ? `, oldest seen ${oldest}` : ''}`);
  } catch (error) { failures.push(`${name}: ${error.message}`); }
}));
let dated = null;
try { dated = dateProblems(); } catch (error) { failures.push(`Date checks: ${error.message}`); }

/* A page checked after a change was published already covers it. A replay with --since ignores this. */
let checked = {};
try { checked = JSON.parse(readFileSync(new URL('../site/status.json', import.meta.url), 'utf8')); } catch { /* check.mjs reports it */ }
const covered = item => !arg('--since') && item.pages.every(id => checked[id]?.checked > item.date && checked[id].checked <= UNTIL);

const matched = items.map(match).filter(item => item && !covered(item)).sort((a, b) => a.date.localeCompare(b.date) || a.source.localeCompare(b.source));
const issues = DRY ? [] : await loadIssues();
const known = issues.filter(i => MARK.test(i.body)).map(i => ({ ...JSON.parse(i.body.match(MARK)[1]), number: i.number, body: i.body }));
if (DRY && arg('--since')) {
  for (let from = SINCE; from <= UNTIL; from = addDays(from, 7)) {
    const to = [addDays(from, 6), UNTIL].sort()[0];
    console.log(`\nWeek ${from} to ${to}`);
    for (const item of matched) if (item.date >= from && item.date <= to) await report(item, known);
  }
} else for (const item of matched) await report(item, known);
if (dated) await standing('Dates have passed or pages need a yearly check', dated, issues);
await standing('Watcher problem', failures.sort(), issues);
if (DRY) console.log(`\n${known.length} issues, ${matched.length} matching items.`);
for (const failure of failures) console.error(`Source failed: ${failure}`);
process.exitCode = failures.length ? 1 : 0;
