// Keys and sticks have no feel, so the game stops them turning the front tyres far past their grip. That limit is right until the back lets go.
// Once the rear tyres are sliding, opposite lock (and only opposite lock) opens up to the way the front axle is really moving, plus a margin.
// It has to stay shut in ordinary cornering: extra angle there turns a quick left-right into a spin.
const { abs, atan2, max, min } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export function steerRange(v, wet, analog, o = {}) {   // -> lo, hi, base as fractions of full lock (right is +)
  const U = max(0, v.vf), k = v.s.car.steer / v.swMax, grip = [1.05, .85, .4][wet] * v.s.ty.muY, L = clamp(v.s.car.wb * (grip * 9.81 / max(16, U * U)) * (1 + U * U / 1100) * 1.35 * k, .05, 1);
  const vr = v.vr || 0, on = v.vf > 3, al = on ? atan2(vr - v.w[1] * v.a, v.vf) * k : 0, rear = on ? atan2(vr + v.w[1] * v.b, v.vf) : 0;
  const w = clamp((abs(rear) - .20) / .10, 0, 1), m = (analog ? 1 : .3) * L; o.base = L; o.lo = -L; o.hi = L;
  if (rear < 0) o.lo = max(-1, min(-L, -L + w * (al - m + L))); else o.hi = min(1, max(L, L + w * (al + m - L))); return o;
}
// Next hand position. st -1..1 is the key or stick, analog is a stick. Hand speed is the same in every car, whatever its lock.
// o: the player's own settings. turn and back scale how fast the wheel is wound on and let go, amt how far a held key turns it once the car is moving (full lock stays available for hairpins and parking).
export const STEER = { turn: 1, back: 1, amt: 1 };
export function steerStep(cur, st, r, v, analog, dt, o = STEER) {
  if (!analog && o.amt !== 1) { const q = 1 - (1 - o.amt) * clamp((v.vf - 6) / 14, 0, 1); if (-r.lo <= r.base + 1e-6) r.lo *= q; if (r.hi <= r.base + 1e-6) r.hi *= q; }
  const tg = st < 0 ? -st * r.lo : st * r.hi, f = 7.9 / v.swMax, lim = st < 0 ? -r.lo : st > 0 ? r.hi : r.base, rate = (analog ? 5 : (tg === 0 || tg * cur < 0 ? 3.4 * o.back : 1.9 * o.turn) * (.35 + .65 * min(1, lim / f))) * f;
  return cur + clamp(tg - cur, -rate * dt, rate * dt);
}
