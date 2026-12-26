// How rival drivers behave around everyone else: they brake in time, look for a way past, leave room before moving back in, and give way sideways.
// They race each other as well as you. Commuter and Quick rivals keep to the passing zones. Flat out rivals go wherever there is room: any lane, over a solid line, or down a wide shoulder.
import { laneOff } from './traffic.js';
const { abs, min, max, sqrt, floor, sign } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// head: following time (s). b: braking they count on (m/s2). back: seconds of road left in front of someone before cutting in. side: room kept alongside, centre to centre (m).
// zone: metres of broken centre line they want before pulling out (0 = they ignore the paint). spare: seconds of clear oncoming road wanted beyond the pass itself.
// urge: how much they dislike sitting behind another racer (m/s). chase: how close behind one they start looking for a way round (s). wait: seconds between lane changes.
export const MANNERS = { easy: { head: 1.0, b: 4.5, back: 1.0, side: 2.9, zone: 120, spare: 3, urge: .6, chase: 1.2, wait: 2 }, quick: { head: .65, b: 5.5, back: .6, side: 2.65, zone: 50, spare: 2, urge: 1.6, chase: 1.8, wait: 1.6 }, fast: { head: .3, b: 7, back: .22, side: 2.2, zone: 0, spare: 1.6, urge: 3, chase: 2.5, wait: .9, wild: 1 } };
// The racing line: the smoothest path that fits between two edges, found by flattening its curvature step by step. own: our side of the road. all: the oncoming lanes too.
export function racingLine(cw, a, n, wide) {
  const st = cw.step, lo = new Float32Array(n), hi = new Float32Array(n), k = new Float32Array(n), d = new Float32Array(n), y = new Float32Array(n), g = new Float32Array(n), c = new Float32Array(n), w = new Float32Array(n);
  for (let i = 0; i < n; i++) { const q = min(cw.n - 1, a + i), m = 1.15 + (cw.fl[q] & 8 ? .9 : cw.R[q] - cw.hr[q] < .8 ? .4 : 0); /* dirt and shoulderless roads: keep off the edge */ lo[i] = -cw.hr[q] + m; hi[i] = (wide && cw.share[q] ? cw.hl[q] + cw.ct[q] + cw.ow[q] : cw.hl[q]) - m; w[i] = cw.K[q]; k[i] = cw.K[q] * st * st; }
  for (let i = 1; i < n; i++) { hi[i] = min(hi[i], hi[i - 1] + .5); lo[i] = max(lo[i], lo[i - 1] - .5); } for (let i = n - 2; i >= 0; i--) { hi[i] = min(hi[i], hi[i + 1] + .5); lo[i] = max(lo[i], lo[i + 1] - .5); } // where lanes open or end, ease over to them
  for (let i = 0; i < n; i++) d[i] = y[i] = clamp(laneOff(cw, min(cw.n - 1, a + i), 0), lo[i], max(lo[i], hi[i]));
  let t = 1; for (let it = 0; it < 900; it++) { const t1 = (1 + sqrt(1 + 4 * t * t)) / 2, m = (t - 1) / t1; t = t1; for (let i = 1; i < n - 1; i++) c[i] = y[i - 1] - 2 * y[i] + y[i + 1] + k[i] * (1 + w[i] * y[i]); for (let i = 0; i < n; i++) { const v = clamp(y[i] - ((i ? c[i - 1] : 0) - (2 - k[i] * w[i]) * c[i] + (i < n - 1 ? c[i + 1] : 0)) / 17, lo[i], max(lo[i], hi[i])); y[i] = v + m * (v - d[i]); d[i] = v; } }
  const at = (A, s) => { const u = clamp(s / st - a, 0, n - 1.001), i = floor(u); return A[i] + (A[i + 1] - A[i]) * (u - i); }; for (let i = 0; i < n; i++) { const p = max(0, i - 1), q = min(n - 1, i + 1); g[i] = (d[q] - d[p]) / ((q - p) * st); c[i] = i && i < n - 1 ? (d[i - 1] - 2 * d[i] + d[i + 1]) / (st * st) : 0; }
  const kl = Float32Array.from(cw.K); for (let i = 0; i < n; i++) { const q = min(cw.n - 1, a + i); kl[q] = w[i] / max(.3, 1 - w[i] * d[i]) + c[i]; } return { K: kl, d: s => at(d, s), g: s => at(g, s), c: s => at(c, s) };
}
const lines = (cw, plan) => { const key = plan.a + ':' + plan.v.length; if (cw.rl?.key !== key) cw.rl = { key, own: racingLine(cw, plan.a, plan.v.length, false), all: cw.two ? racingLine(cw, plan.a, plan.v.length, true) : null }; return cw.rl; };
// the line as this driver's own car can take it
export const paced = (L, D) => ({ ...L, plan: D.o.mk ? D.o.mk(L.K) : null });
// The starting grid, slot 0 at the back: two abreast and staggered, 12 m from one car to the next and 24 m to the car straight ahead. On a two-way road the left column stands in the oncoming lane.
export function gridSlot(cw, s0, k) {
  const s = s0 + 14 + k * 12, i = floor(s / cw.step), left = k % 2, two = cw.lanes[i] === 1 && cw.share[i]; return { s, d: !left ? laneOff(cw, i, 0) : cw.lanes[i] > 1 ? laneOff(cw, i, 1) : two ? cw.hl[i] + cw.ct[i] + cw.ow[i] / max(1, Math.round(cw.ow[i] / 3.6576)) / 2 : laneOff(cw, i, 0), opp: !!(left && two) };
}
// what the engine can add from here, in m/s2, about right for telling who is quicker up the road
const pull = c => { const S = c.v.s, P = S.E?.cal?.P || S.car.pub.hp * .7457; return min(4, 720 * P / (S.mass * max(9, c.v.vf))); };
// Someone right behind for a while puts a driver under pressure: now and then they miss a braking point or get on the power late, and that is the way past.
function nerve(c, G, v) {
  const f = c.nerve ||= { t: 6 + Math.random() * 10, k: 1, own: .985 + Math.random() * .015 }; let near = 0; for (const q of G.cars) if (q !== c && !(q.me && G.cfg?.level === 'fast') /* flat out, they never crack for you */ && q.s < c.s && c.s - q.s < 8 + v * .9) near = 1; if (f.k < 1 || near) f.t -= .1;
  if (f.t < 0) { if (f.k < 1) { f.k = 1; f.t = 9 + Math.random() * 16; } else { f.k = (G.cfg?.level === 'fast' ? .86 : .77) + Math.random() * .1; f.t = 2.2 + Math.random() * 1.8; } } return c.drv.form = f.k * f.own;
}
// The speed plan is for the middle of the road. On the inside of a bend the car runs a tighter circle, so it has to be slower there.
export function fit(c, cw) {
  const D = c.drv, v = max(5, c.v.vf); let f = 1; for (let x = 0; x < 12 + v * 1.6; x += 10) { const s = c.s + x, i = clamp(floor(s / cw.step + .5), 0, cw.n - 1), K = cw.K[i], L = D.line, d = L ? L.d(s) : D.lane, k = abs(K / max(.3, 1 - d * K) + (L ? L.c(s) : 0)); if (k > 1 / 350 && k > abs(K)) f = min(f, sqrt(max(abs(K), 1 / 350) / k)); } D.fit = f;
}
export function avoid(c, G) {
  const D = c.drv, cw = G.cw; fit(c, cw); const M = MANNERS[G.cfg?.level] || MANNERS.quick, grip = [1, .78, .32][G.cfg?.wet || 0], B = M.b * grip, v = max(0, c.v.vf), LEN = c.v.s.car.dims[0], me = c.v.s.car.dims[1], ii = c.lc.i ?? 0, n = cw.lanes[ii], wild = !!M.wild, T = G.traffic ? G.traffic.c : [], skill = (D.o.skill || 1) * nerve(c, G, v), want = D.pace(c.s + v * .25) * skill;
  // everyone going our way: where they are, and where they will be across the road in most of a second
  const all = []; for (const q of G.cars) if (q !== c) { const h = cw.H[q.lc.i ?? ii], vd = -q.v.v[0] * Math.cos(h) - q.v.v[2] * Math.sin(h); all.push({ s: q.s, d: q.d, vd: abs(vd) > .25 ? clamp(vd, -4, 4) : 0, v: q.v.vf, len: q.v.s.car.dims[0], w: q.v.s.car.dims[1], car: 1, c: q, o: q }); } for (const t of T) if (!t.eb && !t.dead) all.push({ s: t.s, d: t.d, vd: 0, v: t.v, len: t.len, w: t.w, car: 0, o: t });
  // The fastest speed from which we can still stop behind them if they brake hard now, after our own reaction time (Gipps, 1981).
  let cap = 1e3, lead = null, short = 0; D.tight = 0; const across = (a, b) => (a - D.off) * (b - D.off) < 0 ? 0 : min(abs(a - D.off), abs(b - D.off));
  for (const q of all) { const g = q.s - c.s - (q.len + LEN) / 2, W = (q.w + me) / 2 + .4; if (g < -2.4 || g > 30 + v * v / B) continue; const far = across(q.d, q.d + q.vd * .8), now = abs(q.d - c.d); if (far > W && now > W) continue; if (g < 0 && now > W - .3) continue;
    const vv = max(0, q.v), stand = 2.5 + 6.5 * clamp(1 - vv / 4, 0, 1); if (vv < 3 && g < 25) D.tight = 1;
    // already steering round someone stopped: carry on only if there is length enough to get clear sideways first
    if (vv < 3 && far > W && g > -1) { const need = max(0, W - now) / .34 + .3; if (g < need && v < 1.5) short = max(short, need - g); const go = g > need ? 2.2 + (g - need) * .7 : 0; if (go < cap) { cap = go; lead = q; } continue; }
    const safe = max(0, -B * M.head + sqrt(max(0, B * B * M.head * M.head + vv * vv * .92 + 2 * B * (g - stand)))); const lim = g < 1.5 && vv > 3 ? min(safe, max(0, vv - 2)) : safe; if (lim < cap) { cap = lim; lead = q; } }
  const block = lead && cap < want - 1.5, waiting = lead && lead.v < 3 && v < 5; c.wait = waiting ? (c.wait || 0) + .1 : 0; c.held = !!(lead && cap < 2); D.hard = cap < v - 2; D.rate = D.tight ? 4 : D.o.push ? 2.4 : 1.3; c.lt = (c.lt || 0) - .1;
  // boxed in too close to steer round: back up a couple of metres if nobody is right behind
  if (c.back && (short < .05 || !lead || v > 1.5)) c.back = short > -.6 && lead ? c.back - 1 : 0; else if (short > 0 && c.wait > 3) c.back = 8; if (c.back) for (const q of all) if (q.s < c.s && c.s - q.s < (q.len + LEN) / 2 + 1.4 && abs(q.d - c.d) < 2.2) c.back = 0; D.back = !!c.back;
  // is there room at lateral position o? k scales the space left in front of the people we would move in on
  const busy = (o, k = 1) => { for (const q of all) { const W = (q.w + me) / 2 + .4, half = (q.len + LEN) / 2; if (abs(q.d - o) >= W && abs(q.d + q.vd * .8 - o) >= W) continue; const ds = q.s - c.s; if (ds <= 0 ? -ds < half + 1.5 + (max(0, q.v) * M.back + max(0, q.v - v) * 2.2) * k : ds < half + 3 + max(0, v * v - q.v * q.v) / (2 * B) * (wild && !q.car ? 0.5 : 1) + v * M.head * .5) return true; } return false; };
  const oncoming = t => { const m = floor((v + 26) * t / 10); for (const q of G.cars) if (q !== c && q.d > 0 && q.v.vf < 0 && q.s > c.s && q.s < c.s + m * 10) return true; for (const q of T) if (q.eb && !q.dead) { const ds = G.route.eb.oi[clamp(floor(q.s / 10), 0, G.route.eb.n - 1)] * 10 - c.s; if (ds > -8 && ds < (v + q.v) * t) return true; } return false; };
  const meet = () => { let t = 99; for (const q of G.cars) if (q !== c && q.d > 0 && q.v.vf < 0 && q.s > c.s) t = min(t, (q.s - c.s) / max(5, v - q.v.vf)); for (const q of T) if (q.eb && !q.dead) { const ds = G.route.eb.oi[clamp(floor(q.s / 10), 0, G.route.eb.n - 1)] * 10 - c.s - (q.len + LEN) / 2; if (ds > -q.len - LEN) t = min(t, max(0, ds) / max(5, v + q.v)); } return t; };
  const two = cw.share[ii] && (n === 1 || wild), solo = two && n === 1, over = cw.hl[ii] + cw.ct[ii] + cw.ow[ii] / max(1, Math.round(cw.ow[ii] / 3.6576)) / 2, left = laneOff(cw, ii, n - 1); if (c.base === undefined) c.base = D.lane; D.cap = cap; D.line = null;
  if (c.dodge) { c.dodge.t -= .1; if (c.s > c.dodge.s + 9 || c.dodge.t < 0 || oncoming(2)) c.dodge = null; else { D.lane = c.dodge.d; D.cap = min(cap, 9); return; } }
  if (c.opp && !two) { c.opp = 0; c.base = laneOff(cw, ii, n - 1); }
  if (c.opp) { // out in the oncoming lane: back in once there is room, or drop in behind if something is coming
    const home = left, tm = meet(); let X = c.tgt; c.optT = (c.optT || 0) + .1;
    if (X && X.o.s < c.s - 2) { X = null; if (tm > 9) for (const q of all) if (q.s > c.s && q.s - c.s < 25 + v * 1.6 && q.d < cw.hl[ii] && q.v < want - 2.5 && (!X || q.s < X.o.s)) X = { o: q.o }; c.tgt = X; if (X) c.optT = 0; } // past one: carry on past the next while the road ahead is clear
    if (!X && !c.quit && tm < 6) c.quit = 1; // past, but still nowhere to go back in: make a gap
    const xv = X ? X.o.v?.vf ?? X.o.v : 0, xl = X ? (X.o.len || 4.8) / 2 + LEN / 2 : 0, left_ = X ? (X.o.s - c.s + xl + 3) / max(.6, max(v, min(want, v + pull(c))) - xv) : 0; // time still needed to get by
    if (X && !c.quit && (tm < left_ + 2.2 || c.optT > 14 || X.o.s - c.s > 45 || X.o.dead || X.o.b || !cw.share[min(cw.n - 1, ii + 6)])) c.quit = 1; // not going to make it: give it up early, while there is still room to drop back in
    if ((!X || c.quit) && !busy(home, tm < 5 ? .1 : tm < 7 ? .4 : 1)) { c.opp = 0; c.quit = 0; c.tgt = null; c.base = D.lane = home; c.lt = wild ? .8 : 2; D.rate = tm < 5 || D.tight ? 3 : 2; if (X) D.cap = min(cap, max(3, xv)); } else { D.lane = over; if (c.quit) { let b = 1e9; for (const q of all) if (q.d < cw.hl[ii] && abs(q.s - c.s) < (q.len + LEN) / 2 + 14) b = min(b, max(0, q.v)); D.cap = min(cap, max(2, (b < 1e9 ? b : v) - (tm < 5 ? 9 : 5))); D.hard = 1; } } return; }
  // the next racer up the road in our lane, close enough to have a go at
  let prey = null; for (const q of all) if (q.car && q.s > c.s && q.s - c.s < 12 + v * M.chase && abs(q.d - c.d) < 2.4 && (!prey || q.s < prey.s)) prey = q;
  if (two && c.lt < 0 && (block || prey) && (n === 1 || abs(c.base - left) < 1)) { // worth pulling out? Work out how long the pass takes from the speed we could carry and the power we have over them
    const t = block && lead ? lead : prey, len = t.s - c.s + (t.len + LEN) / 2 + 4 + max(0, t.v) * M.back; let ok = c.wait > 3, run = 1; if (!ok) for (let k = 0; k * 10 < 20 + v * 1.5; k++) if (abs(cw.K[min(cw.n - 1, ii + k)]) > 1 / 45) { run = 0; break; } /* not into a hairpin */ if (!ok) for (let k = 0; k * 10 < M.zone; k++) if (!cw.pf[min(cw.n - 1, ii + k)]) { run = 0; break; }
    let T = 6; if (!ok && run) { const acc = t.c ? max(.12, pull(c) - pull(t.c) * (t.c.nerve?.k < 1 ? .3 : 1)) : pull(c) * .8; let x = 0, u = v, tt = 0; for (; tt < 11 && x < len; tt += .5) { const top = D.plan.at(c.s + v * tt) * skill, his = t.c?.drv && t.c.drv.cap > t.v + 6 ? min(t.v + tt * pull(t.c) * .8, t.c.drv.plan.at(t.s + t.v * tt) * (t.c.drv.o.skill || 1) * (t.c.drv.form || 1)) : t.v; u = min(top, u + acc * .5 + (t.c ? max(0, his - t.v) * .1 : 0)); x += (u - his) * .5; } T = tt; ok = x >= len; }
    if (run && ok && !busy(over) && !oncoming(clamp(T + M.spare, 5, 12))) { c.opp = 1; c.tgt = { o: t.o }; c.optT = 0; c.quit = 0; D.lane = over; D.rate = 2.6; return; } if (!prey && !wild) c.lt = .3; }
  // how fast each lane lets us go from here; change only for one that is clearly quicker
  const flow = o => { let s = want, tail = 0; for (const q of all) { const g = q.s - c.s - (q.len + LEN) / 2; if (g < -1 || g > 40 + v * 3 || abs(q.d - o) > (q.w + me) / 2 + .4) continue; s = min(s, max(0, q.v) + max(0, g - 8) * .12); if (q.car) tail = max(tail, 1 - g / (10 + v * M.chase)); } return s - M.urge * tail; };
  if ((block || prey) && c.lt < 0) { const here = flow(c.base); let best = here + (prey ? min(1.2, M.urge * .3) : 1.5); for (let k = n - 1; k >= 0; k--) { const o = laneOff(cw, ii, k); if (abs(o - c.base) < 1 || abs(o - c.base) > 4.5) continue; const f = flow(o); if (f > best && !busy(o)) { best = f; c.base = o; c.lt = M.wait; } }
    // every lane shut and a full-width shoulder with nothing on it: down the shoulder, as long as it stays wide
    if (wild && block && n > 1 && cap < want - 5 && !c.sh && abs(c.base - laneOff(cw, ii, 0)) < 1) { let w = 1; for (let k = 0; k < 14 && w; k++) { const q = min(cw.n - 1, ii + k); if (cw.R[q] - cw.hr[q] < 2.6 || cw.lanes[q] !== n) w = 0; } if (w && !busy(-cw.hr[ii] - 1.45)) c.sh = 1; } }
  if (c.sh) { const o = -cw.hr[ii] - 1.45, q = min(cw.n - 1, ii + 6), home = laneOff(cw, ii, 0), shut = cw.R[q] - cw.hr[q] < 2.6 || cw.lanes[q] !== n; if (!busy(home, shut ? .15 : 1)) { c.sh = 0; c.base = home; c.lt = 1; } else if (n > 1) { D.lane = o; if (shut) D.cap = min(cap, max(3, v - 6)); return; } else c.sh = 0; }
  // stopped behind someone parked across the lanes: ease round on whatever pavement is free
  if (c.wait > 4 && lead) for (const o of [lead.d - 2.8, lead.d + 2.8].sort((x, y) => abs(x - c.d) - abs(y - c.d))) if (o > -cw.R[ii] + 1.05 && o < cw.L[ii] - 1.05 && !busy(o, .2) && !(cw.share[ii] && o > cw.hl[ii] - .9 && oncoming(6))) { c.dodge = { d: o, s: lead.s, t: 30 }; break; }
  let bo = c.base, bd = 1e9; for (let k = 0; k < n; k++) { const o = laneOff(cw, ii, k); if (abs(o - c.base) < bd) { bd = abs(o - c.base); bo = o; } } c.base = bo;
  // someone alongside and drifting this way: move over if there is pavement, and let them go first unless we are clearly ahead
  let lane = bo; D.dart = 0; for (const q of all) { const ds = q.s - c.s, reach = (q.len + LEN) / 2 + 1; if (abs(ds) > reach) continue; const qd = min(abs(q.d - c.d), abs(q.d + q.vd * .7 - c.d)) === abs(q.d - c.d) ? q.d : q.d + q.vd * .7, S = M.side + (q.w + me - 3.7) / 2, sg = sign(c.d - q.d) || 1; if (abs(c.d - qd) < S || (c.d - q.d) * (c.d - qd) < 0 || abs(lane - qd) < S) { const t = clamp(qd + sg * S, -cw.R[ii] + 1.05, (cw.share[ii] ? cw.hl[ii] : cw.L[ii]) - 1.05); if (sg > 0 ? t > lane : t < lane) lane = t; D.rate = 2.6; D.dart = 1; if (q.car && ds > -2.5 && abs(c.d - qd) < S - .25 && q.v > 3) D.cap = min(D.cap, max(0, q.v - 2.5)); } }
  D.lane = lane;
  // clear road: a flat-out driver uses all of it, cutting across the lanes from the outside of one bend to the inside of the next
  if (wild && lane === bo && D.plan.v.length > 8 && !all.some(q => q.s - c.s > -14 - max(0, q.v - v) * 3 && q.s - c.s < 25 + max(0, v - q.v) * 4 + v * .4)) { const R = lines(cw, D.plan), W = D.own ||= { own: paced(R.own, D), all: R.all && paced(R.all, D) }; D.line = W.all && !oncoming(8.5) ? W.all : W.own; D.lane = D.line.d(c.s); let b2 = 1e9; for (let k = 0; k < n; k++) { const o = laneOff(cw, ii, k); if (abs(o - D.lane) < b2) { b2 = abs(o - D.lane); c.base = o; } } }
}
