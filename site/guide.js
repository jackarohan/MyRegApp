/* The final rule guide: a map of every exposure, one view per item, and the securitization calculator.
   Every number comes from guide.json. The formula is in sec-sa.js. app.js draws what guide.draw returns.
   The first half is plain logic with no DOM, tested by scripts/guide-test.mjs. */
import { secSA, poolKg, poolKa, poolRiskWeight, lookThrough, KINDS } from './sec-sa.js';

/* ---------- Lookup ---------- */

/* The first rule whose conditions all hold. A rule without "when" is the default. */
export const findRule = (rules, picks) =>
  rules.find(r => Object.entries(r.when ?? {}).every(([id, options]) => options.includes(picks[id])));

/* The chosen option of each choice: from the address if valid, otherwise the first option. */
export const picksFrom = (item, params) => Object.fromEntries(item.choices.map(({ id, options }) =>
  [id, options.some(o => o[0] === params.get(id)) ? params.get(id) : options[0][0]]));

export const allPicks = item => item.choices.reduce((all, { id, options }) =>
  all.flatMap(picks => options.map(o => ({ ...picks, [id]: o[0] }))), [{}]);

/* Every result one approach can give: the lowest and highest number, and whether some answers are words. */
export function range(item, approach) {
  const rules = allPicks(item).map(picks => findRule(item[approach].rules, picks));
  const numbers = rules.filter(r => r.rw !== undefined).map(r => r.rw);
  return { low: Math.min(...numbers), high: Math.max(...numbers), numbers: numbers.length > 0, words: rules.some(r => r.text) };
}

/* The largest difference in risk weight at the same choices. Conversion factors are not risk weights, so they give 0. */
export const gap = item => item.unit ? 0 : Math.max(0, ...allPicks(item).map(picks =>
  Math.abs(findRule(item.sa.rules, picks).rw - findRule(item.erba.rules, picks).rw) || 0));
export const LARGE_GAP = 40;

/* Reads the calculator's inputs, which are percents as typed. Returns { values } as shares, or { errors } by input id. */
export function readInputs(typed) {
  const errors = {}, values = {};
  for (const id of ['a', 'd', 'w']) {
    const text = String(typed[id]).replace('%', '').trim();
    values[id] = Number(text) / 100;
    if (!text || !(values[id] >= 0 && values[id] <= 1)) errors[id] = 'Enter a number from 0 to 100.';
  }
  if (!errors.a && !errors.d && values.a >= values.d) errors.d = 'The top of your slice must be above the bottom.';
  return Object.keys(errors).length ? { errors } : { values };
}

/* One approach's result for the three slices. why: "cap", "floor", "straddles" or "" for the plain formula. */
export function sliceUp({ rw, pastDue }, { a, d, w }) {
  const average = poolRiskWeight(rw, pastDue.rw, w), kg = poolKg(average), ka = poolKa(kg, w);
  const slice = (from, to) => {
    const weight = secSA({ kg, w, a: from, d: to });
    const why = weight === null ? '' : to <= ka ? 'cap' : weight === KINDS.standard.floor ? 'floor' : from < ka ? 'straddles' : '';
    return { a: from, d: to, rw: weight, why };
  };
  return { average, ka, senior: slice(d, 1), yours: slice(a, d), first: slice(0, a) };
}

/* ---------- Drawing ---------- */

const NAMES = { sa: 'Standardized (SA)', erba: 'Expanded (ERBA)' };
const SIDES = Object.keys(NAMES);
const NOT_RISK_WEIGHTS = ['trading', 'operational-risk', 'aoci'];  // groups whose answers are not risk weights
let data = null;           // guide.json, or null until it loads

