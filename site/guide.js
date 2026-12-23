/* The final rule guide: a map of every item, one page per item with all its answers in one table, and the securitization calculator.
   Every number comes from guide.json. The formula is in sec-sa.js. app.js draws what guide.draw returns.
   The first half is plain logic with no DOM, tested by scripts/guide-test.mjs. */
import { secSA, poolKg, poolKa, poolRiskWeight, lookThrough, KINDS } from './sec-sa.js';

/* ---------- Lookup ---------- */

/* An item's table rows, { name, sa, erba, note?, factor? }: a number is a risk weight in percent, or a conversion factor if
   "factor" is set. Text is an answer in words. An item with a choice has rows for each option. */
export const optionOf = ({ choice }, params) => choice?.options.find(o => o.id === params.get(choice.id)) ?? choice?.options[0];
export const allRows = item => item.choice ? item.choice.options.flatMap(o => o.rows) : item.rows ?? [];

/* The lowest and highest number one approach can give, or null if there is none. Conversion factors count only when nothing else does. */
export function range(item, side) {
  const numbered = allRows(item).filter(r => typeof r[side] === 'number'), weights = numbered.filter(r => !r.factor);
  const values = (weights.length ? weights : numbered).map(r => r[side]);
  return values.length ? { low: Math.min(...values), high: Math.max(...values), factors: !weights.length } : null;
}

/* True when every answer is the same under both approaches. "map" marks an item whose answers need more than that. */
export const same = item => !item.map && allRows(item).every(r => r.sa === r.erba);

/* Addresses from before the guide was shortened in December 2026 -> the item or group that covers them now. */
export const MOVED = {
  'lending/project-finance': 'lending/corporate-loans', 'lending/equipment-and-commodity-finance': 'lending/corporate-loans',
  commitments: 'lending', 'commitments/undrawn-commitments': 'lending/commitments-and-guarantees',
  'commitments/unused-card-limits': 'lending/credit-cards', 'commitments/guarantees-letters-of-credit': 'lending/commitments-and-guarantees',
  'commitments/cash-and-gold': 'other-assets/cash-and-other', 'commitments/us-government': 'securities/us-government',
  'commitments/foreign-governments': 'securities/foreign-governments', 'commitments/us-states-and-cities': 'securities/us-government',
  'commitments/foreign-states-and-cities': 'securities/foreign-governments', 'commitments/government-sponsored-enterprises': 'securities/us-government',
  'commitments/deferred-tax-assets': 'other-assets/deferred-tax', 'commitments/other-assets': 'other-assets/cash-and-other',
  securitization: 'securities', ...Object.fromEntries(['calculator', 'resecuritizations', 'npl-deals', 'nth-to-default', 'look-through', 'gross-up',
    'due-diligence', 'missing-data'].map(id => [`securitization/${id}`, 'securities/securitizations'])),
  'banks-equity': 'securities', 'banks-equity/bank-exposures': 'securities/banks', 'banks-equity/bank-capital-and-tlac-debt': 'securities/banks',
  'banks-equity/equity-holdings': 'other-assets/equity-and-funds', 'banks-equity/investment-funds': 'other-assets/equity-and-funds',
  'banks-equity/mortgage-servicing': 'other-assets/mortgage-servicing',
  ...Object.fromEntries(['market-risk-scope', 'market-risk-measure', 'cva-scope', 'cva-approach'].map(id => [`trading/${id}`, 'trading/market-risk-and-cva'])),
  'trading/derivatives-exposure': 'trading/derivatives-and-repo', 'trading/repo-exposure': 'trading/derivatives-and-repo',
  'operational-risk': 'start', 'operational-risk/operational-risk-charge': 'start/operational-risk',
  aoci: 'start', ...Object.fromEntries(['aoci-scope', 'aoci-phase-in', 'aoci-stays-out'].map(id => [`aoci/${id}`, 'start/aoci'])),
};

/* The new address for an old one, or null. A saved calculator link keeps its inputs. */
export function moved([, ...path], params) {
  const old = path.join('/'), to = Object.hasOwn(MOVED, old) ? MOVED[old] : null;
  return to && `#/guide/${to}${old === 'securitization/calculator' && String(params) ? `?${params}` : ''}`;
}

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
let data = null;           // guide.json, or null until it loads

