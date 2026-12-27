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
export const STEER = { turn: .5, back: .4, amt: .75 };
export function steerStep(cur, st, r, v, analog, dt, o = STEER) {
  if (!analog && o.amt !== 1) { const q = 1 - (1 - o.amt) * clamp((v.vf - 6) / 14, 0, 1); if (-r.lo <= r.base + 1e-6) r.lo *= q; if (r.hi <= r.base + 1e-6) r.hi *= q; }
  const c = selfSteer(v) * (analog ? E.PAD : 1), f = 7.9 / v.swMax, own = st < 0 ? -st * r.lo : st * r.hi, tg = clamp(own + c * (st === 0 || st * c > 0 ? 1 - min(1, abs(st)) : 1 - (analog ? .4 : v.W.some(w => w.road.soft || w.road.loose) ? -.3 : E.IN) /* on dirt or a verge the wheel fights you more */ * abs(st)), -1, 1), lim = max(st < 0 ? -r.lo : st > 0 ? r.hi : r.base, abs(c)), ease = .35 + .65 * min(1, lim / f), rate = (analog ? 5 : (tg === 0 || tg * cur < 0 ? 3.4 * o.back : 1.9 * o.turn) * ease) * f;
  const q = !c ? rate : (tg - cur) * c > 0 ? max(rate, (analog ? 5 : 3.4 * ease) * f * E.RT) : analog ? rate : max(rate, 3.4 * ease * f); // sliding: the wheel moves at its own speed, whatever the settings are
   return cur + clamp(tg - cur, -q * dt, q * dt);
}

// In a slide a real wheel does not go back to straight ahead when you ease your grip: caster swings the front tyres round to point where the car is travelling, which is most of the opposite lock you need.
// Keys and sticks have no such pull, so this gives the hands that resting place. Nothing happens until the rear tyres are well past ordinary cornering.
const E = { SELF: .85, KD: .33, IN: .1, RT: 2, HB: .6, F0: .2, F1: .9, PAD: .3 }; // self-steer strength, anticipation, how much a held turn key adds once sideways, catch speed, handbrake pull, throttle easing: start angle and amount, and how much of the self-steer a stick gets
export function selfSteer(v) {
  if (v.vf < 3) return 0; const vr = v.vr || 0, U = max(4, v.vf), r = -v.w[1], g = (v.gy || 0) * 9.81 / U, rear = atan2(vr + v.w[1] * v.b, v.vf), top = v.s.ty.muY * 9.81 / U, w = clamp(max((abs(rear) - .10) / .10, (abs(r) - top * 1.15) / (top * .35)), 0, 1);
  return w ? w * clamp((E.SELF * atan2(vr - v.w[1] * v.a, v.vf) - E.KD * clamp(r - g, -1.5, 1.5)) * v.s.car.steer / v.swMax, -1, 1) : 0; // how fast the slide angle itself is changing: wound on early, and off again before the tail comes back
}
// The handbrake key is a hand on the lever: it comes up over a few tenths of a second, and a driver who has the tail out already eases it again rather than keeping the rear wheels locked. on 0..1, cur and result 0..1.
export function handStep(cur, on, v, dt) {
  const b = v.vf > 3 ? abs(atan2(v.vr || 0, v.vf)) : 0, tg = on * (v.vf > 3 ? clamp(1 - (b - .16) / .2, .1, 1) * E.HB : 1); return cur < tg ? min(tg, max(cur, .25 * on) + 2 * dt) : max(tg, cur - 7 * dt);
}
// The throttle key is all or nothing. Once the back is well out a driver's foot comes off the floor as the angle grows, and goes back down as the car straightens.
export function footEase(v) { if (v.vf < 3) return 1; const a = abs(atan2(v.vr || 0, v.vf)); return 1 - E.F1 * clamp((a - E.F0) / .4, 0, 1); }
// A thumb on glass. Zero is wherever it lands, so putting it down never turns the wheel; `reach` is how many pixels make full lock; the middle is fine and the ends are quick.
export const THUMB = { CURVE: 1.8, IN: .04, OUT: .13 };
export const thumbReach = (w, sens = 1) => clamp(w * .42, 60, 150) / sens;
export const thumbZero = (x, w, reach) => clamp(x, Math.min(w / 2, reach * .5), Math.max(w / 2, w - reach * .5)); // near an end it moves in a little, to leave room on both sides
export const thumb = (dx, reach) => { const x = clamp(dx / reach, -1, 1); return Math.sign(x) * abs(x) ** THUMB.CURVE; };
// The hands follow the thumb with a short lag that takes out its shake, and let go more gently than they turn in.
export const thumbStep = (cur, to, held, dt) => { const n = cur + (to - cur) * (1 - Math.exp(-dt / (held ? THUMB.IN : THUMB.OUT))); return !to && abs(n) < .002 ? 0 : n; };
