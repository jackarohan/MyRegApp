/* Tests the final rule guide. Usage: node scripts/guide-test.mjs
   Exits 1 if any test fails. Page numbers are PDF pages of the December 10, 2026 final rule. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { secSA, poolKg, poolKa, poolRiskWeight, lookThrough, KINDS, MAX_RW } from '../site/sec-sa.js';
import { optionOf, allRows, range, same, moved, MOVED, prose, readInputs, sliceUp, sliceMessages } from '../site/guide.js';

const near = (got, want, tolerance, label) =>
  assert.ok(Math.abs(got - want) <= tolerance, `${label ?? ''} got ${got}, expected ${want}`);

/* Independent calculation. Each thin layer x of the pool is charged 1,250% up to KA and 1,250% * e^(-(x - KA) / (p KA))
   above it. A slice's risk weight is the average over its layers, found here with Simpson's rule above KA. */
function byIntegration({ kg, w, a, d, p, floor }) {
  const ka = kg - w * kg + w / 2;
  const curve = x => Math.exp(-(x - ka) / (p * ka));
  const from = Math.max(a, ka);
  let area = Math.max(0, Math.min(d, ka) - a);
  if (d > from) {
    const n = 20000, h = (d - from) / n;
    let sum = curve(from) + curve(d);
    for (let i = 1; i < n; i++) sum += curve(from + i * h) * (i % 2 ? 4 : 2);
    area += sum * h / 3;
  }
  return Math.max(floor, 1250 * area / (d - a));
}

/* The rule and preamble have no worked example of the SEC-SA formula. These are the related numbers they state. */
test('numbers stated in the rule', () => {
  near(poolKg(100), 0.08, 1e-12, 'KG of a 100% pool (p. 1096, 1585)');
  assert.deepEqual(KINDS.standard, { p: 0.5, floor: 20 }, 'p. 1094, 1583');
  assert.deepEqual(KINDS.resecuritization, { p: 1.5, floor: 100 }, 'p. 1094, 1583');
  assert.deepEqual(KINDS.npl, { p: 0.5, floor: 100 }, 'p. 1094, 1583');
  assert.equal(lookThrough(150), 150, 'Senior slice of a pool of past due loans at 150% (p. 220)');
  assert.equal(lookThrough(0), 20, 'p. 1092, 1581');
  assert.equal(secSA({ kg: 0.08, a: 0, d: 1, known: false }), 1250, 'Missing data (p. 203, 1086, 1575)');
});

test('SEC-SA matches numerical integration', () => {
  let count = 0;
  for (const kg of [0.016, 0.024, 0.052, 0.08, 0.3]) for (const w of [0, 0.01, 0.1, 0.9])
    for (const { p, floor } of [...Object.values(KINDS), { p: 0.5, floor: 0 }])
      for (const [a, d] of [[0, 0.02], [0, 0.1], [0, 1], [0.02, 0.06], [0.05, 0.2], [0.1, 0.101], [0.2, 1], [0.6, 1]]) {
        const slice = { kg, w, a, d, p, floor };
        near(secSA(slice), byIntegration(slice), 1e-5, JSON.stringify(slice));
        count++;
      }
  assert.equal(count, 640);
});

test('SEC-SA matches numbers worked by hand', () => {
  // KA 0.08, slice 8% to 12%: alpha = -25, u = 0.04, l = 0, K = (1 - 1/e) / 1.
  near(secSA({ kg: 0.08, a: 0.08, d: 0.12 }), 1250 * (1 - 1 / Math.E), 1e-9);
  // Slice 4% to 12% straddles KA: half at 1,250%, half as above.
  near(secSA({ kg: 0.08, a: 0.04, d: 0.12 }), 625 + 625 * (1 - 1 / Math.E), 1e-9);
  // KA = 0.9 * 0.08 + 0.1 * 0.5.
  near(poolKa(0.08, 0.1), 0.122, 1e-12);
  near(poolRiskWeight(95, 150, 0.1), 100.5, 1e-12);
});