const esc = text => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const percent = n => `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
const share = n => `${(n * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
const outside = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
const pdf = (page, text = page) => outside(`${data.source.url}#page=${page}`, text);
const paragraphs = list => list.filter(Boolean).map(t => `<p>${prose(t)}</p>`).join('');
const bullets = list => `<ul>${list.map(t => `<li>${prose(t)}</li>`).join('')}</ul>`;

/* Escapes text and links the page numbers in "PDF p. 1014, 1022 and 1543". */
const prose = text => esc(text).replace(/PDF p\. \d+(?:(?:, | and |, and | to )\d+)*/g, cited => cited.replace(/\d+/g, n => pdf(n)));

/* [1544, 1545, 1546, 1583] -> links "1544 to 1546" and "1583" */
function pageLinks(pages) {
  const runs = [];
  for (const page of pages) {
    if (runs.length && page === runs.at(-1)[1] + 1) runs.at(-1)[1] = page;
    else runs.push([page, page]);
  }
  return runs.map(([from, to]) => pdf(from, `PDF page${from === to ? ` ${from}` : `s ${from} to ${to}`}`));
}

const ruleLinks = sources => `<section class="sources"><h2>Read the rule</h2><ul>${SIDES.map(side => {
  const { section, pages, url } = sources[side];
  const links = [...pageLinks(pages), ...(url ? [outside(url, pages.length ? 'eCFR text, for the parts not amended' : 'eCFR text, not amended')] : [])];
  return `<li>${NAMES[side]}: section ${esc(section)}, ${links.join(', ')}</li>`;
}).join('')}</ul><p class="note">The blank in a section number is the agency's part of title 12: 3 (OCC), 217 (Federal Reserve) or 324 (FDIC).
  The eCFR is the online Code of Federal Regulations.</p></section>`;

/* Stands beside every risk weight. All its wording is in the operational risk group's note. */
function opRiskNote(group, item) {
  const { id, note } = data.groups.find(g => g.id === 'operational-risk') ?? {};
  if (!note || NOT_RISK_WEIGHTS.includes(group.id)) return '';
  const average = item?.opRisk;
  const text = !average ? note.withoutAverage : average.points ? note.withAverage : note.withPercent;
  return `<p class="g-op">${esc(text.replace(/\{(\w+)\}/g, (_, key) => average[key]))}
    ${average ? `${pdf(average.page, `PDF page ${average.page}`)} · ` : ''}<a href="#/guide/${id}">Operational risk</a></p>`;
}

/* Cells are HTML. */
const table = (title, head, rows) => `<div class="table" tabindex="0" role="region" aria-label="${esc(title || 'Table')}"><table>${title ? `<caption>${esc(title)}</caption>` : ''}
  <thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

/* A group's own table (AOCI) and worked example (operational risk), shown on each of its item views. */
function extras({ table: t, calculator: c, publishedAverages: averages }) {
  const cited = ({ section, pages }) => `Section ${esc(section)}, ${pageLinks(pages).join(', ')}.`;
  return `${t ? `<section class="sources"><h2>${esc(t.title)}</h2>${table('', t.columns, t.rows.map(row =>
    Object.values(row).map(v => typeof v === 'number' ? percent(v) : esc(v))))}<p class="note">${prose(t.note)} ${cited(t)}</p></section>` : ''}
    ${c?.example ? `<section class="sources"><h2>How the charge is calculated</h2><p>${prose(c.about)}</p>
      <ul>${c.formula.map(f => `<li><strong>${esc(f.label)}:</strong> ${prose(f.text)}. ${cited(f)}</li>`).join('')}</ul>
      <h3>Worked example</h3><p>${prose(c.example.label)}</p>
      ${table(`The bank's figures, in ${c.unit}`, ['Figure', 'Amount'], c.example.inputs.map(i => [esc(i.label), i.value]))}
      ${table(`The calculation, in ${c.unit}`, ['Step', 'Work', 'Result'], c.example.steps.map(s => [esc(s.label), esc(s.work), s.value]))}
      <p><strong>${prose(c.example.result)}</strong></p></section>` : ''}
    ${averages ? `<section class="sources"><h2>Averages from the agencies' figures</h2>${table('', ['Applies to', 'Average'], averages.map(p => [esc(p.appliesTo),
    `<strong>${p.points ? `${p.points} points of risk weight` : `${p.percent}% of credit risk-weighted assets`}</strong><br>${prose(p.measures)} ${pdf(p.page, `PDF page ${p.page}`)}`]))}</section>` : ''}`;
}

const card = (side, big, small) =>
  `<div class="g-card"><span>${NAMES[side]}</span>${big}${small ? `<span>${small}</span>` : ''}</div>`;

/* One line under both cards. It stays on screen with them. */
const caption = text => `<p class="g-cap">${text}. ERBA figure excludes operational risk.</p>`;

function results(group, item, picks) {
  const rules = SIDES.map(side => findRule(item[side].rules, picks));
  const cards = rules.map((r, i) => card(SIDES[i], r.text ? `<p>${esc(r.text)}</p>` : `<strong>${percent(r.rw)}</strong>`));
  const under = NOT_RISK_WEIGHTS.includes(group.id) ? '' : caption(item.unit ? 'Conversion factors' : 'Risk weights');
  const notes = rules.map((r, i) => r.note ? `<p class="note">${NAMES[SIDES[i]]}: ${prose(r.note)}</p>` : '');
  return { cards: cards.join('') + under, notes: notes.join(''), pinned: rules.every(r => !r.text) };
}

