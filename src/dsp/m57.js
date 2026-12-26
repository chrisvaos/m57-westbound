// Live M57 engine synthesis, sample by sample. Used by the audio worklet in the game and by test/sound.mjs offline.
// Every cylinder fires in order (1-5-3-6-2-4, one every 120 degrees of crank). Each firing makes:
//   - the pilot and main injection knock, a sharp pressure rise that rings the block (the diesel clatter)
//   - a slower torque pulse through the structure (the growl)
//   - a blow-down pulse into the exhaust, smoothed by the turbines, particulate filter and pipe
// The turbochargers run on the shaft speed the engine model computes, small one first, then the large one.
const { PI, sin, cos, exp, sqrt, max, min, abs, tanh, floor } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const PARAMS = { rpm: 700, load: 0, fuel: 0.1, pr: 1, mdot: .02, ts: 0, cold: 0, exh: 0, big: 1, two: 1, inside: 0, pedal: 0, on: 1, gas: 0, sc: 0 };
class Res { // two-pole resonator, unity peak gain
  constructor(f, bw, sr) { const r = exp(-PI * bw / sr); this.a = 2 * r * cos(2 * PI * f / sr); this.b = -r * r; this.g = (1 - r * r) * sin(2 * PI * f / sr); this.y = this.z = 0; }
  run(x) { const y = this.g * x + this.a * this.y + this.b * this.z; this.z = this.y; this.y = y; return y; }
}
class Svf { constructor() { this.l = this.b = 0; } run(x, f, q) { const h = x - this.l - q * this.b; this.b += f * h; this.l += f * this.b; return this.b; } }
export class M57 {
  constructor(sr) {
    this.sr = sr; this.p = { ...PARAMS }; this.q = { ...PARAMS }; this.ph = 0; this.k = 0; this.seed = 12345; this.t = 0;
    this.block = [[690, 150], [1120, 210], [1560, 260], [2050, 320], [2680, 380], [3420, 480], [4600, 700], [6500, 900]].map(([f, b]) => new Res(f, b, sr));
    this.w = [.85, 1, 1.05, .95, .80, .60, .34, .17]; this.cw = Array.from({ length: 6 }, () => this.w.map(v => v * (.72 + this.rnd() * .56)));   // each cylinder sits somewhere else on the block
    this.amp = [1, .88, 1.10, .93, 1.07, .86]; this.jit = [0, .9, -.7, .5, -.9, .7]; this.drift = 0; this.rj = 0; this.lz = this.lz2 = 0;
    // Exhaust: cylinders 1-3 and 4-6 feed the turbine through separate branches of different length, so alternate firings differ. That puts energy at one and a half times engine speed, below the firing note: the rumble of a straight six.
    this.bank = [1.16, .80, 1.12, .84, 1.20, .78]; this.late = [0, 7, 0, 7, 0, 7]; this.exr = [new Res(39, 22, sr), new Res(62, 30, sr), new Res(92, 36, sr), new Res(138, 60, sr), new Res(212, 95, sr)]; this.cab = [new Res(48, 20, sr), new Res(74, 24, sr), new Res(108, 30, sr)]; this.body = [new Res(96, 60, sr), new Res(168, 80, sr), new Res(290, 120, sr), new Res(455, 170, sr), new Res(760, 260, sr)];
    this.kn = []; this.to = []; this.ex = []; this.pipe = new Float32Array(4096); this.pi = 0; this.lp = this.lq = this.l3 = this.l4 = 0; this.hp = this.hx = 0; this.t1 = this.t2 = 0; this.wh = new Svf(); this.wn = new Svf(); this.ws = new Svf(); this.fl = { e: 0, t: 9 }; this.lastP = 0; this.pk = 1; this.o1 = this.o2 = 0; this.dc = 0; this.dx = 0; this.sh1 = this.sh2 = 0; this.jn = 0; this.sup = 0; this.mech = new Svf();
  }
  rnd() { let t = this.seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  set(o) { const was = this.q.pedal; Object.assign(this.q, o); if (was > .35 && this.q.pedal < .12) this.arm = 1; if (this.arm && this.q.pedal < .12 && this.p.pr > 1.45) { this.fl = { e: clamp((this.p.pr - 1.3) / 1.3, .15, 1.2) * this.q.big, t: 0, f: 13 + 9 * this.p.ts }; this.arm = 0; } if (this.q.pedal > .3) this.arm = 0; }
  // one firing event
  fire(c) {
    const p = this.p, burn = p.fuel > .004 ? 1 : 0, v = this.amp[c] * (1 + (this.rnd() + this.rnd() - 1) * (.30 - .10 * p.load) + this.drift), idle = 1 - sst(900, 2600, p.rpm);
    if (burn) { // premixed burn is sharp when the engine is cold, idling or lightly loaded; at full load it is a longer, heavier push
      const hard = (this.q.gas ? .10 : 1) * (.46 + .40 * idle + .55 * p.cold + .85 * p.load) * v * (1 + .12 * (p.rpm / 4000)), wid = .00016 + .00004 * p.load; const pil = 19 / 6 / max(p.rpm, 300);
      this.kn.push({ t: -.0002, w: wid * .8, a: hard * (.30 + .12 * p.cold), c }); this.kn.push({ t: -.0002 - pil, w: wid * (1 + .25 * this.rnd()), a: hard, c }); if (p.load > .35) this.kn.push({ t: -.0002 - pil * 2.1, w: wid * 2, a: hard * .25, c }); }
    this.to.push({ t: 0, a: v * (burn ? .16 + .60 * p.load : .13) }); this.ex.push({ t: -((130 + this.late[c]) / 6 / max(p.rpm, 300)), a: v * (this.q.gas ? 1 + (this.bank[c] - 1) * .4 : this.bank[c]) * (burn ? .26 + .62 * p.load : .18), w: .85 + .3 * this.rnd() }); this.rj = (this.rnd() + this.rnd() - 1) * 1.6; this.drift += (this.rnd() - .5) * .05 - this.drift * .08;
  }
  run(L, R, n) {
    const sr = this.sr, dt = 1 / sr, q = this.q, p = this.p, a = 1 - exp(-n / sr / .018); for (const k in q) p[k] += (q[k] - p[k]) * a;
    const rpm = max(p.rpm, 200), dph = rpm / 60 * 360 * dt, deg = 1 / (rpm * 6), rise = 14 * deg, dec = 34 * deg, on = p.on;
    // exhaust path: turbines and filter take the edge off, a freer pipe lets it through
    const gas = q.gas > 0, step = q.gas === 4 ? 180 : 120, ncyl = q.gas || 6, fEx = (gas ? 330 : 230) + (gas ? 700 : 260) * p.load + 900 * p.exh * (.35 + .65 * p.load), kEx = 1 - exp(-2 * PI * fEx * dt), kIn = 1 - exp(-2 * PI * (p.inside > .5 ? 780 : 9000) * dt), del = floor(sr * 9.2 / (420 + 160 * p.load)) & 4095, fb = -.34 - .18 * p.exh;
    // turbo shafts: small (KP39 class, about 210,000 rpm flat out) hands over to large (K26 class, about 130,000 rpm)
    const hand = p.two > .5 ? sst(1900, 3300, rpm) : 0, sc = 1 / sqrt(max(.5, p.big)), s1 = gas ? rpm * .30 : p.two > .5 ? 3450 * sc * (.16 + .84 * p.ts) * (1 - .45 * hand) : 2950 * sc * (.14 + .86 * p.ts), s2 = 2150 * sc * (.10 + .90 * p.ts) * (.45 + .55 * hand);
    const flow = clamp(p.mdot / .26, 0, 1.6), spin = p.ts * p.ts, a1 = gas ? (q.sc ? .05 * (.25 + .75 * p.load) * rpm / 5000 : 0) : (p.two > .5 ? .085 * (1 - .8 * hand) : .090) * spin * (.45 + .55 * flow) * (.8 + .5 * p.big), a2 = !gas && p.two > .5 ? .095 * hand * spin * (.5 + .5 * flow) * (.8 + .5 * p.big) : 0, wNoise = .34 * flow * (.25 + .75 * clamp(p.pr - 1, 0, 2)) * (.75 + .35 * p.big), wf = 2 * sin(PI * min(.16, (700 + 1500 * p.ts + 500 * flow) / sr)), f1 = 2 * sin(PI * min(.16, s1 / sr)), f2 = 2 * sin(PI * min(.16, s2 / sr));
    for (let i = 0; i < n; i++) {
      this.ph += dph; const th = step + this.jit[this.k] * (1.2 - p.load) + this.rj; if (this.ph >= th) { this.ph -= th; this.k = (this.k + 1) % ncyl; if (on > .3) this.fire(this.k); }
      // injection knock into the block modes
      let y = 0; const nz = this.rnd() * 2 - 1; for (let m = 0; m < 8; m++) this.sum = 0; let ek = 0, cyl = this.k; for (let j = this.kn.length - 1; j >= 0; j--) { const e = this.kn[j]; e.t += dt; if (e.t > e.w * 5 + .0012) { this.kn.splice(j, 1); continue; } if (e.t < 0) continue; const u = e.t / e.w; ek += e.a * (u < 2 ? sin(PI * u) * 1.5 : 0) + e.a * .22 * nz * exp(-e.t / .0007); cyl = e.c; }
      const W = this.cw[cyl]; for (let m = 0; m < 8; m++) y += this.block[m].run(ek * W[m]);
      // torque pulses: growl through the structure
      let tq = 0; for (let j = this.to.length - 1; j >= 0; j--) { const e = this.to[j]; e.t += dt; if (e.t > 7 * dec) { this.to.splice(j, 1); continue; } tq += e.a * (e.t < rise ? sin(PI / 2 * e.t / rise) : exp(-(e.t - rise) / dec)); }
      this.dc += (tq - this.dc) * .0006; const tb = tq - this.dc, bd = this.body[0].run(tb) * 1.1 + this.body[1].run(tb) * .9 + this.body[2].run(tb) * 1.1 + this.body[3].run(tb) * 1.5 + this.body[4].run(tb) * 1.7 + tb * .25;
      // exhaust
      let ex = 0; for (let j = this.ex.length - 1; j >= 0; j--) { const e = this.ex[j]; e.t += dt; if (e.t > 9 * dec) { this.ex.splice(j, 1); continue; } if (e.t < 0) continue; const r2 = rise * .7; ex += e.a * (e.t < r2 ? e.t / r2 : exp(-(e.t - r2) / (dec * 1.25 * e.w)) * (1 + .3 * cos((e.t - r2) / dec * 3))); }
      this.lz += (nz - this.lz) * .045; this.lz2 += (this.lz - this.lz2) * .045; ex *= 1 + nz * (.05 + .22 * p.exh) * flow + this.lz2 * (1.1 + 1.2 * flow); // gas turbulence, so no two pulses are alike
      this.dx += (ex - this.dx) * .0006; let x = ex - this.dx; x += this.pipe[(this.pi - del + 4096) & 4095] * fb; this.lp += (x - this.lp) * kEx; this.lq += (this.lp - this.lq) * kEx; this.pipe[this.pi] = this.lq; this.pi = (this.pi + 1) & 4095; const xo = this.lq * (1.5 + 1.5 * p.exh) + (this.lp - this.lq) * (.5 + 1.8 * p.exh);
      // pipe and silencer resonances carry the low rumble; inside, the cabin booms around 75 to 110 Hz, which is the drone at cruising revs
      const E = this.exr, deep = E[0].run(x) * 1.5 + E[1].run(x) * 1.7 + E[2].run(x) * 1.5 + E[3].run(x) * 1.1 + E[4].run(x) * .7, cb = this.cab[0].run(xo + deep * .5) * 1.0 + this.cab[1].run(xo + deep * .5) * 1.3 + this.cab[2].run(xo + deep * .5) * 1.4, rum = (deep * (.42 + .16 * p.load + .22 * p.exh) * (1 - .45 * p.inside) + cb * .40 * p.inside) * (.45 + .55 * sst(650, 1500, rpm));
      // turbo: shaft whistle, a rough halo around it, and the rush of air through the compressor
      this.jn += ((this.rnd() * 2 - 1) - this.jn) * .002; const wob = 1 + this.jn * .05; this.o1 = (this.o1 + s1 * wob * dt) % 1; this.o2 = (this.o2 + s2 * wob * dt) % 1; const n2 = this.rnd() * 2 - 1;
      const wh = a1 * (sin(2 * PI * this.o1) + .18 * sin(4 * PI * this.o1)) + a2 * (sin(2 * PI * this.o2) + .22 * sin(4 * PI * this.o2)) + this.wh.run(n2, f1, .10) * a1 * .8 + this.ws.run(n2, f2, .10) * a2 * .8, pls = .72 + .28 * sin(this.ph / 120 * 2 * PI); let air = this.wn.run(nz, wf, .85) * wNoise * pls;
      // lift-off: the column of boost has nowhere to go, so it sighs back through the wheel with a short flutter
      const F = this.fl; if (F.t < 1.1) { F.t += dt; const en = F.e * (1 - exp(-F.t / .015)) * exp(-F.t / .26), am = .5 + .5 * sin(2 * PI * F.f * F.t * (1 - .15 * F.t)); air += this.mech.run(n2, 2 * sin(PI * min(.16, (520 + 2100 * exp(-F.t / .22)) / sr)), .55) * en * 1.0 * (.35 + .65 * am * am); }
      // chain, pump and valve gear: quiet tick bed that follows revs
      const mech = nz * .022 * (rpm / 4000) * (.6 + .4 * abs(sin(this.ph / 120 * PI)));
      const inn = p.inside, kn = y * .74 * (1 - .25 * p.exh), out = kn * (1 - .72 * inn) + bd * (.34 + .02 * p.load) * (1 + .15 * inn) + xo * (.24 + .06 * p.load + .20 * p.exh) * (1 - .35 * inn) + rum + (wh + air) * (1 - .45 * inn) + mech;
      this.l3 += (out - this.l3) * kIn; this.l4 += (this.l3 - this.l4) * (inn > .5 ? kIn : 1); this.hp += (this.l4 - this.hp) * .0022; const o = tanh((this.l4 - this.hp) * (1.05 + .1 * p.load)) * .78 * on; L[i] = o; if (R) R[i] = o; this.t += dt;
    }
  }
}