test('SEC-SA at the edges', () => {
  const base = { kg: 0.08, w: 0, p: 0.5, floor: 0 };
  assert.equal(secSA({ ...base, a: 0, d: 0.08 }), MAX_RW, 'D equals KA');
  assert.equal(secSA({ ...base, a: 0, d: 0.05 }), MAX_RW, 'D below KA');
  near(secSA({ ...base, a: 0.08, d: 0.3 }), secSA({ ...base, a: 0.08 - 1e-12, d: 0.3 }), 1e-6, 'no jump at A = KA');
  near(secSA({ ...base, a: 0, d: 0.08 + 1e-12 }), MAX_RW, 1e-6, 'no jump at D = KA');
  near(secSA({ ...base, a: 0.08, d: 0.08 + 1e-13 }), MAX_RW, 1e-6, 'very thin slice');
  assert.equal(secSA({ kg: 0.08, a: 0.9, d: 1 }), 20, 'floor');
  assert.equal(secSA({ kg: 0.08, a: 0.9, d: 1, ...KINDS.resecuritization }), 100, 'resecuritization floor');
  assert.equal(secSA({ kg: 0, w: 0, a: 0, d: 1 }), 20, 'pool with a zero risk weight');
  near(secSA({ kg: 0.08, w: 1, a: 0, d: 0.5 }), MAX_RW, 1e-9, 'whole pool delinquent');
  assert.equal(secSA({ kg: 0.08, a: 0.1, d: 0.1 }), null, 'slice with no width');
  for (const bad of [{ a: 0.2, d: 0.1 }, { a: -0.1, d: 0.1 }, { a: 0, d: 1.1 }, { a: 0, d: 0.1, w: 2 }, { a: 0, d: NaN }, { a: 0, d: 1, p: 0 }]) {
    assert.throws(() => secSA({ kg: 0.08, ...bad }), RangeError, JSON.stringify(bad));
  }
});

test('slices add up to the whole pool, and lower slices never weigh less', () => {
  const cuts = [0, 0.03, 0.08, 0.15, 0.4, 1], base = { kg: 0.07, w: 0.04, floor: 0 };
  let total = 0, last = Infinity;
  for (let i = 1; i < cuts.length; i++) {
    const rw = secSA({ ...base, a: cuts[i - 1], d: cuts[i] });
    assert.ok(rw <= last);
    total += rw * (cuts[i] - cuts[i - 1]);
    last = rw;
  }
  near(total, secSA({ ...base, a: 0, d: 1 }), 1e-9);
});

/* ---------- Lookup logic in guide.js ---------- */
const row = (sa, erba, factor) => ({ name: 'x', sa, erba, factor });

test('guide lookup', () => {
  const item = { choice: { id: 'late', options: [{ id: 'n', rows: [row(90, 45)] }, { id: 'y', rows: [row(90, 100), row('Deducted', 'Deducted')] }] } };
  assert.equal(optionOf(item, new URLSearchParams('late=y')).id, 'y');
  assert.equal(optionOf(item, new URLSearchParams('late=bogus')).id, 'n', 'the first option is the default');
  assert.equal(optionOf({ rows: [] }, new URLSearchParams()), undefined);
  assert.equal(allRows(item).length, 3);
  assert.deepEqual(range(item, 'erba'), { low: 45, high: 100, factors: false });
  assert.equal(range({ rows: [row('a', 'b')] }, 'sa'), null, 'answers in words have no range');
  assert.deepEqual(range({ rows: [row(90, 75), row(0, 10, true)] }, 'erba'), { low: 75, high: 75, factors: false }, 'risk weights and conversion factors are not mixed');
  assert.deepEqual(range({ rows: [row(0, 10, true)] }, 'erba'), { low: 10, high: 10, factors: true });
  assert.ok(same({ rows: [row(50, 50), row('Deducted', 'Deducted')] }));
  assert.ok(!same(item));
  assert.ok(!same({ rows: [row(50, 50)], map: { sa: 'a', erba: 'b' } }), 'an item with map text is never called the same');
});

