/* Securitization standardized approach (SEC-SA) from the December 2026 final capital rule. Pure functions, no DOM.
   ERBA is __.133 and the standardized approach (SA) is __.44. The formula and its constants are the same in both.
   Only kg differs, because each approach uses its own risk weights for the pool.
   Shares (w, a, d, kg) are decimals from 0 to 1. Risk weights are percents. */

export const MAX_RW = 1250;

/* __.133(b)(2), __.44(b)(2): KG is 8% of the pool's average risk weight, so a 100% average gives 0.08.
   Past due loans carry their own risk weight in that average. They also count in W. The rule intends both. */
export const poolRiskWeight = (rw, pastDueRw = rw, w = 0) => (1 - w) * rw + w * pastDueRw;
export const poolKg = averageRw => averageRw / 100 * 0.08;

/* __.133(b), __.44(b): KA adds the delinquent share W, charged at 0.5. */
export const poolKa = (kg, w) => (1 - w) * kg + w * 0.5;

/* __.133(a)(4) and (5), __.44(a)(4) and (5): supervisory p and the risk weight floor. */
export const KINDS = {
  standard: { p: 0.5, floor: 20 },
  resecuritization: { p: 1.5, floor: 100 },
  npl: { p: 0.5, floor: 100 },  // non-performing loan securitization
};

/* Risk weight, in percent, of a slice that starts taking losses at a and is wiped out at d.
   The rule text words d differently from this. See "detachment" in the guide data.
   known: false when the bank lacks accurate, current data on A, D, W or KG. The rule has no partial fix for
   unknown delinquencies: the slice gets 1,250% (__.132(a)(3), __.43(a)(4)).
   Returns null for a slice with no width, where the formula does not work. */
export function secSA({ kg, w = 0, a, d, p = KINDS.standard.p, floor = KINDS.standard.floor, known = true }) {
  if (!known) return MAX_RW;
  if (![kg, w, a, d].every(x => x >= 0 && x <= 1) || a > d || !(p > 0) || !(floor >= 0)) {
    throw new RangeError('secSA needs 0 <= a <= d <= 1, kg and w from 0 to 1, p above 0 and floor of 0 or more.');
  }
  if (a === d) return null;
  const ka = poolKa(kg, w);
  if (d <= ka) return MAX_RW;                             // the whole slice sits at or below KA
  const k = kSecSA(ka, a, d, p);
  if (a >= ka) return Math.max(floor, MAX_RW * k);        // the whole slice sits at or above KA
  const below = (ka - a) / (d - a);                       // straddles KA: 1,250% on the part below, formula above
  return Math.max(floor, below * MAX_RW + (1 - below) * MAX_RW * k);
}

/* __.133(a)(5), __.44(a)(5): K = (e^(alpha u) - e^(alpha l)) / (alpha (u - l)).
   Rearranged with expm1, which stays accurate for very thin slices. */
function kSecSA(ka, a, d, p) {
  if (ka === 0) return 0;                                 // the limit as KA falls to zero
  const alpha = -1 / (p * ka), u = d - ka, l = Math.max(a - ka, 0);
  return Math.exp(alpha * l) * Math.expm1(alpha * (u - l)) / (alpha * (u - l));
}

/* __.132(k), __.43(k): optional for a senior slice that is not a resecuritization, if the bank knows
   the composition of the whole pool. The pool's average risk weight, never below 20%. */
export const lookThrough = averageRw => Math.max(20, averageRw);