const esc = text => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const percent = n => `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
const share = n => `${(n * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
const outside = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
const pdf = (page, text = page) => outside(`${data?.source.url ?? ''}#page=${page}`, text);
const paragraphs = list => list.filter(Boolean).map(t => `<p>${prose(t)}</p>`).join('');
const bullets = list => `<ul>${list.map(t => `<li>${prose(t)}</li>`).join('')}</ul>`;

/* Escapes text and links the page numbers in "PDF p. 1014, 1022 and 1543". */
export const prose = text => esc(text).replace(/PDF p\. \d+(?:(?:, | and |, and | to )\d+\b(?! CFR))*/g, cited => cited.replace(/\d+/g, n => pdf(n)));

/* [1544, 1545, 1546, 1583] -> links "1544 to 1546" and "1583" */
function pageLinks(pages) {
  const runs = [];
  for (const page of pages) {
    if (runs.length && page === runs.at(-1)[1] + 1) runs.at(-1)[1] = page;
    else runs.push([page, page]);
  }
  return runs.map(([from, to]) => pdf(from, `PDF page${from === to ? ` ${from}` : `s ${from} to ${to}`}`));
}

/* What the item leaves out, then where the rule text is. */
const ruleLinks = (item, sources = item) => `<section class="sources"><h2>What this leaves out</h2>${paragraphs([item.leavesOut].flat())}
  <h3>Read the rule</h3><ul>${SIDES.map(side => {
  const { section, pages, url } = sources[side];
  const links = [...pageLinks(pages), ...(url ? [outside(url, pages.length ? 'eCFR text, for the parts not amended' : 'eCFR text, not amended')] : [])];
  return `<li>${NAMES[side]}: section ${esc(section)}, ${links.join(', ')}</li>`;
}).join('')}</ul><p class="note">The blank in a section number is the agency's part of title 12: 3 (OCC), 217 (Federal Reserve) or 324 (FDIC).
  The eCFR is the online Code of Federal Regulations.</p></section>`;

/* Stands beside every comparison of risk weights. Its wording is "opRisk" at the top of guide.json. */
function opRiskNote({ opRisk: average }) {
  const text = data.opRisk[!average ? 'none' : average.points ? 'points' : 'percent'].replace(/\{(\w+)\}/g, (_, key) => average[key]);
  return `<p class="g-op">${esc(text)} <a href="#/guide/start/operational-risk">Operational risk</a></p>`;
}

/* Every answer of an item. Long answers in words go under their row's name, numbers and short words beside it. */
function answers(item, rows) {
  const wordy = rows.some(r => r.sa !== r.erba && SIDES.some(side => String(r[side]).length > 16));
  const both = r => typeof r.sa === 'string' && r.sa === r.erba;
  const cell = value => typeof value === 'number' ? `<td><strong>${percent(value)}</strong></td>` : `<td>${esc(value)}</td>`;
  const name = r => esc(r.name) + (r.note ? `<span class="note">${prose(r.note)}</span>` : '');
  const body = rows.map(r => {
    const cells = both(r) ? `<td colspan="2">${wordy ? 'Both: ' : ''}${esc(r.sa)}</td>` : cell(r.sa) + cell(r.erba);
    return wordy ? `<tbody><tr><th scope="rowgroup" colspan="2">${name(r)}</th></tr><tr>${cells}</tr></tbody>` : `<tr><th scope="row">${name(r)}</th>${cells}</tr>`;
  }).join('');
  const kinds = [rows.some(r => typeof r.sa === 'number' && !r.factor) && 'risk weights', rows.some(r => r.factor) && 'conversion factors'].filter(Boolean).join(' and ');
  const caption = item.caption ?? (kinds ? `${kinds[0].toUpperCase()}${kinds.slice(1)}, standardized (SA) and expanded (ERBA)${kinds.startsWith('risk') ? '. ERBA leaves out operational risk.' : ''}` : 'The answer under each approach');
  return `<table class="g-answers${wordy ? ' wordy' : ''}"><caption>${esc(caption)}</caption>
    <thead><tr>${wordy ? SIDES.map(side => `<th scope="col">${NAMES[side]}</th>`).join('') : `<th scope="col">${esc(item.by ?? '')}</th><th scope="col">SA</th><th scope="col">ERBA</th>`}</tr></thead>
    ${wordy ? body : `<tbody>${body}</tbody>`}</table>`;
}

/* A second table that some items carry, such as the AOCI phase-in. */
const extraTable = ({ title, columns, rows, note }) => `<section class="sources"><h2>${esc(title)}</h2><table class="g-extra" aria-label="${esc(title)}">
  <thead><tr>${columns.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${esc(first)}</th>${rest.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p class="note">${prose(note)}</p></section>`;

const card = (side, big, small) =>
  `<div class="g-card"><span>${NAMES[side]}</span>${big}${small ? `<span>${small}</span>` : ''}</div>`;

/* One line under both cards. It stays on screen with them. */
const caption = text => `<p class="g-cap">${text}. ERBA figure excludes operational risk.</p>`;

const choiceButtons = ({ id, label, options }, picked) => `<form class="g-choices"><fieldset><legend>${esc(label)}</legend>${options.map(o =>
  `<label><input type="radio" name="${esc(id)}" value="${esc(o.id)}"${o === picked ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}</fieldset></form>`;

/* The calculator's layout. On phones: results, note, inputs. On desktops: inputs left, results right. */
const picker = (cards, notes, choices) => `<div class="g-picker">
  <div class="g-cards pinned" aria-live="polite">${cards}</div>
  <div class="g-notes">${notes}</div><form class="g-choices">${choices}</form></div>`;

const back = group => `<a class="up" href="#/guide/${group.id}">‹ Final rule guide</a>`;

function nextLink(group, item) {
  const next = group.items[group.items.indexOf(item) + 1];
  return next ? `<p class="g-next">Next in ${esc(group.title)}: <a href="#/guide/${group.id}/${next.id}">${esc(next.title)}</a></p>` : '';
}

function itemView(group, item, params) {
  const option = optionOf(item, params), rows = item.rows ?? option.rows;
  return {
    title: item.title,
    html: `<article class="guide">${back(group)}<h1>${esc(item.title)}</h1><p class="lead">${prose(item.about)}</p>
      ${option ? choiceButtons(item.choice, option) : ''}<div id="g-answers">${answers(item, rows)}</div><p class="vh" id="g-said" role="status"></p>
      ${range(item, 'sa') ? opRiskNote(item) : ''}
      ${item.today ? `<p class="g-today"><strong>Today, standardized:</strong> ${prose(item.today)}. <a href="#/cap-adequacy/how-it-is-calculated">Capital adequacy</a></p>` : ''}
      ${item.table ? extraTable(item.table) : ''}
      <section><h2>Conditions</h2>${bullets(item.details)}</section>
      ${ruleLinks(item)}${nextLink(group, item)}</article>`,
    mount: main => option && onChange(main, `${group.id}/${item.id}`, 'change', picked => {
      const now = optionOf(item, new Map(Object.entries(picked)));
      main.querySelector('#g-answers').innerHTML = answers(item, now.rows);
      main.querySelector('#g-said').textContent = `Table changed: ${now.label}`;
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
      ${values.w >= 0.9 ? '<p>At 90% or more delinquent, the deal may count as a non-performing loan securitization, with a floor of 100% instead of 20%.</p>' : ''}`,
  };
}

