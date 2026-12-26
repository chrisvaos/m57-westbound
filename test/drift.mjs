import { steerRange, steerStep } from '../src/physics/steer.js';
// Can a driver with human reactions hold a slide through the game's own steering code? node test/drift.mjs [tyre model]
import { CARS, resolve, defaultBuild, carBy } from '../src/data/cars.js'; import { Vehicle, flatRoad } from '../src/physics/vehicle.js';
const { abs, max, min, atan2, PI, hypot } = Math, clamp = (x, a, b) => max(a, min(b, x)), D = PI / 180;
export function run({ car = 'e90us', b = { diff: 'lsd' }, wet = 0, entry = 'power', mph = 38, tgt = 25, model = 'mf', gear = 2, lead = .2, react = .18, pad = 0, T = 12, cutA = 10, dsc = 'off', ff = 0, kp = 18, tb = .7, kt = .03, up = 3, dn = 9 }) {
  const s = resolve(carBy(car), { ...defaultBuild(), ...b }), R0 = flatRoad(), v = new Vehicle(s, (x, z, c, y) => { R0(x, z, c, y); c.wet = wet; }, { model, wet, T0: 15, aids: { abs: true, dsc, auto: false } });
  v.select('M'); v.place(0, 0, 0, 0, mph * .44704); v.gear = v.target = gear; v.wt = v.wo * s.car.gears[gear - 1]; v.we = max(v.we, v.wt);
  let st = 0, H = [], cur = 0, best = 0, started = 0, out = 'end', key = { s: 0, t: 0, h: 0 }, pk = 0, n = 0, thr = 0; const nR = Math.round(react * 100);
  for (let k = 0; k < T * 100; k++) { const t = k / 100, r = -v.w[1], U = hypot(v.vf, v.vr), a = U > 1 ? atan2(-v.vr, v.vf) / D : 0; H.push(a); if (abs(a) > 90) { out = 'spin'; break; } if (U < 2.5 && t > 2) { out = 'stop'; break; } if (started && a < 3 && t > started + .5) { out = 'grip'; break; }
    if (a > 10 && !started) started = t; pk = max(pk, a); const A = H[max(0, k - nR)], rate = (A - H[max(0, k - nR - 10)]) / .1, p = A + rate * lead;
    if (!started) key = entry === 'hand' ? { s: 1, h: t > .5 && t < 1.1 ? 1 : 0, t: t > 1 ? 1 : 0 } : entry === 'lift' ? { s: 1, h: 0, t: t < .6 || t > 1 ? 1 : 0 } : { s: 1, h: 0, t: t > .4 ? 1 : 0 };
    else if (k % 7 === 0) key = { s: p > tgt + up ? -1 : p < tgt - dn ? 1 : 0, h: 0, t: p > tgt + cutA ? 0 : 1 };
    if (t > 4 && !started) { out = 'no slide'; break; }
    let i = key.s; thr = key.t; if (pad && started) { i = clamp((tgt - p) / kp - ff, -1, 1); thr = clamp(tb + (tgt - p) * kt, 0, 1); }
    st = steerStep(st, i, steerRange(v, wet, !!pad), v, !!pad, .01);
    for (let j = 0; j < 10; j++) v.step({ throttle: thr, brake: 0, steer: st, hand: key.h });
    if (a > 10 && a < 60 && U > 4) { cur += .01; best = max(best, cur); } else cur = 0; n++; }
  return { best: +best.toFixed(1), out, pk: Math.round(pk) };
}
const model = process.argv[2] || 'mf'; let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'BAD ', m); if (!c) bad++; };
// ff is the opposite lock each driver holds as a habit: half what it was, now that the wheel finds part of it by itself
const DRV = [{ tgt: 20.2, lead: .37, ff: .11, kp: 40.5, tb: .8, kt: .03 }, { tgt: 31.9, lead: .36, ff: .3, kp: 43.5, tb: .87, kt: .02 }, { tgt: 28.3, lead: .23, ff: .28, kp: 38.6, tb: .52, kt: .03 }];
// one run is too sensitive to judge by, so each driver goes 16 times with small random changes. The old straight-ahead steering limit held none of these in three of the four models.
let sd = 991; const R = (a, b) => (sd = (sd * 16807) % 2147483647, a + (b - a) * sd / 2147483647);
{ const o = []; for (const d of DRV) for (let k = 0; k < 16; k++) o.push(run({ ...Object.fromEntries(Object.entries(d).map(([n, x]) => [n, x * R(.9, 1.1)])), model, pad: 1, entry: 'lift', mph: 38 * R(.96, 1.04), T: 10 }));
  const s = o.map(x => x.best).sort((a, b) => a - b), pc = f => Math.round(o.filter(f).length / o.length * 100), held = pc(x => x.best >= 7), spun = pc(x => x.out === 'spin' || x.out === 'stop'); ok(held >= 10 && spun <= 50, `${model} stick, lift entry at 38 mph, LSD, DSC off, ${o.length} runs: median ${s[s.length >> 1]} s, held 7 s or more ${held}%, spun ${spun}%`); }
for (const c of CARS) { const v = new Vehicle(resolve(c, defaultBuild()), flatRoad(), { model, aids: { dsc: 'off' } }); v.place(0, 0, 0, 0, 30); const r = steerRange(v, 0, false); let st = steerStep(0, 1, r, v, false, .01); ok(isFinite(st) && st > 0 && r.lo < 0, `${c.id} steering is live on the first frame`);
  v.place(0, 0, 0, 0, 1.5); const q = []; for (let i = 0; i < 26000; i++) { v.step({ throttle: v.vf < 1.5 ? .12 : 0, brake: v.vf > 2 ? .1 : 0, steer: 1 }); if (i > 8000 && i % 100 === 0) { const x = v.W[0].x - c.tyF[0] / 2000, z = -v.W[0].z; q.push(v.p[0] + v.R[0] * x - v.R[2] * z); } }
  const D2 = Math.max(...q) - Math.min(...q); ok(abs(D2 / c.turn - 1) < (c.drive === 'awd' ? .08 : .06), `${c.id} turning circle ${D2.toFixed(1)} m, published ${c.turn}`); }
process.exit(bad ? 1 : 0);
