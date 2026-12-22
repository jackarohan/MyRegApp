/* Tests the final rule guide. Usage: node scripts/guide-test.mjs [guide data file, default site/guide.json]
   Exits 1 if any test fails. Page numbers are PDF pages of the December 10, 2026 final rule. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { secSA, poolKg, poolKa, poolRiskWeight, lookThrough, KINDS, MAX_RW } from '../site/sec-sa.js';
import { findRule, picksFrom, allPicks, range, gap, readInputs, sliceUp, sliceMessages } from '../site/guide.js';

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
const sample = {
  choices: [{ id: 'size', label: 'Size', options: [['s', 'Small'], ['l', 'Large']] }, { id: 'late', label: 'Late?', options: [['n', 'No'], ['y', 'Yes']] }],
  sa: { rules: [{ rw: 90 }] },
  erba: { rules: [{ when: { late: ['y'] }, text: 'Deducted' }, { when: { size: ['s'] }, rw: 45 }, { rw: 100 }] },
};

test('guide lookup', () => {
  assert.equal(allPicks(sample).length, 4);
  assert.deepEqual(allPicks({ choices: [] }), [{}]);
  assert.equal(findRule(sample.erba.rules, { size: 's', late: 'y' }).text, 'Deducted', 'first match wins');
  assert.equal(findRule(sample.erba.rules, { size: 'l', late: 'n' }).rw, 100, 'default rule');
  assert.deepEqual(picksFrom(sample, new URLSearchParams('size=l&late=bogus')), { size: 'l', late: 'n' });
  assert.deepEqual(range(sample, 'erba'), { low: 45, high: 100, numbers: true, words: true });
  assert.equal(range({ choices: [], sa: { rules: [{ text: 'x' }] } }, 'sa').numbers, false);
  assert.equal(gap(sample), 45, 'words are skipped, the same choices are compared');
  assert.equal(gap({ ...sample, unit: 'conversion factor' }), 0);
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
const file = process.argv[2] ?? new URL('../site/guide.json', import.meta.url);
const missing = !process.argv[2] && !existsSync(file) && 'site/guide.json does not exist yet';

test('guide data: every combination of choices resolves', { skip: missing }, () => {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  for (const group of data.groups ?? [data]) {
    for (const item of group.items) checkItem(item, `${group.id}/${item.id}`);
    if (group.calculator?.pools) checkCalculator(group.calculator);
    if (group.calculator?.example) checkOperationalRisk(group.calculator);
    if (group.table) for (const row of group.table.rows) assert.equal(row.removed + row.counted, 100, 'AOCI phase-in');
  }
});

function checkSource(source, name) {
  assert.ok(source.section, `${name}: section`);
  assert.ok(Array.isArray(source.pages) && source.pages.every(n => Number.isInteger(n) && n >= 1 && n <= 1742), `${name}: pages`);
  assert.ok(source.pages.length || source.url, `${name}: needs a page or a link`);
}

function checkItem(item, name) {
  for (const key of ['id', 'title', 'about', 'leavesOut']) assert.ok(item[key], `${name}: ${key}`);
  if (item.opRisk) {
    const { points, percent, appliesTo, page } = item.opRisk;
    assert.ok((points > 0) !== (percent > 0) && appliesTo && Number.isInteger(page), `${name}: opRisk needs points or percent, appliesTo and page`);
  }
  assert.ok(item.choices.length <= 4, `${name}: more than 4 choices`);
  const known = Object.fromEntries(item.choices.map(c => [c.id, c.options.map(o => o[0])]));
  const picks = item.choices.reduce((all, c) => all.flatMap(pick => known[c.id].map(o => ({ ...pick, [c.id]: o }))), [{}]);
  for (const approach of ['sa', 'erba']) {
    const { rules } = item[approach], used = new Set();
    checkSource(item[approach], `${name} ${approach}`);
    for (const rule of rules) for (const [id, options] of Object.entries(rule.when ?? {})) {
      assert.ok(Array.isArray(options) && options.every(o => known[id]?.includes(o)), `${name} ${approach}: unknown choice ${id}=${options}`);
    }
    for (const pick of picks) {
      const rule = rules.find(r => Object.entries(r.when ?? {}).every(([id, options]) => options.includes(pick[id])));
      assert.ok(rule, `${name} ${approach}: no rule for ${JSON.stringify(pick)}`);
      assert.ok(rule.text ? rule.rw === undefined : rule.rw >= 0 && rule.rw <= 1250, `${name} ${approach}: ${JSON.stringify(rule)}`);
      used.add(rule);
    }
    assert.equal(used.size, rules.length, `${name} ${approach}: a rule is never reached`);
  }
}

/* site/guide.json leaves out the sources of single constants and pools. The full group files have them. */
const checkSourceIfGiven = (source, name) => source.section && checkSource(source, name);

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
    for (const approach of ['sa', 'erba']) checkSourceIfGiven(constant[approach] ?? {}, `${name} ${approach}`);
  }
  assert.equal(defaults.slices[0].a, 0);
  assert.equal(defaults.slices.at(-1).d, 1);
  for (const pool of pools) for (const approach of ['sa', 'erba']) {
    const { rw, pastDue } = pool[approach];
    checkSourceIfGiven(pool[approach], `${pool.id} ${approach}`);
    checkSourceIfGiven(pastDue, `${pool.id} ${approach} past due`);
    const kg = poolKg(poolRiskWeight(rw, pastDue.rw, defaults.w));
    defaults.slices.forEach(({ a, d }, i) => {
      if (i) assert.equal(a, defaults.slices[i - 1].d);
      const result = secSA({ kg, w: defaults.w, a, d });
      assert.ok(result >= 20 && result <= 1250, `${pool.id} ${approach}`);
    });
  }
}

/* Recalculates the worked example from its inputs with the rule's constants, __.150(a) to (c). */
function checkOperationalRisk({ constants, example }) {
  const c = Object.fromEntries(Object.entries(constants).map(([id, constant]) => [id, constant.value]));
  const x = Object.fromEntries(example.inputs.map(i => [i.id, i.value]));
  near(c.base2, c.rate1 * c.threshold1, 1e-9, 'no jump at the first threshold');
  near(c.base3, c.base2 + c.rate2 * (c.threshold2 - c.threshold1), 1e-9, 'no jump at the second threshold');
  const interest = Math.min(Math.abs(x.interestIncome - x.interestExpense), c.interestCap * x.earningAssets) + x.dividends;
  const other = Math.abs(x.nonInterestIncome + x.htmGains + x.afsGains - x.expense - c.feeReduction * (x.feeIncome - x.feeExpense)) + x.losses;
  const bi = interest + other;
  const charge = bi <= c.threshold1 ? c.rate1 * bi : bi <= c.threshold2 ? c.base2 + c.rate2 * (bi - c.threshold1) : c.base3 + c.rate3 * (bi - c.threshold2);
  assert.deepEqual(example.steps.slice(-3).map(s => s.value), [bi, charge, charge * c.rwaMultiplier].map(n => Number(n.toFixed(6))));
}