function calculatorView(group, item, params) {
  const c = item.calculator, middle = c.defaults.slices[1];
  const first = { pool: c.pools[0].id, a: middle.a * 100, d: middle.d * 100, w: c.defaults.w * 100 };
  const typed = Object.fromEntries(Object.keys(first).map(id => [id, params.get(id) ?? first[id]]));
  if (!c.pools.some(p => p.id === typed.pool)) typed.pool = first.pool;
  const { cards, why, picture, errors } = calculate(c, typed);
  const field = (id, label) => `<p><label for="g-${id}">${label}</label><span class="g-field"><input id="g-${id}" name="${id}" inputmode="decimal"
    autocomplete="off" value="${esc(typed[id])}" aria-describedby="g-${id}-error"> %</span><span class="g-error" id="g-${id}-error">${errors[id] ?? ''}</span></p>`;
  return {
    title: item.title,
    html: `<article class="guide">${back(group)}<h1>${esc(item.title)}</h1><p class="lead">${prose(item.about)}</p>
      ${picker(cards, `<div id="g-why">${why}</div>${opRiskNote(item)}`, `<p><label>Loans in the pool<br><select name="pool">${c.pools.map(p =>
    `<option value="${esc(p.id)}"${p.id === typed.pool ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></p>
        ${field('a', 'Your slice starts to lose money when pool losses pass (A)')}
        ${field('d', 'Your slice is wiped out when pool losses reach (D)')}
        ${field('w', 'Share of the pool that is delinquent (W)')}
        <p class="note">${prose(c.defaults.note)}</p>`)}
      <section class="sources" id="g-picture">${picture}</section>
      <section><h2>How the formula works</h2>${bullets([...c.inputs.map(i => i.label), ...c.steps.map(s => `${s.when}: ${s.result}.`),
    `Here p is ${c.kinds.standard.p} and the floor is ${c.kinds.standard.floor}%.`, c.constants.missingData.label.replace(/^Risk weight/, 'The risk weight is 1,250%'), c.seniorLookThrough.text])}
        <h3>How this site reads D</h3>${paragraphs([c.detachment])}</section>
      <section><h2>The same under both approaches</h2>${bullets(c.same)}</section>
      <section><h2>Different</h2>${bullets(c.different.map(d => d.text))}</section>
      ${ruleLinks({ leavesOut: [c.special, c.leavesOut] }, c.sources)}${nextLink(group, item)}</article>`,
    mount: main => onChange(main, `${group.id}/${item.id}`, 'input', picked => {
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

function rangeText(item, side) {
  const found = range(item, side);
  if (!found) return '';
  return found.low === found.high ? percent(found.low) : `${found.low} to ${percent(found.high)}`;
}

/* What the map shows beside an item's name. Items answered only in words show nothing. */
function mapCells(item) {
  const sa = item.map?.sa ?? rangeText(item, 'sa'), erba = item.map?.erba ?? rangeText(item, 'erba');
  if (!sa) return '';
  return same(item) ? `<span class="both">${sa}, same for both</span>` : `<span><span class="vh">SA </span>${esc(sa)}</span><span><span class="vh">ERBA </span>${esc(erba)}</span>`;
}

function mapView() {
  const row = (group, item) => `<li><a href="#/guide/${group.id}/${item.id}"><span>${esc(item.title)}${
    range(item, 'sa')?.factors ? '<small>Conversion factors</small>' : ''}</span>${mapCells(item)}</a></li>`;
  return {
    title: 'Final rule guide',
    html: `<div class="guide"><h1>Final rule guide</h1>
      <p class="lead">Risk weights under the two approaches in the ${outside(data.source.url, 'final capital rule')}, effective January 1, 2028.
        <a href="#/cap-adequacy/how-it-is-calculated">Today's risk weights</a> are in Capital adequacy.</p>
      <ul><li><strong>Standardized (SA):</strong> banks outside Categories I and II, unless they choose ERBA or use the community bank leverage ratio. No separate operational risk charge, but some weights were set higher to allow for it.</li>
        <li><strong>Expanded (ERBA):</strong> Category I and II banks, and any bank that chooses it. <strong>Its numbers here leave out operational risk</strong>, which needs separate capital.</li></ul>
      <div class="g-head" aria-hidden="true"><span>ERBA leaves out operational risk</span><span>SA</span><span>ERBA</span></div>
      ${data.groups.map(group => `<section id="/guide/${esc(group.id)}"><h2>${esc(group.title)}</h2>
        <ul class="g-map">${group.items.map(item => row(group, item)).join('')}</ul></section>`).join('')}</div>`,
  };
}

function draw([, groupId, itemId], params) {
  if (!data) return { title: 'Final rule guide', html: '<h1>The guide could not be loaded</h1><p>Check your connection and reload.</p>' };
  const group = data.groups.find(g => g.id === groupId), item = group?.items.find(i => i.id === itemId);
  return !item ? mapView() : item.calculator ? calculatorView(group, item, params) : itemView(group, item, params);
}

/* Items as { url, title, tag, text, also } for the site search. */
const entries = () => !data ? [] : [{ url: '#/guide', title: 'Final rule guide', also: 'risk weights 2028 ERBA SA',
  text: 'Risk weights under the standardized and expanded approaches from January 1, 2028, exposure by exposure.' },
...data.groups.flatMap(g => g.items.map(i => ({ url: `#/guide/${g.id}/${i.id}`, title: i.title, also: i.also, text: i.about })))]
  .map(e => ({ ...e, tag: 'Final rule guide' }));

let loading;
const load = () => loading ??= fetch('/guide.json').then(r => r.ok ? r.json() : Promise.reject(new Error(r.status)))
  .then(json => { data = json; }).catch(error => { loading = null; console.warn(`/guide.json: ${error.message}`); });

export const guide = { draw, load, entries, moved };