test('page numbers become links, section numbers do not', () => {
  const linked = text => prose(text).match(/#page=\d+/g) ?? [];
  assert.deepEqual(linked('See PDF p. 14, 22 and 43.'), ['#page=14', '#page=22', '#page=43']);
  assert.deepEqual(linked('PDF p. 1021, and 12 CFR 217.33'), ['#page=1021']);
});

test('calculator inputs and slices', () => {
  assert.deepEqual(readInputs({ a: '5', d: '20%', w: ' 1 ' }).values, { a: 0.05, d: 0.2, w: 0.01 });
  assert.deepEqual(Object.keys(readInputs({ a: '', d: '101', w: 'x' }).errors), ['a', 'd', 'w']);
  assert.deepEqual(Object.keys(readInputs({ a: '20', d: '20', w: '0' }).errors), ['d']);
  const loan = { rw: 100, pastDue: { rw: 150 } };
  const r = sliceUp(loan, { a: 0.05, d: 0.2, w: 0 });
  near(r.ka, 0.08, 1e-12);
  assert.deepEqual([r.senior.why, r.yours.why, r.first.why], ['floor', 'straddles', 'cap']);
  near(r.yours.rw, secSA({ kg: 0.08, a: 0.05, d: 0.2 }), 1e-9);
  assert.equal(sliceUp(loan, { a: 0.5, d: 1, w: 0 }).senior.rw, null, 'no senior slice when yours reaches the top');
  assert.equal(sliceUp(loan, { a: 0, d: 0.5, w: 0 }).senior.why, 'floor');
  near(sliceUp(loan, { a: 0, d: 1, w: 0.1 }).average, 105, 1e-9);
});

test('calculator messages', () => {
  const messages = (a, d, w = 0) => {
    const at = rw => sliceUp({ rw, pastDue: { rw: 150 } }, { a, d, w });
    return sliceMessages({ sa: at(95), erba: at(100) });
  };
  const top = messages(0.01, 1).filter(m => m.includes('may use'));
  assert.equal(top.length, 2, 'look-through is offered on your slice when it reaches 100% (p. 1092, 1581)');
  assert.match(top[0], /^Your slice, SA: .* 95% /);
  assert.match(top[1], /^Your slice, ERBA: .* 100% /);
  assert.ok(messages(0.01, 0.02).filter(m => m.includes('may use')).every(m => m.startsWith('Senior slice')), 'otherwise only on the senior slice');
  assert.match(messages(0.05, 0.08, 0.0255).find(m => m.startsWith('Your slice, ERBA')), /KA \(9\.17%\).*1,250%/, 'two decimals');
});

/* ---------- Data ---------- */
const data = JSON.parse(readFileSync(new URL('../site/guide.json', import.meta.url), 'utf8'));
const items = data.groups.flatMap(g => g.items.map(item => ({ item, name: `${g.id}/${item.id}` })));

test('guide data', () => {
  assert.ok(items.length <= 25, `${items.length} items. Cut or combine before adding.`);
  assert.equal(new Set(items.map(i => i.name)).size, items.length, 'ids are unique');
  for (const { item, name } of items) item.calculator ? checkCalculator(item.calculator) : checkItem(item, name);
});

/* Every address of the guide before December 2026. */
test('old guide addresses open an item that exists', () => {
  const old = { lending: 'first-lien-home-loans junior-liens commercial-real-estate construction-and-land multifamily-and-presold corporate-loans project-finance equipment-and-commodity-finance consumer-loans credit-cards past-due-loans',
    commitments: 'undrawn-commitments unused-card-limits guarantees-letters-of-credit cash-and-gold us-government foreign-governments us-states-and-cities foreign-states-and-cities government-sponsored-enterprises deferred-tax-assets other-assets',
    securitization: 'calculator resecuritizations npl-deals nth-to-default look-through gross-up due-diligence missing-data',
    'banks-equity': 'bank-exposures bank-capital-and-tlac-debt equity-holdings investment-funds mortgage-servicing',
    trading: 'market-risk-scope market-risk-measure cva-scope cva-approach derivatives-exposure repo-exposure',
    'operational-risk': 'operational-risk-charge', aoci: 'aoci-scope aoci-phase-in aoci-stays-out' };
  const names = items.map(i => i.name), none = new URLSearchParams();
  let count = 0;
  for (const [group, ids] of Object.entries(old)) {
    assert.ok(data.groups.some(g => g.id === (MOVED[group] ?? group)), group);
    for (const id of ids.split(' ')) {
      const now = moved(['guide', group, id], none)?.replace('#/guide/', '') ?? `${group}/${id}`;
      assert.ok(names.includes(now), `${group}/${id} -> ${now}`);
      count++;
    }
  }
  assert.equal(count, 45, '44 items and the calculator');
  for (const name of names) assert.equal(moved(['guide', ...name.split('/')], none), null, `${name} is not redirected`);
  assert.equal(moved(['guide', 'securitization', 'calculator'], new URLSearchParams('pool=corporate&a=8')), '#/guide/securities/securitizations?pool=corporate&a=8');
  assert.equal(moved(['guide', 'constructor'], none), null);
});

function checkSource(source, name) {
  assert.ok(source.section, `${name}: section`);
  assert.ok(Array.isArray(source.pages) && source.pages.every(n => Number.isInteger(n) && n >= 1 && n <= 1742), `${name}: pages`);
  assert.ok(source.pages.length || source.url, `${name}: needs a page or a link`);
}

function checkItem(item, name) {
  for (const key of ['id', 'title', 'about', 'leavesOut']) assert.ok(item[key], `${name}: ${key}`);
  assert.ok(!item.rows !== !item.choice, `${name}: rows or a choice, not both`);
  assert.ok(item.details.length >= 1 && item.details.length <= 5, `${name}: ${item.details.length} conditions. Five at most.`);
  if (item.choice) assert.ok(item.choice.label && item.choice.options.every(o => o.id && o.label && o.rows.length), `${name}: choice`);
  for (const r of allRows(item)) {
    assert.ok(r.name, `${name}: a row without a name`);
    for (const side of ['sa', 'erba']) assert.ok(typeof r[side] === 'string' ? r[side] : r[side] >= 0 && r[side] <= 1250, `${name}: ${r.name} ${side}`);
  }
  for (const side of ['sa', 'erba']) checkSource(item[side], `${name} ${side}`);
  if (item.map) assert.ok(item.map.sa && item.map.erba, `${name}: map`);
  if (item.table) assert.ok(item.table.title && item.table.rows.every(r => r.length === item.table.columns.length), `${name}: table`);
  if (item.opRisk) {
    const { points, percent, appliesTo, page } = item.opRisk;
    assert.ok((points > 0) !== (percent > 0) && appliesTo && Number.isInteger(page), `${name}: opRisk needs points or percent, appliesTo and page`);
  }
}

/* The calculator's constants must be the ones the code uses, and every pool must give a result for the default slices. */
function checkCalculator({ sources, constants, kinds, pools, defaults }) {
  for (const approach of ['sa', 'erba']) checkSource(sources[approach], `calculator ${approach}`);
  for (const [id, kind] of Object.entries(KINDS)) assert.deepEqual({ p: kinds[id].p, floor: kinds[id].floor }, kind, id);
  assert.equal(constants.maxRiskWeight.value, MAX_RW);
  assert.equal(constants.missingData.value, secSA({ known: false }));
  assert.equal(constants.lookThroughFloor.value, lookThrough(0));
  near(constants.kgPer100.value, poolKg(100), 1e-12);
  near(constants.delinquentCharge.value, poolKa(0, 1), 1e-12);
  for (const [name, constant] of [...Object.entries(constants), ...Object.entries(kinds)]) {
    for (const approach of ['sa', 'erba']) checkSource(constant[approach], `${name} ${approach}`);
  }
  assert.equal(defaults.slices[0].a, 0);
  assert.equal(defaults.slices.at(-1).d, 1);
  for (const pool of pools) for (const approach of ['sa', 'erba']) {
    const { rw, pastDue } = pool[approach];
    checkSource(pool[approach], `${pool.id} ${approach}`);
    checkSource(pastDue, `${pool.id} ${approach} past due`);
    const kg = poolKg(poolRiskWeight(rw, pastDue.rw, defaults.w));
    defaults.slices.forEach(({ a, d }, i) => {
      if (i) assert.equal(a, defaults.slices[i - 1].d);
      const result = secSA({ kg, w: defaults.w, a, d });
      assert.ok(result >= 20 && result <= 1250, `${pool.id} ${approach}`);
    });
  }
}

const find = name => items.find(i => i.name === name).item;

test('worked numbers in the text', () => {
  const says = (name, ...parts) => { const text = find(name).details.join(' '); for (const p of parts) assert.ok(text.includes(p), `${name}: ${p}`); };
  const charge = 0.12 * 1 + 0.15 * (19 - 1);  // __.150(b), p. 1106 and 1107
  says('start/operational-risk', `$${charge.toFixed(2)} billion`, `$${(charge * 12.5).toFixed(2)} billion`);
  says('lending/credit-cards', `$${(1000 + 0.05 * 14000).toLocaleString('en-US')}`, `$${0.45 * 1700}`, `$${0.9 * 1000}`);
  says('lending/commitments-and-guarantees', ...[0.95, 1, 0.65].map(rw => `$${(400000 * rw).toLocaleString('en-US')}`));
});

/* Mortgage insurance takes 5 points off above 80% loan-to-value: Tables 7 and 8 of both approaches (p. 1012, 1546 and 1547). */
test('home loans', () => {
  const [no, yes] = find('lending/first-lien-home-loans').choice.options.map(o => o.rows);
  const last = (rows, side) => rows.slice(3).map(r => r[side] - 5);
  assert.deepEqual([last(no, 'erba'), last(yes, 'erba')], [[35, 45, 65], [55, 70, 100]]);
  assert.deepEqual([last(no, 'sa'), last(yes, 'sa')], [[40, 50, 70], [60, 75, 105]]);
  for (const r of [...no, ...yes]) assert.equal(r.sa - r.erba, 5, 'SA is always 5 points higher (p. 77)');
});
