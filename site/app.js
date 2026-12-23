/* MyRegApp. Loads the Markdown pages, status.json and glossary.md, then draws the view named by the URL hash.
   File formats and the page list are in format.js. Colour theme is in theme.js. */
import { PAGES, CATEGORIES, LINK, slug, parsePage, parseHistory, parseGlossary, parseCfr } from './format.js';
import { guide } from './guide.js';

const $ = id => document.getElementById(id);
const main = $('main'), sidebar = $('sidebar'), searchBox = $('search'), tip = $('tip');

const pages = {};      // id -> parsed page, or null if its file failed to load
let status = null;     // id -> { checked, now, next }, or null if status.json is missing or broken
let glossary = [];     // [{ term, def }]

/* ---------- Text helpers ---------- */

const esc = text => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plain = text => text.replace(LINK, '$1').replace(/\*\*/g, '').replace(/^(#+|-|\d+\.) /gm, '')
  .replace(/^\|[\s:|-]+\|$/gm, '').replace(/\s*\|\s*\n\s*\|/g, '; ').replace(/^\||\|$/gm, '')
  .replace(/\s*\|\s*/g, ' · ').replace(/\s+/g, ' ').trim();
const external = (url, html) => `<a href="${esc(url)}" target="_blank" rel="noopener">${html}</a>`;

/* Bold and links. Everything is escaped first, so file text can never become HTML. */
function inline(text) {
  return esc(text)
    .replace(LINK, (_, label, url) => url.startsWith('#') ? `<a href="${url}">${label}</a>`
      : `<a href="${url}" target="_blank" rel="noopener">${label}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

/* The allowed Markdown subset: paragraphs, one-level lists, ### subheads and pipe tables. */
function blocks(lines) {
  const out = [];
  for (let i = 0; i < lines.length;) {
    const take = pattern => {
      const taken = [];
      while (i < lines.length && pattern.test(lines[i])) taken.push(lines[i++]);
      return taken;
    };
    const line = lines[i];
    if (!line.trim()) i++;
    else if (line.startsWith('### ')) { out.push(`<h3>${inline(line.slice(4))}</h3>`); i++; }
    else if (line.startsWith('- ')) out.push(list('ul', take(/^- /)));
    else if (/^\d+\. /.test(line)) out.push(list('ol', take(/^\d+\. /)));
    else if (line.startsWith('|')) out.push(table(take(/^\|/)));
    else if (/^\*\*[^*]+\*\*$/.test(line) && lines[i + 1]?.startsWith('|')) {
      i++;
      out.push(table(take(/^\|/), line.slice(2, -2)));
    } else out.push(`<p>${inline([lines[i++], ...take(/^(?!- |\d+\. |\||### |\s*$)/)].join(' '))}</p>`);
  }
  return out.join('');
}

const list = (tag, lines) =>
  `<${tag}>${lines.map(l => `<li>${inline(l.replace(/^(-|\d+\.) /, ''))}</li>`).join('')}</${tag}>`;

/* On phones a "wide" table scrolls sideways, and its "long" columns get room for text. */
function table(lines, caption) {
  const rows = lines.map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
  const [head, ...body] = rows.filter(cells => !cells.every(c => /^:?-+:?$/.test(c)));
  const longest = head.map((_, i) => Math.max(...[head, ...body].map(r => plain(r[i] || '').length)));
  const wide = head.length > 3 || (head.length === 3 && Math.max(...longest) > 100);
  const long = i => i && longest[i] > 60 ? ' class="long"' : '';
  return `<div class="table" tabindex="0" role="region" aria-label="${esc(caption || 'Table')}"><table${wide ? ' class="wide"' : ''}>
    ${caption ? `<caption>${inline(caption)}</caption>` : ''}
    <thead><tr>${head.map((c, i) => `<th scope="col"${long(i)}>${inline(c)}</th>`).join('')}</tr></thead>
    <tbody>${body.map(r => `<tr>${r.map((c, i) => `<td${long(i)}>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/* "2014-09-03" -> "Sep 3, 2014". Also takes "2019-10" and "2019". */
function showDate(date, month = 'short') {
  const [y, m, d] = String(date).split('-').map(Number);
  if (!m) return String(date);
  const options = { year: 'numeric', month, day: d ? 'numeric' : undefined, timeZone: 'UTC' };
  return new Date(Date.UTC(y, m - 1, d || 1)).toLocaleDateString('en-US', options);
}

/* The reader's own date, as YYYY-MM-DD. */
function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

const titleOf = id => pages[id]?.meta.title || id;
const shortOf = id => pages[id]?.meta.short || titleOf(id);
const nextOf = id => Array.isArray(status?.[id]?.next) ? status[id].next : [];

/* ---------- Views: each returns { title, html } ---------- */

function homeView() {
  const groups = CATEGORIES.map(category => {
    const rows = PAGES.filter(id => pages[id]?.meta.category === category).map(id => {
      const { title, short, summary } = pages[id].meta;
      return `<li><a href="#/${id}"><strong>${esc(title)}</strong>
        ${short && short !== title && !/\s/.test(short) ? `<span class="tag">${esc(short)}</span>` : ''}</a><p>${esc(summary)}</p></li>`;
    });
    return rows.length ? `<section><h2>${esc(category)}</h2><ul class="cards">${rows.join('')}</ul></section>` : '';
  });
  const failed = PAGES.filter(id => !CATEGORIES.includes(pages[id]?.meta.category));
  return {
    title: '',
    html: `<h1>U.S. bank regulations</h1>
      <p class="lead">What each capital, liquidity and structural rule requires, who it applies to and where it stands.</p>
      ${groups.join('')}
      ${failed.length ? `<p class="note">Could not load: ${failed.map(esc).join(', ')}. Reload to try again.</p>` : ''}`,
  };
}

function pageView(id) {
  const page = pages[id];
  if (!page) {
    return { title: 'Page not loaded', html: `<h1>This page could not be loaded</h1>
      <p>Check your connection and reload, or go to <a href="#/">all regulations</a>.</p>` };
  }
  const { title, short, category, summary, cfr } = page.meta;
  const section = (s, i) => `<section id="/${id}/${s.slug}" class="${s.slug}">
    <h2>${esc(s.name)}${i ? ` <a class="anchor" href="#/${id}/sections">Sections</a>` : ''}</h2>${s.slug === 'history' ? historyList(page) : blocks(s.lines)}</section>`;
  const inShort = page.sections.filter(s => s.slug === 'in-short');
  const others = page.sections.filter(s => s.slug !== 'in-short');
  const rules = parseCfr(cfr).map(r => r.url ? external(r.url, esc(r.text)) : esc(r.text));
  const backlinks = PAGES.filter(other => other !== id && linksTo(other, id));
  return {
    title,
    html: `<article>
      <a class="up" href="#/">‹ All regulations</a>
      <p class="eyebrow">${esc(category)}${short && short !== title ? ` · ${esc(short)}` : ''}</p>
      <h1>${esc(title)}</h1>
      <p class="lead">${esc(summary)}</p>
      ${statusLink(id)}
      ${rules.length ? `<p class="cfr">Regulation text: ${rules.join(' · ')}</p>` : ''}
      ${inShort.map(section).join('')}
      <section id="/${id}/status" class="status">${statusBlock(id)}</section>
      <nav id="/${id}/sections" class="chips" aria-label="Sections">
        ${others.map(s => `<a href="#/${id}/${s.slug}">${esc(s.name)}</a>`).join('')}</nav>
      ${others.map(section).join('')}
      ${backlinks.length ? `<section class="backlinks"><h2>Mentioned on</h2>
        <p>${backlinks.map(b => `<a href="#/${b}">${esc(titleOf(b))}</a>`).join(' · ')}</p></section>` : ''}
    </article>`,
  };
}

/* The line under the summary that points to what is coming, from status.json only. */
function statusLink(id) {
  const { checked, now } = status?.[id] || {};
  if (!now) return '';
  const step = nextOf(id).filter(n => n.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  const first = step ? `Next step: ${step.when || showDate(step.date)}` : 'Where it stands';
  return `<p class="status-link"><a href="#/${id}/status">${esc(first)}.${
    checked ? ` Checked ${esc(showDate(checked))}` : ''}</a></p>`;
}

function statusBlock(id) {
  const { checked, now } = status?.[id] || {};
  if (!now) return `<h2>Where it stands</h2><p>The status of this rule could not be loaded.</p>`;
  const next = nextOf(id).toSorted((a, b) => a.date < b.date ? -1 : 1);
  return `<h2>Where it stands</h2><p>${inline(now)}</p>
    <h3>What is next</h3>
    ${next.length ? `<ul class="dates">${next.map(n => dateRow(n)).join('')}</ul>` : '<p>No dated step is known.</p>'}
    ${checked ? `<p class="checked">Last checked ${esc(showDate(checked, 'long'))}</p>` : ''}`;
}

/* One dated line. Takes a status "next" entry or a History entry. */
function dateRow({ date, when, text, url }, id) {
  const overdue = url && date < today() ? ' <em>This date has passed. Check the source for the outcome.</em>' : '';
  return `<li><time datetime="${esc(date)}">${esc(when || showDate(date))}</time>
    <span>${id ? `<a class="tag" href="#/${id}">${esc(shortOf(id))}</a> ` : ''}${inline(text)}${overdue}
    ${/^https:/.test(url) ? external(url, 'Source') : ''}</span></li>`;
}

const historyList = page => `<ul class="dates">${parseHistory(page).map(h => dateRow(h)).join('')}</ul>`;

/* Does page `from`, or its status, link to page `to`? */
function linksTo(from, to) {
  const text = (pages[from]?.sections || []).flatMap(s => s.lines).join('\n') + (status?.[from]?.now || '');
  return [...text.matchAll(LINK)].some(([, , url]) => url.split('/')[1] === to && url.startsWith('#'));
}

function timelineView(asked) {
  const filter = PAGES.includes(asked) && pages[asked] ? asked : '';
  const ids = filter ? [filter] : PAGES;
  const entries = ids.flatMap(id => [...(pages[id] ? parseHistory(pages[id]) : []), ...nextOf(id)].map(e => ({ ...e, id })))
    .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const group = (name, rows) => `<section><h2>${name}</h2>${rows.length
    ? `<ul class="dates">${rows.map(e => dateRow(e, e.id)).join('')}</ul>` : '<p>Nothing dated.</p>'}</section>`;
  const options = PAGES.filter(id => pages[id])
    .map(id => `<option value="${id}"${id === filter ? ' selected' : ''}>${esc(titleOf(id))}</option>`);
  return {
    title: filter ? `Timeline: ${shortOf(filter)}` : 'Timeline',
    html: `<h1>Timeline</h1>
      <p class="lead">Every dated event on this site. Upcoming: soonest first. Past: newest first.</p>
      <p><label>Show <select id="filter"><option value="">All regulations</option>${options.join('')}</select></label></p>
      ${group('Upcoming', entries.filter(e => e.date > today()).reverse())}
      ${group('Past', entries.filter(e => e.date <= today()))}`,
  };
}

function glossaryView() {
  return {
    title: 'Glossary',
    html: `<h1>Glossary</h1><p class="lead">${glossary.length ? `${glossary.length} terms used on this site.`
      : 'The glossary could not be loaded. Reload to try again.'}</p>
      <dl>${glossary.map(g => `<div id="/glossary/${slug(g.term)}"><dt>${esc(g.term)}</dt><dd>${inline(g.def)}</dd></div>`).join('')}</dl>`,
  };
}

function notFoundView() {
  return { title: 'Not found', html: '<h1>Page not found</h1><p>There is nothing at this address. Go to <a href="#/">all regulations</a>.</p>' };
}

/* ---------- Search ---------- */

const escRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* One pattern per word. Hyphens are optional, so "gsib" finds "G-SIB". */
const patterns = query => query.split(/[\s-]+/).filter(Boolean)
  .map(word => new RegExp([...word].map(escRegExp).join('-?'), 'i'));

function searchView(query) {
  const words = patterns(query);
  if (!words.length) return homeView();
  const hits = [...PAGES.filter(id => pages[id]).map(id => searchPage(id, words, query)), ...glossary.map(g => searchTerm(g, words, query)),
    ...guide.entries().map(e => searchGuide(e, words, query))]
    .filter(Boolean).sort((a, b) => b.score - a.score);
  return {
    title: `Search: ${query}`,
    html: `<h1>Search</h1>
      <p class="lead" role="status">${hits.length || 'No'} ${hits.length === 1 ? 'result' : 'results'} for “${esc(query)}”</p>
      <ul class="cards">${hits.map(h => `<li><a href="${h.url}"><strong>${mark(h.title, words)}</strong>
        <span class="tag">${mark(h.tag, words)}</span></a><p>${mark(h.text, words)}</p></li>`).join('')}</ul>`,
  };
}

const sameName = (a = '', b) => a.replace(/-/g, '').toLowerCase() === b.replace(/-/g, '').toLowerCase();
const hasAll = (text, words) => words.every(w => w.test(text));

/* Links to the section that best matches, with the text around the first match. */
function searchPage(id, words, query) {
  const { meta, sections } = pages[id];
  const names = `${id} ${meta.title} ${meta.short}`;
  const parts = [{ url: `#/${id}`, text: meta.summary || '' },
    { url: `#/${id}/status`, text: plain([status?.[id]?.now || '', ...nextOf(id).map(n => n.text)].join(' ')) },
    ...sections.map(s => ({ url: `#/${id}/${s.slug}`, text: plain(s.lines.join('\n')) }))];
  if (!hasAll([names, ...parts.map(p => p.text)].join(' '), words)) return null;
  const inName = hasAll(names, words);
  const exact = [id, meta.short, meta.title].some(n => sameName(n, query));
  const phrase = phraseOf(words);
  const count = p => words.filter(w => w.test(p.text)).length + phrase.test(p.text);
  const heading = sections.find(s => s.lines.some(l => /^(###|\*\*[^*]+\*\*$)/.test(l) && phrase.test(l)));
  const best = inName ? parts[0] : parts.find(p => heading && p.url.endsWith(`/${heading.slug}`))
    ?? parts.reduce((a, b) => count(b) > count(a) ? b : a);
  const matches = parts.filter(p => count(p) >= words.length).length;
  return { url: best.url, title: meta.title, tag: meta.short || id, text: snippet(best.text, words),
    score: (exact ? 1000 : 0) + (inName ? 500 : 0) + (heading ? 200 : 0) + (hasAll(meta.summary || '', words) ? 100 : 0)
      + 10 * words.filter(w => w.test(names)).length + matches };
}

function searchTerm({ term, def }, words, query) {
  if (!hasAll(`${term} ${def}`, words)) return null;
  const score = sameName(term, query) ? 900 : hasAll(term, words) ? 400 : 0;
  return { url: `#/glossary/${slug(term)}`, title: term, tag: 'Glossary', text: plain(def), score };
}

/* Finds guide items by title, by "also" (the other names bankers use) and, ranked last, by description. */
function searchGuide(entry, words, query) {
  const names = `${entry.title} ${entry.also ?? ''}`;
  const topic = patterns(query.replace(/risk[\s-]weights?\b/i, ''));  // so "credit card risk weight" finds Credit cards
  if (topic.length) words = topic;
  if (!hasAll(`${names} ${entry.text}`, words)) return null;
  return { ...entry, score: sameName(entry.title, query) ? 800 : hasAll(names, words) ? 300 : 0 };
}

/* The words together, in order. */
const phraseOf = words => new RegExp(words.map(w => w.source).join('[\\s-]+'), 'i');

/* Text around the whole phrase, or else around the place where most of the words are close together. */
function snippet(text, words) {
  const starts = words.flatMap(w => [...text.matchAll(new RegExp(w, 'gi'))].map(m => m.index)).sort((a, b) => a - b);
  const near = n => words.filter(w => w.test(text.slice(n, n + 80))).length;
  const phrase = text.search(phraseOf(words));
  const at = phrase >= 0 ? phrase : starts.reduce((a, b) => near(b) > near(a) ? b : a, starts[0] ?? text.length);
  const start = at < 80 || at === text.length ? 0 : text.indexOf(' ', at - 70) + 1;
  const end = text.length <= start + 220 ? text.length : text.lastIndexOf(' ', start + 220);
  return (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

function mark(text, words) {
  const pattern = new RegExp(`(${words.map(w => w.source).join('|')})`, 'gi');
  return String(text).split(pattern).map((part, i) => i % 2 ? `<mark>${esc(part)}</mark>` : esc(part)).join('');
}

searchBox.addEventListener('input', () => {
  const query = searchBox.value.trim(), searching = parseHash().query;
  if (!query && !searching) return;
  const url = query ? `#/?q=${encodeURIComponent(query)}` : '#/';
  // The first keystroke adds a history entry, so Back returns to the page. Later ones replace it.
  history[searching ? 'replaceState' : 'pushState'](null, '', url);
  show();
  scrollTo(0, 0);
});

/* Enter goes to the first result. On a phone this also closes the keyboard. */
searchBox.addEventListener('keydown', event => {
  if (event.key === 'Enter' && parseHash().query) (main.querySelector('.cards a') ?? main).focus();
});

document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, select')) return;
  event.preventDefault();
  searchBox.focus();
  searchBox.select();
});

/* ---------- Glossary popovers ---------- */

/* Turns the first use of each glossary term in a section into a button that opens its definition. */
function addTerms(section) {
  const byTerm = new Map(glossary.map(g => [g.term, g]));
  const names = [...byTerm.keys()].sort((a, b) => b.length - a.length).map(escRegExp);
  if (!names.length) return;
  const pattern = new RegExp(`(\\(?)(?<![\\w-])(${names.join('|')})(?![\\w-])([).,;:]*)`, 'g');
  const seen = new Set();
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('a, h2, h3, th, caption, time')) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const pieces = [];
    let last = 0;
    for (const match of node.data.matchAll(pattern)) {
      const [all, before, term, after] = match;
      if (seen.has(term)) continue;
      seen.add(term);
      const button = document.createElement('button');
      Object.assign(button, { type: 'button', className: 'term', textContent: term, title: plain(byTerm.get(term).def) });
      button.setAttribute('popovertarget', 'tip');
      button.setAttribute('popovertargetaction', 'show');
      const joined = document.createElement('span');  // keeps brackets and commas on the same line as the term
      joined.className = 'joined';
      joined.append(before, button, after);
      pieces.push(node.data.slice(last, match.index), joined);
      last = match.index + all.length;
    }
    if (pieces.length) node.replaceWith(...pieces, node.data.slice(last));
  }
}

/* Fills and places the popover. The browser opens it, closes it on Esc or an outside click, and returns focus. */
document.addEventListener('click', event => {
  const button = event.target.closest('.term');
  if (!button || !tip.showPopover) return;
  const { term, def } = glossary.find(g => g.term === button.textContent);
  tip.innerHTML = `<strong>${esc(term)}</strong><p>${inline(def)}</p>`;
  const box = button.getBoundingClientRect(), width = Math.min(320, innerWidth - 32);
  const below = box.bottom < innerHeight * 0.6;
  tip.style.width = `${width}px`;
  tip.style.left = `${Math.max(16, Math.min(box.left, innerWidth - width - 16))}px`;
  tip.style.top = below ? `${box.bottom + 6}px` : 'auto';
  tip.style.bottom = below ? 'auto' : `${innerHeight - box.top + 6}px`;
});

/* ---------- Routes ---------- */

/* Views with their own address and tab, by first part of the address. draw(parts, params) returns { title, html, mount? }.
   mount(main) runs after drawing, for event listeners. load(), if present, returns a promise to wait for before drawing. */
const VIEWS = {
  timeline: { draw: ([, id]) => timelineView(id) },
  glossary: { draw: glossaryView },
  guide,
};

/* "#/lcr/requirements?q=x" -> { parts: ['lcr', 'requirements'], params, query: 'x' } */
function parseHash() {
  const [path, params] = location.hash.replace(/^#\/?/, '').split('?');
  const search = new URLSearchParams(params);
  return { parts: path.split('/').filter(Boolean), params: search, query: (search.get('q') || '').trim() };
}

/* Addresses from the site before December 2026 -> today's address, or null if the address is not an old one.
   Old pages were #/regulations/<id>/<n>, where n counted the page's sections from 0. */
const NO_KEY_CONCEPTS = ['endgame', 'gsib', 'scb'];
const HAD_CALCULATION = ['cap-adequacy', 'eslr', 'gsib', 'lcr', 'nsfr', 'scb', 'sccl', 'stress-testing'];

function oldAddress({ parts, params, query }) {
  const [first, id, n] = parts;
  const search = query ? `#/?q=${encodeURIComponent(query)}` : '';
  if (first === 'explorer') return VIEWS.guide ? '#/guide' : '#/endgame';
  if (first === 'guide') return guide.moved(parts, params);
  if (first === 'changing') return '#/timeline';
  if (first === 'start') return '#/';
  if (first === 'glossary' && query) return search;
  if (first !== 'regulations') return null;
  if (!id || id === '__overview') return search || '#/';
  const sections = ['', 'who-it-applies-to', 'requirements',
    ...(HAD_CALCULATION.includes(id) ? ['how-it-is-calculated'] : []), 'key-concepts', 'status'];
  let section = /^\d+$/.test(n) ? sections[Math.min(n, sections.length - 1)] : '';
  if (section === 'key-concepts' && NO_KEY_CONCEPTS.includes(id)) section = 'requirements';
  return `#/${id}${section && `/${section}`}`;
}

let shownPage;  // id of the regulation page on screen, if any

/* Draws the view for the current address. Runs on every navigation, and again when the last file arrives. */
function show() {
  const old = oldAddress(parseHash());
  if (old) history.replaceState(history.state, '', old);
  const { parts, params, query } = parseHash();
  const first = parts[0];
  const isPage = PAGES.includes(first);
  const view = !first ? (query ? searchView(query) : homeView())
    : isPage ? pageView(first)
    : Object.hasOwn(VIEWS, first) ? VIEWS[first].draw(parts, params)
    : notFoundView();

  document.title = view.title ? `${view.title} | MyRegApp` : 'MyRegApp: U.S. bank regulations';
  main.innerHTML = view.html;
  view.mount?.(main);
  main.querySelectorAll('article > section:not(.sources, .backlinks)').forEach(addTerms);
  if (document.activeElement !== searchBox) searchBox.value = query;

  shownPage = isPage ? first : null;
  document.body.classList.toggle('on-page', isPage);
  document.body.classList.toggle('on-home', !first && !query);
  sidebar.innerHTML = isPage ? CATEGORIES.map(category => `<h2>${esc(category)}</h2><ul>${
    PAGES.filter(id => pages[id]?.meta.category === category).map(id =>
      `<li><a href="#/${id}"${id === first ? ' aria-current="page"' : ''}>${esc(titleOf(id))}</a></li>`).join('')}</ul>`).join('') : '';
  document.querySelectorAll('.top nav a').forEach(a => {
    const name = a.getAttribute('href').slice(2);
    a.hidden = name !== '' && !VIEWS[name];
    if (name === (VIEWS[first] ? first : '')) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

/* Back and reload return to the saved scroll position. A new address goes to its section, or to the top. */
function place() {
  const target = $(location.hash.slice(1));
  if (history.state?.y != null) scrollTo(0, history.state.y);
  else if (target) target.scrollIntoView();
  else scrollTo(0, 0);
}

history.scrollRestoration = 'manual';
let scrollTimer;
addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => history.replaceState({ y: scrollY }, ''), 150);
}, { passive: true });

addEventListener('popstate', async () => {
  clearTimeout(scrollTimer);
  if (tip.hidePopover && tip.matches(':popover-open')) tip.hidePopover();
  const { parts, query } = parseHash();
  if (parts[0] === shownPage) return place();
  if (document.activeElement === searchBox && !query) searchBox.blur();
  await needed();
  show();
  place();
  if (document.activeElement !== searchBox) main.focus({ preventScroll: true });
});

main.addEventListener('change', event => {
  if (event.target.id !== 'filter') return;
  history.replaceState(null, '', `#/timeline${event.target.value && `/${event.target.value}`}`);
  show();
  $('filter').focus();
});

$('theme').addEventListener('click', toggleTheme);

/* The skip link must not change the address, which names the view. */
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});

/* ---------- Loading ---------- */

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
}

const report = error => { console.warn(error.message); return null; };
const pageLoads = Object.fromEntries(PAGES.map(id =>
  [id, load(`/pages/${id}.md`).then(parsePage).catch(report).then(page => { pages[id] = page; })]));
const statusLoad = load('/status.json').then(JSON.parse).catch(report).then(value => { status = value; });
const glossaryLoad = load('/glossary.md').then(parseGlossary).catch(report).then(value => { glossary = value || []; });
const everything = Promise.all([...Object.values(pageLoads), statusLoad, glossaryLoad]);

/* A regulation page waits only for its own file and the status file. Other views need everything. */
function needed() {
  const address = oldAddress(parseHash()) || location.hash;
  const first = address.split(/[/?]/)[1];
  return pageLoads[first] ? Promise.all([pageLoads[first], statusLoad]) : Promise.all([everything, VIEWS[first]?.load?.()]);
}

await needed();
show();
place();
await everything;
show();
await guide.load();  // for search and offline use
if (parseHash().query) show();

/* Offline: keep a copy of every file this visit used, including those fetched before the worker took over. */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then(async () => {
  const cache = await caches.open('myregapp');
  const files = performance.getEntriesByType('resource').map(r => r.name).filter(url => url.startsWith(location.origin));
  await Promise.allSettled(['/', '/manifest.json', '/icon192.png', ...new Set(files)].map(async file =>
    await cache.match(file) || cache.add(file)));
}).catch(report);