const choice = ({ id, label, options }, picked) => options.length > 6
  ? `<p><label>${esc(label)}<br><select name="${esc(id)}">${options.map(([value, text]) =>
    `<option value="${esc(value)}"${value === picked ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label></p>`
  : `<fieldset><legend>${esc(label)}</legend>${options.map(([value, text]) =>
    `<label><input type="radio" name="${esc(id)}" value="${esc(value)}"${value === picked ? ' checked' : ''}><span>${esc(text)}</span></label>`).join('')}</fieldset>`;

/* Item views and the calculator share this layout. On phones: results, note, choices. On desktops: choices left, results right. */
const picker = (cards, pinned, notes, choices) => `<div class="g-picker">
  <div class="g-cards${pinned ? ' pinned' : ''}" aria-live="polite">${cards}</div>
  <div class="g-notes">${notes}</div><form class="g-choices">${choices}</form></div>`;

const back = '<a class="up" href="#/guide">‹ Final rule guide</a>';

function itemView(group, item, params) {
  const picks = picksFrom(item, params), { cards, notes, pinned } = results(group, item, picks);
  return {
    title: item.title,
    html: `<article class="guide">${back}<h1>${esc(item.title)}</h1><p class="lead">${prose(item.about)}</p>
      ${picker(cards, pinned, `<div id="g-why">${notes}</div>${opRiskNote(group, item)}`, item.choices.map(c => choice(c, picks[c.id])).join(''))}
      ${extras(group)}
      ${item.details?.length ? `<section><h2>Conditions and exceptions</h2>${bullets(item.details)}</section>` : ''}
      <section><h2>What this leaves out</h2>${paragraphs([item.leavesOut])}</section>
      ${ruleLinks(item)}</article>`,
    mount: main => onChange(main, `${group.id}/${item.id}`, 'change', picked => {
      const next = results(group, item, picked);
      main.querySelector('.g-cards').classList.toggle('pinned', next.pinned);
      main.querySelector('.g-cards').innerHTML = next.cards;
      main.querySelector('#g-why').innerHTML = next.notes;
    }),
  };
}

/* Redraws the results when a choice changes, keeps the choices in the address, and keeps the used control where it was. */
function onChange(main, path, type, update) {
  const form = main.querySelector('.g-choices');
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener(type, event => {
    const picked = Object.fromEntries(new FormData(form)), before = event.target.getBoundingClientRect().top;
    update(picked);
    history.replaceState(history.state, '', `#/guide/${path}?${new URLSearchParams(picked)}`);
    scrollBy(0, event.target.getBoundingClientRect().top - before);
  });
}

/* ---------- Securitization calculator ---------- */

const SLICES = { senior: 'Senior slice', yours: 'Your slice', first: 'First-loss slice' };

export function sliceMessages(result) {
  const reasons = {
    cap: r => `the whole slice sits at or below the pool's capital charge, KA (${share(r.ka)}), so it gets the 1,250% maximum`,
    floor: () => 'the 20% floor sets the answer, because the formula gives less',
    straddles: r => `the part below the pool's capital charge, KA (${share(r.ka)}), gets 1,250% and the formula sets the rest`,
  };
  const messages = Object.entries(SLICES).flatMap(([id, name]) => SIDES.filter(side => result[side][id].why)
    .map(side => `${name}, ${side.toUpperCase()}: ${reasons[result[side][id].why](result[side])}.`));
  /* The look-through option is only for the slice with the first claim. That is yours when it reaches 100%. */
  for (const side of SIDES) {
    const cap = lookThrough(result[side].average), top = result[side].yours.d === 1 ? 'yours' : 'senior';
    if (result[side][top].rw > cap) messages.push(`${SLICES[top]}, ${side.toUpperCase()}: if it has the first claim on the pool's cash flows, a bank that knows the makeup of every loan in the pool may use ${percent(cap)} instead, the pool's average risk weight.`);
  }
  return messages;
}

function stack(side, result) {
  const places = { senior: r => `above ${share(r.a)}`, yours: r => `${share(r.a)} to ${share(r.d)}`, first: r => `below ${share(r.d)}` };
  const shown = Object.keys(SLICES).filter(id => result[id].rw !== null);
  return `<figure class="g-stack"><figcaption>${NAMES[side]}</figcaption>
    <div class="g-bar" aria-hidden="true">${shown.map(id => `<i class="${id}" style="flex-grow:${result[id].d - result[id].a}"></i>`).join('')}</div>
    <ul>${shown.map(id => `<li class="${id}">${SLICES[id]}, ${places[id](result[id])}<strong>${percent(result[id].rw)}</strong></li>`).join('')}</ul></figure>`;
}

