// How rival drivers behave around everyone else: they brake in time, wait for a real gap to pass, leave room before moving back in, and give way sideways.
import { laneOff } from './traffic.js';
const { abs, min, max, sqrt, floor, sign } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// head: following time (s). b: braking they count on (m/s2). back: seconds of road left in front of someone before cutting in. side: room kept alongside, centre to centre (m).
export const MANNERS = { easy: { head: 1.0, b: 4.5, back: 1.0, side: 2.9 }, quick: { head: .65, b: 5.5, back: .6, side: 2.65 }, fast: { head: .3, b: 7, back: .22, side: 2.2 } };
export function avoid(c, G) {
  const D = c.drv, cw = G.cw, M = MANNERS[G.cfg?.level] || MANNERS.quick, grip = [1, .78, .32][G.cfg?.wet || 0], B = M.b * grip, v = max(0, c.v.vf), LEN = c.v.s.car.dims[0], me = c.v.s.car.dims[1], ii = c.lc.i ?? 0, n = cw.lanes[ii], T = G.traffic ? G.traffic.c : [], want = D.plan.at(c.s + v * .25) * (D.o.skill || 1);
  // everyone going our way: where they are, and where they will be across the road in most of a second
  const all = []; for (const q of G.cars) if (q !== c) { const h = cw.H[q.lc.i ?? ii], vd = -q.v.v[0] * Math.cos(h) - q.v.v[2] * Math.sin(h); all.push({ s: q.s, d: q.d, vd: abs(vd) > .25 ? clamp(vd, -4, 4) : 0, v: q.v.vf, len: q.v.s.car.dims[0], w: q.v.s.car.dims[1], car: 1 }); } for (const t of T) if (!t.eb && !t.dead) all.push({ s: t.s, d: t.d, vd: 0, v: t.v, len: t.len, w: t.w, car: 0 });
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
  const busy = (o, k = 1) => { for (const q of all) { const W = (q.w + me) / 2 + .4, half = (q.len + LEN) / 2; if (abs(q.d - o) >= W && abs(q.d + q.vd * .8 - o) >= W) continue; const ds = q.s - c.s; if (ds <= 0 ? -ds < half + 1.5 + (max(0, q.v) * M.back + max(0, q.v - v) * 2.2) * k : ds < half + 3 + max(0, v * v - q.v * q.v) / (2 * B) + v * M.head * .5) return true; } return false; };
  const oncoming = t => { const m = floor((v + 26) * t / 10); for (const q of G.cars) if (q !== c && q.d > 0 && q.v.vf < 0 && q.s > c.s && q.s < c.s + m * 10) return true; for (const q of T) if (q.eb && !q.dead) { const ds = G.route.eb.oi[clamp(floor(q.s / 10), 0, G.route.eb.n - 1)] * 10 - c.s; if (ds > -8 && ds < (v + q.v) * t) return true; } return false; };
  const two = cw.share[ii] && n === 1, over = cw.hl[ii] + cw.ct[ii] + cw.ow[ii] / max(1, Math.round(cw.ow[ii] / 3.6576)) / 2; if (c.base === undefined) c.base = D.lane; D.cap = cap;
  if (c.dodge) { c.dodge.t -= .1; if (c.s > c.dodge.s + 9 || c.dodge.t < 0 || oncoming(2)) c.dodge = null; else { D.lane = c.dodge.d; D.cap = min(cap, 9); return; } }
  if (c.opp && !two) { c.opp = 0; c.base = laneOff(cw, ii, 0); }
  if (c.opp) { // out in the oncoming lane: back in once there is room, or drop in behind if something is coming
    const home = laneOff(cw, ii, 0), near = oncoming(4); if (!busy(home, near ? .15 : 1)) { c.opp = 0; c.base = D.lane = home; c.lt = 3; D.rate = near || D.tight ? 2.6 : 1.3; } else { if (near) D.cap = min(cap, max(3, v - 6)); D.lane = over; } return; }
  if (two && block && c.lt < 0) { let run = 1; if (c.wait < 3) for (let k = 0; k < 12; k++) if (!cw.pf[min(cw.n - 1, ii + k)]) { run = 0; break; } if (run && !busy(over) && !oncoming(c.wait < 3 ? 8 : 6)) { c.opp = 1; D.lane = over; return; } c.lt = .4; }
  // how fast each lane lets us go from here; change only for one that is clearly quicker
  const flow = o => { let s = want; for (const q of all) { const g = q.s - c.s - (q.len + LEN) / 2; if (g < -1 || g > 40 + v * 3 || abs(q.d - o) > (q.w + me) / 2 + .4) continue; s = min(s, max(0, q.v) + max(0, g - 8) * .12); } return s; };
  if (block && c.lt < 0) { const here = flow(c.base); let best = here + 1.5; for (let k = n - 1; k >= 0; k--) { const o = laneOff(cw, ii, k); if (abs(o - c.base) < 1 || abs(o - c.base) > 4.5) continue; const f = flow(o); if (f > best && !busy(o)) { best = f; c.base = o; c.lt = 2; } } }
  // stopped behind someone parked across the lanes: ease round on whatever pavement is free
  if (c.wait > 4 && lead) for (const o of [lead.d - 2.8, lead.d + 2.8].sort((x, y) => abs(x - c.d) - abs(y - c.d))) if (o > -cw.R[ii] + 1.05 && o < cw.L[ii] - 1.05 && !busy(o, .2) && !(two && o > cw.hl[ii] - .9 && oncoming(6))) { c.dodge = { d: o, s: lead.s, t: 30 }; break; }
  let bo = c.base, bd = 1e9; for (let k = 0; k < n; k++) { const o = laneOff(cw, ii, k); if (abs(o - c.base) < bd) { bd = abs(o - c.base); bo = o; } } c.base = bo;
  // someone alongside and drifting this way: move over if there is pavement, and let them go first unless we are clearly ahead
  let lane = bo; for (const q of all) { const ds = q.s - c.s, reach = (q.len + LEN) / 2 + 1; if (abs(ds) > reach) continue; const qd = min(abs(q.d - c.d), abs(q.d + q.vd * .7 - c.d)) === abs(q.d - c.d) ? q.d : q.d + q.vd * .7, S = M.side + (q.w + me - 3.7) / 2, sg = sign(c.d - q.d) || 1; if (abs(c.d - qd) < S || (c.d - q.d) * (c.d - qd) < 0 || abs(lane - qd) < S) { const t = clamp(qd + sg * S, -cw.R[ii] + 1.05, (two ? cw.hl[ii] : cw.L[ii]) - 1.05); if (sg > 0 ? t > lane : t < lane) lane = t; D.rate = 2.6; if (q.car && ds > -2.5 && abs(c.d - qd) < S - .25 && q.v > 3) D.cap = min(D.cap, max(0, q.v - 2.5)); } }
  D.lane = lane;
}