/* { cards, why, picture, errors } for the typed inputs. */
function calculate({ pools }, typed) {
  const { values, errors } = readInputs(typed), pool = pools.find(p => p.id === typed.pool);
  if (errors) return { errors, why: '', picture: '', cards: SIDES.map(side => card(side, '<strong>–</strong>', 'check the inputs')).join('') };
  const result = Object.fromEntries(SIDES.map(side => [side, sliceUp(pool[side], values)]));
  const messages = sliceMessages(result);
  return {
    errors: {},
    cards: SIDES.map(side => card(side, `<strong>${percent(result[side].yours.rw)}</strong>`)).join('') + caption('Your slice'),
    why: messages.filter(m => m.startsWith(SLICES.yours)).map(m => `<p class="note">${esc(m)}</p>`).join(''),
    picture: `<h2>The whole pool: ${esc(pool.label)}</h2><div class="g-stacks">${SIDES.map(side => stack(side, result[side])).join('')}</div>
      ${bullets([...SIDES.map(side => `${NAMES[side]}: loans that are paying ${pool[side].rw}%, past due loans ${pool[side].pastDue.rw}%, pool average ${percent(result[side].average)}. KA, the pool's capital charge including delinquencies, is ${share(result[side].ka)}.`),
    ...messages])}
      ${pool.note ? `<p class="note">About this pool: ${prose(pool.note)}</p>` : ''}
      ${values.w >= 0.9 ? '<p>At 90% or more delinquent, the deal may count as a non-performing loan securitization, with a floor of 100% instead of 20%. <a href="#/guide/securitization/npl-deals">Non-performing loan deals</a></p>' : ''}`,
  };
}

function calculatorView(group, params) {
  const c = group.calculator, middle = c.defaults.slices[1];
  const first = { pool: c.pools[0].id, a: middle.a * 100, d: middle.d * 100, w: c.defaults.w * 100 };
  const typed = Object.fromEntries(Object.keys(first).map(id => [id, params.get(id) ?? first[id]]));
  if (!c.pools.some(p => p.id === typed.pool)) typed.pool = first.pool;
  const { cards, why, picture, errors } = calculate(c, typed);
  const field = (id, label) => `<p><label for="g-${id}">${label}</label><span class="g-field"><input id="g-${id}" name="${id}" inputmode="decimal"
    autocomplete="off" value="${esc(typed[id])}" aria-describedby="g-${id}-error"> %</span><span class="g-error" id="g-${id}-error">${errors[id] ?? ''}</span></p>`;
  return {
    title: 'Securitization calculator',
    html: `<article class="guide">${back}<h1>Securitization calculator</h1><p class="lead">${prose(c.about)}</p>
      ${picker(cards, true, `<div id="g-why">${why}</div>${opRiskNote(group)}`, `<p><label>Loans in the pool<br><select name="pool">${c.pools.map(p =>
    `<option value="${esc(p.id)}"${p.id === typed.pool ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></p>
        ${field('a', 'Your slice starts to lose money when pool losses pass (A)')}
        ${field('d', 'Your slice is wiped out when pool losses reach (D)')}
        ${field('w', 'Share of the pool that is delinquent (W)')}
        <p class="note">${prose(c.defaults.note)}</p>`)}
      <section class="sources" id="g-picture">${picture}</section>
      <section><h2>Special cases this does not calculate</h2><ul>${group.items.map(i =>
    `<li><a href="#/guide/${group.id}/${i.id}">${esc(i.title)}</a>. ${prose(i.about)}</li>`).join('')}</ul></section>
      <section><h2>What this leaves out</h2>${paragraphs([c.leavesOut])}</section>
      <section><h2>How the formula works</h2>${bullets([...c.inputs.map(i => i.label), ...c.steps.map(s => `${s.when}: ${s.result}.`),
    `Here p is ${c.kinds.standard.p} and the floor is ${c.kinds.standard.floor}%.`, c.constants.missingData.label.replace(/^Risk weight/, 'The risk weight is 1,250%'), c.seniorLookThrough.text])}
        <h3>How this site reads D</h3>${paragraphs([c.detachment])}</section>
      <section><h2>The same under both approaches</h2>${bullets(c.same)}</section>
      <section><h2>Different</h2>${bullets(c.different.map(d => d.text))}</section>
      ${ruleLinks(c.sources)}</article>`,
    mount: main => onChange(main, `${group.id}/calculator`, 'input', picked => {
      const next = calculate(c, picked);
      main.querySelector('.g-cards').innerHTML = next.cards;
      main.querySelector('#g-why').innerHTML = next.why;
      main.querySelector('#g-picture').innerHTML = next.picture;
      for (const id of ['a', 'd', 'w']) {
        main.querySelector(`#g-${id}-error`).textContent = next.errors[id] ?? '';
        main.querySelector(`#g-${id}`).setAttribute('aria-invalid', id in next.errors);
      }
    }),
  };
}

/* ---------- Map and routes ---------- */

const hasPools = group => Boolean(group.calculator?.pools);

function rangeText(item, side) {
  const { low, high, numbers, words } = range(item, side);
  if (!numbers) return 'In words';
  return `${low === high ? percent(low) : `${low}% to ${percent(high)}`}${words ? ', or in words' : ''}`;
}

function mapView() {
  const row = (url, title, sa, erba, tag) => `<li><a href="${url}"><span>${esc(title)}${tag ? `<small>${tag}</small>` : ''}</span>
    <span><span class="vh">SA </span>${sa}</span><span><span class="vh">ERBA </span>${erba}</span></a></li>`;
  const sections = data.groups.map(group => `<section id="/guide/${esc(group.id)}"><h2>${esc(group.title)}</h2>
    <ul class="g-map">
    ${hasPools(group) ? row(`#/guide/${group.id}/calculator`, 'Securitization calculator', '20% to 1,250%', '20% to 1,250%') : ''}
    ${group.items.map(item => row(`#/guide/${group.id}/${item.id}`, item.title, rangeText(item, 'sa'), rangeText(item, 'erba'),
    gap(item) >= LARGE_GAP ? `Up to ${percent(gap(item)).slice(0, -1)} points apart` : item.unit ? `A ${esc(item.unit)}` : '')).join('')}</ul></section>`);
  return {
    title: 'Final rule guide',
    html: `<div class="guide"><h1>Final rule guide</h1>
      <p class="lead">Risk weights under the two approaches in the ${outside(data.source.url, 'final capital rule')}, effective January 1, 2028.
        <a href="#/cap-adequacy">Capital adequacy</a> has the rule in force.</p>
      <ul><li><strong>Standardized (SA):</strong> most banks. No separate operational risk charge, but some weights were set higher to allow for it.</li>
        <li><strong>Expanded (ERBA):</strong> Category I and II banks, and any bank that elects it. <strong>Its numbers here leave out operational risk</strong>, which needs separate capital.</li></ul>
      <p class="note">Points apart are for the same choices. “In words” means the answer is not one number.</p>
      <div class="g-head" aria-hidden="true"><span></span><span>SA</span><span>ERBA</span></div>${sections.join('')}</div>`,
  };
}

function draw([, groupId, itemId], params) {
  if (!data) return { title: 'Final rule guide', html: '<h1>The guide could not be loaded</h1><p>Check your connection and reload.</p>' };
  const group = data.groups.find(g => g.id === groupId), item = group?.items.find(i => i.id === itemId);
  if (item) return itemView(group, item, params);
  return group && itemId === 'calculator' && hasPools(group) ? calculatorView(group, params) : mapView();
}

/* Items as { url, title, tag, text, also } for the site search. */
const entries = () => !data ? [] : [{ url: '#/guide', title: 'Final rule guide', also: 'risk weights 2028 ERBA SA', tag: 'Final rule guide',
  text: 'Risk weights under the standardized and expanded approaches from January 1, 2028, exposure by exposure.' },
...data.groups.flatMap(g => [
  ...(hasPools(g) ? [{ url: `#/guide/${g.id}/calculator`, title: 'Securitization calculator', also: 'tranche', text: g.calculator.about }] : []),
  ...g.items.map(i => ({ url: `#/guide/${g.id}/${i.id}`, title: i.title, also: i.also, text: i.about }))].map(e => ({ ...e, tag: 'Final rule guide' })))];

let loading;
const load = () => loading ??= fetch('/guide.json').then(r => r.ok ? r.json() : Promise.reject(new Error(r.status)))
  .then(json => { data = json; }).catch(error => { loading = null; console.warn(`/guide.json: ${error.message}`); });

export const guide = { draw, load, entries };
