// 14-DOF vehicle: 6 body + 4 suspension + 4 wheel-spin, plus engine, converter/clutch, gearbox and shaft states.
// World axes: X east, Y up, Z south. Body axes: x right, y up, z back (forward = -z). 1 ms fixed step.
import { atmosphere } from './atmosphere.js';
import { Engine } from './engine.js';
import { makeTyre, TYRE_MODELS, tyreThermal, tempGrip } from './tires.js';
const { PI, abs, sqrt, min, max, hypot, sin, cos, tan, atan, atan2, sign, pow, exp, floor } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, G = 9.80665;
export const DT = 0.001;

export class Vehicle {
  // road(x, z, cache, y) fills cache {h, nx, ny, nz, mu, rough, roll, soft, wet}
  constructor(spec, road, opt = {}) {
    this.s = spec; this.road = road; this.model = TYRE_MODELS[opt.model || 'mf']; this.T0 = opt.T0 ?? 15; this.wet = opt.wet || 0;
    this.aids = { abs: true, dsc: 'on', auto: true, ...(opt.aids || {}) };
    const c = spec.car, m = this.m = spec.mass; this.eng = new Engine(spec.E); this.atm = atmosphere(0, this.T0);
    this.a = c.wb * (1 - c.wf); this.b = c.wb * c.wf; this.h = spec.h; this.mu_ = [42, 42, 44, 44].map(x => x * (spec.suv ? 1.3 : 1)); this.ms = m - this.mu_.reduce((p, q) => p + q);
    this.swMax = c.steer * atan(c.wb / (sqrt(pow(c.turn / 2, 2) - c.wb * c.wb) - c.tf / 2 - c.tyF[0] / 2000));   // handwheel rad at full lock, from the published kerb-to-kerb turning circle
    const cw = c.dims[1]; this.Ix = m * (0.50 * c.wb * 0.5 + 0.63) * 1.22 * 0 + 0.93 * m * this.a * this.b; this.Iy = m * this.a * this.b * 0.99; this.Iz = m * pow(0.31 * cw, 2) * (spec.suv ? 1.12 : 1);
    const mk = (d) => makeTyre({ ...spec.ty, w: d[0], ar: d[1], rim: d[2], muX: spec.ty.muX * (1 + (d[0] - 225) * 0.0005), muY: spec.ty.muY * (1 + (d[0] - 225) * 0.0005), cy: spec.ty.cy * (1 + (d[0] - 225) * 0.0022 - (d[1] - 45) * 0.007), Fz0: 4200 + (d[0] - 225) * 14 + (spec.suv ? 700 : 0) });
    const tf = mk(c.tyF), tr = mk(c.tyR); this.ty = [tf, tf, tr, tr];
    this.W = []; const Fzf = m * G * this.b / c.wb / 2, Fzr = m * G * this.a / c.wb / 2, t = spec.tune;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, side = i % 2 ? 1 : -1, ty = this.ty[i], Fz = front ? Fzf : Fzr, Fs0 = Fz - this.mu_[i] * G, msc = Fs0 / G, k = pow(2 * PI * spec.fHz[front ? 0 : 1], 2) * msc * t.springs;
      const cc = 2 * spec.zeta * sqrt(k * msc) * t.dampers;
      this.W.push({ i, front, side, x: side * (front ? c.tf : c.tr) / 2, z: front ? -this.a : this.b, yw: -(this.h - (ty.R - Fz / ty.kz)), Fs0, k, cb: cc * 0.72, cr: cc * 1.45,
        karb: (front ? 1.05 * t.arbF : 0.55 * t.arbR) * (spec.fHz[0] / 1.2) * 15000 * (m / 1700), camS: (front ? t.camberF : t.camberR) * PI / 180, hrc: front ? 0.07 : 0.12, tanP: front ? 0.10 : 0.16,
        s: 0, sd: 0, w: 0, ang: 0, kx: 0, ky: 0, Fz, fx: 0, fy: 0, mz: 0, Ts: 35 + this.T0 * 0.3, Tc: 35 + this.T0 * 0.3, pm: 1, Tdisc: 60, st: { zx: 0, zy: 0, Ts: 0, Tc: 0 }, road: { h: 0, nx: 0, ny: 1, nz: 0, mu: 1, rough: 0, roll: 0, soft: 0, kind: 0 }, sat: 0, vs: 0, Iw: (front ? 1.15 : 1.25) * (spec.suv ? 1.5 : 1), steer: 0, load: Fz, tb: 0 });
      const w = this.W[i]; w.st.Ts = w.Ts; w.st.Tc = w.Tc;
    }
    // rear bump-stops / brakes. Full pedal ~ 1.35 g worth of torque at OE capacity
    this.Tb = m * G * 1.45 * tf.R * spec.brake.cap; this.o = { fx: 0, fy: 0, mz: 0, sat: 0 };
    this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.w = [0, 0, 0]; this.R = new Float64Array(9); this.acc = [0, 0, 0];
    this.we = spec.E.idle * PI / 30; this.wt = 0; this.wo = 0; this.phiR = 0; this.phiF = 0; this.gear = 1; this.target = 1; this.shiftT = -1; this.gearT = 0; this.lock = 0; this.time = 0; this.n = 0; this.mode = 'D'; this.tq = 1; this.pedal = 0; this.brk = 0; this.sw = 0; this.yawI = 0; this.dscOn = 0; this.absOn = 0; this.tcOn = 0; this.aF = 0; this.gx = 0; this.gy = 0; this.odo = 0; this.damage = 0; this.hull = 0; this.gbHeat = 85; this.slipLU = 0; this.tcut = 1; this.wfP = 0; this.vwind = 0; this.brakePress = 0; this.hold = 0;
    this.buildHull(); this.place(0, 0, 0, 0);
  }
  place(x, y, z, yaw, v = 0, pitch = 0) {   // yaw: heading angle, 0 = -Z (north), positive = clockwise (east)
    this.p = [x, y + this.h, z]; const cy = cos(-yaw / 2), sy = sin(-yaw / 2), cp_ = cos(pitch / 2), sp = sin(pitch / 2); this.q = [cy * sp, sy * cp_, -sy * sp, cy * cp_]; this.basis();
    const R = this.R; this.v = [-R[2] * v, -R[5] * v, -R[8] * v]; this.w = [0, 0, 0]; this.vf = v; this.vr = 0; const c = this.s.car;
    for (const w of this.W) { w.w = v / this.ty[w.i].Re; w.kx = w.ky = w.s = w.sd = 0; w.st.zx = w.st.zy = 0; w.pm = 1; w.dp = undefined; }
    this.P1 = c.drive === 'fwd' || c.prim === 'f' ? 0 : 2; this.wo = v / this.ty[this.P1].Re * c.fd; this.phiR = this.phiF = 0; this.gear = 1; if (v > 1) { let g = 1; while (g < c.gears.length && this.wo * c.gears[g - 1] * 30 / PI > (v > 20 ? 2300 : 2600)) g++; this.gear = g; } this.target = this.gear;
    this.wt = this.wo * c.gears[this.gear - 1]; this.we = max(this.s.E.idle * PI / 30, this.wt); this.shiftT = -1; this.gearT = 1;
  }
  // Collision hull: points on the floor, bumpers, flanks, wheels' outer faces and roof, in body axes about the CM.
  buildHull() {
    const c = this.s.car, [L, W, H] = c.dims, foh = 0.44 * (L - c.wb), zf = -(this.a + foh), zr = zf + L, gc = this.s.suv ? 0.21 : 0.145, P = this.H = []; this.span = [zf, zr];
    const add = (x, y, z, soft) => { for (const q of [-1, 1]) P.push({ b: [q * x, y - this.h, z], soft: soft || 0, g: null }); };
    add(W * .40, gc, -this.a + .55); add(W * .40, gc, this.b - .55); add(W * .40, gc + .05, zf + .10); add(W * .40, gc + .07, zr - .10); add(W * .36, H * .47, zf + .04); add(W * .38, H * .56, zr - .05);
    add(W * .5, H * .42, zf + .55); add(W * .5, H * .48, 0); add(W * .5, H * .48, zr - .55); add(W * .5, .33, -this.a); add(W * .5, .33, this.b);
    add(W * .33, H - .04, -this.a + 1.45); add(W * .335, H - .01, -this.a + 1.95); add(W * .32, H - .05, zr - (this.s.suv ? .55 : 1.35)); this.wet3 = [0, 0, 0];
  }
  // Resolve one contact at body point b against a surface moving at vs with unit normal n (pointing at the car).
  // Impulse based: it removes approach speed and sliding, limited by crush strength Fc and friction mu, so it can never add energy beyond a tiny push-out.
  contact(b, nx, ny, nz, pen, mu, Fc, dt, rest = 0, vs = null, invB = 0) {
    const R = this.R, v = this.v, w = this.w, I0 = this.Ix, I1 = this.Iy, I2 = this.Iz, im = 1 / this.m;
    const tw0 = w[1] * b[2] - w[2] * b[1], tw1 = w[2] * b[0] - w[0] * b[2], tw2 = w[0] * b[1] - w[1] * b[0];
    let ux = v[0] + R[0] * tw0 + R[1] * tw1 + R[2] * tw2, uy = v[1] + R[3] * tw0 + R[4] * tw1 + R[5] * tw2, uz = v[2] + R[6] * tw0 + R[7] * tw1 + R[8] * tw2; if (vs) { ux -= vs[0]; uy -= vs[1]; uz -= vs[2]; }
    const vn = ux * nx + uy * ny + uz * nz, goal = min(0.35, max(0, pen - 0.004) * 5) + (vn < -1 ? -rest * vn : 0); if (vn >= goal) return 0;
    const apply = (x, y, z, J) => { v[0] += x * J * im; v[1] += y * J * im; v[2] += z * J * im; const p = R[0] * x + R[3] * y + R[6] * z, q = R[1] * x + R[4] * y + R[7] * z, r = R[2] * x + R[5] * y + R[8] * z; w[0] += (b[1] * r - b[2] * q) * J / I0; w[1] += (b[2] * p - b[0] * r) * J / I1; w[2] += (b[0] * q - b[1] * p) * J / I2; };
    const inv = (x, y, z) => { const p = R[0] * x + R[3] * y + R[6] * z, q = R[1] * x + R[4] * y + R[7] * z, r = R[2] * x + R[5] * y + R[8] * z, a = b[1] * r - b[2] * q, c = b[2] * p - b[0] * r, d = b[0] * q - b[1] * p; return im + a * a / I0 + c * c / I1 + d * d / I2; };
    const Jn = min((goal - vn) / (inv(nx, ny, nz) + invB), Fc * dt); apply(nx, ny, nz, Jn);
    let tx = ux - nx * vn, ty = uy - ny * vn, tz = uz - nz * vn; const vt = hypot(tx, ty, tz); let Jt = 0; if (vt > 1e-4) { tx /= vt; ty /= vt; tz /= vt; Jt = min(mu * Jn, vt / (inv(tx, ty, tz) + invB)); apply(tx, ty, tz, -Jt); }
    this.J = [nx * Jn - tx * Jt, ny * Jn - ty * Jt, nz * Jn - tz * Jt]; return Jn / dt;
  }
  toBody(x, y, z) { const R = this.R; return [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z]; }
  velAt(b) { const w = this.w, R = this.R, v = this.v, a = w[1] * b[2] - w[2] * b[1], c = w[2] * b[0] - w[0] * b[2], d = w[0] * b[1] - w[1] * b[0]; return [v[0] + R[0] * a + R[1] * c + R[2] * d, v[1] + R[3] * a + R[4] * c + R[5] * d, v[2] + R[6] * a + R[7] * c + R[8] * d]; }
  invAt(b, x, y, z) { const [p, q, r] = this.toBody(x, y, z), a = b[1] * r - b[2] * q, c = b[2] * p - b[0] * r, d = b[0] * q - b[1] * p; return 1 / this.m + a * a / this.Ix + c * c / this.Iy + d * d / this.Iz; }
  push(b, J) { const [p, q, r] = this.toBody(J[0], J[1], J[2]), v = this.v, w = this.w, m = this.m; v[0] += J[0] / m; v[1] += J[1] / m; v[2] += J[2] / m; w[0] += (b[1] * r - b[2] * q) / this.Ix; w[1] += (b[2] * p - b[0] * r) / this.Iy; w[2] += (b[0] * q - b[1] * p) / this.Iz; }
  // Body panels against the ground. Ground planes under each point are cached and refreshed every 8 ms.
  ground(dt) {
    const R = this.R, p = this.p, P = this.H; let on = 0, peak = 0; for (let i = 0; i < P.length; i++) {
      const h = P[i], b = h.b, x = p[0] + R[0] * b[0] + R[1] * b[1] + R[2] * b[2], y = p[1] + R[3] * b[0] + R[4] * b[1] + R[5] * b[2], z = p[2] + R[6] * b[0] + R[7] * b[1] + R[8] * b[2]; let g = h.g;
      if (!g || (this.n + i) % 8 === 0 || this.n - g.n > 8 || abs(x - g.x0) + abs(z - g.z0) > 1) { g = h.g ||= {}; g.n = this.n; g.i = this.W[0].road.i; const h0 = g.h; this.road(x, z, g, y); bank(g, h0, x, z, .02); g.x0 = x; g.z0 = z; }
      const pen = (g.h - ((x - g.x0) * g.nx + (z - g.z0) * g.nz) / g.ny - y) * g.ny; if (pen <= 0) continue; const soil = g.kind === 1; on++;
      const F = this.contact(b, g.nx, g.ny, g.nz, pen, soil ? 0.62 : this.wet === 2 ? 0.18 : 0.42, this.m * G * (soil ? 16 : 26), dt); peak = max(peak, F);
    }
    this.hull = on; this.hullF = max(peak, (this.hullF || 0) * 0.98);
  }
  basis() { const [x, y, z, w] = this.q, R = this.R; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y); }
  get speed() { return this.vf; } get rpm() { return this.we * 30 / PI; }

  shift(dir) {  // manual request
    const n = this.s.car.gears.length, g = clamp(this.target + dir, 1, n); if (g === this.target) return; const n2 = this.wo * this.s.car.gears[g - 1] * 30 / PI; if (n2 > this.s.E.nGov + 250) return; this.beginShift(g);
  }
  // Selector: D, S or M. A paddle pull in D borrows manual for a few seconds and then hands back; in S it moves to M and stays there.
  select(m) { this.sel = m; this.aids.auto = m !== 'M'; this.mode = m === 'S' ? 'S' : 'D'; this.hold = 0; }
  paddle(d) { if (this.sel === 'D' && this.aids.auto) { this.aids.auto = false; } else if (this.sel === 'S') this.select('M'); if (this.sel === 'D') this.hold = 8; this.shift(d); }
  get gearLabel() { return (this.aids.auto ? this.sel || 'S' : 'M') + this.gear; }
  // In M the box holds your gear against the governor. It only steps in to refuse an over-rev and to drop down before the engine lugs or stalls.
  guard(dt) { this.gearT += dt; if (this.hold > 0) { this.hold -= dt * (abs(this.gy) > .35 || this.brk > .1 ? .3 : 1); if (this.hold <= 0) { this.aids.auto = true; return; } } if (!this.s.car.auto || this.shiftT >= 0 || this.gearT < .4) return; const c = this.s.car, n = this.wo * c.gears[this.gear - 1] * 30 / PI; if (this.s.forceUp && this.gear < c.gears.length && n > this.s.E.nGov - 40 && this.pedal > .3) { this.beginShift(this.gear + 1); return; } if (this.gear < 2) return; if (n < 950) { let t = this.gear; while (t > 1 && this.wo * c.gears[t - 1] * 30 / PI < 1150) t--; this.beginShift(t); } }
  beginShift(g) { if (this.shiftT >= 0 && this.shiftT < this.s.shiftT * 0.8) return; this.target = g; this.shiftT = 0; this.from = this.gear; }
  autoShift(dt, inp) {
    const S_ = this.s, c = S_.car, N = c.gears.length, E = S_.E; this.gearT += dt; if (this.shiftT >= 0 || this.gearT < S_.dwell || inp.reverse) return;
    const thr = this.pedal, sport = this.mode === 'S' ? 1 : 0, g = this.gear, rt = k => this.wo * c.gears[k - 1] * 30 / PI, n = rt(g);
    const slip = this.dscOn > 0.5 || abs(this.gy) > 0.55 && thr > 0.3;
    // upshift line: 1500 rpm (light throttle) to just past the power peak (full throttle)
    const nUp = max(1650 + sport * 900, min(E.cal.nP + 180, 1500 + sport * 700 + (E.cal.nP + 180 - 1500) * pow(thr, 0.85)));
    const braking = this.brk > 0.08, down = this.sinG < -0.03 && thr < 0.05;                      // grade logic: hold gears downhill for engine braking
    if (g < N && n > nUp && !slip && !(sport && thr < .12 && (this.lift || 0) < 3.5 && n < E.nGov - 500) && !(braking && n < E.nGov - 500) && !(down && n < 3300)) { this.beginShift(g + 1); return; }
    if (g < N && n > E.nGov - 120) { this.beginShift(g + 1); return; }
    if (sport) { this.lift = thr < .12 && this.brk < .05 ? (this.lift || 0) + dt : 0; }
    const kick = thr > (sport ? 0.80 : 0.88) ? E.cal.nP * 0.985 : thr > 0.5 ? 1500 + 1500 * (thr - 0.5) + 300 * sport : 1080 + 500 * sport + 500 * thr;
    if (g > 1 && this.gearT > 0.7) {
      let t = g; while (t > 1 && rt(t - 1) < kick && (rt(t) < 1250 + sport * 500 + 900 * thr || thr > 0.5)) t--;
      if (t !== g && thr > 0.88 && rt(t) < n + 250) t = g; if ((braking || down) && rt(g - 1) < (sport ? 3500 : 2500) && t === g && n < (sport ? 2600 : 1900)) t = g - 1;
      if (t !== g) this.beginShift(t);
    }
  }
  step(inp) {
    const dt = DT, S = this.s, c = S.car, W = this.W, R = this.R, p = this.p, v = this.v, w = this.w, E = S.E; this.time += dt; this.n++;
    const rx = R[0], ry = R[3], rz = R[6], ux = R[1], uy = R[4], uz = R[7], fx = -R[2], fy = -R[5], fz = -R[8];
    const vf = this.vf = v[0] * fx + v[1] * fy + v[2] * fz, vr = this.vr = v[0] * rx + v[1] * ry + v[2] * rz, av = abs(vf); this.sinG = fy;
    if (this.n % 50 === 1) this.atm = atmosphere(p[1], this.T0);
    // ---- driver inputs through real actuators ----
    this.pedal += (inp.throttle - this.pedal) * min(1, dt / 0.05); this.brk += (inp.brake - this.brk) * min(1, dt / 0.045);
    this.sw += clamp(inp.steer * this.swMax - this.sw, -16 * dt, 16 * dt);        // handwheel rad, max 16 rad/s
    const ratio = c.steer, comp = (W[0].mz + W[1].mz) * 0.000035, d0 = this.sw / ratio + comp, wbt = c.wb, tn = tan(d0);
    W[0].steer = atan(tn / (1 + 0.6 * tn * (c.tf / 2) / wbt)) + 0.0012; W[1].steer = atan(tn / (1 - 0.6 * tn * (c.tf / 2) / wbt)) - 0.0012; W[2].steer = 0.0015; W[3].steer = -0.0015; this.steerRoad = d0;
    if (this.aids.auto) this.autoShift(dt, inp); else this.guard(dt);
    // ---- DSC / traction control ----
    const lvl = this.aids.dsc === 'on' ? 1 : this.aids.dsc === 'sport' ? 0.45 : 0, r = -w[1]; let cut = 1, bT = this.bT || (this.bT = [0, 0, 0, 0]);
    if (this.n % 5 === 0) {
      bT[0] = bT[1] = bT[2] = bT[3] = 0; this.dscOn = 0;
      if (lvl && vf > 4) {
        const muE = this.muE = clamp((this.muE || 1) + ((W[0].road.mu + W[3].road.mu) / 2 - (this.muE || 1)) * 0.1, 0.1, 1.2), rMax = muE * S.ty.muY * 0.92 * G / max(vf, 5), ref = clamp(vf * d0 / (wbt * (1 + vf * vf / 900)), -rMax, rMax), e = r - ref, beta = atan2(vr, vf), th = (0.055 + 0.02 * 20 / max(vf, 8)) / lvl;
        const over = r * sign(ref || r) > 0 ? abs(r) - abs(ref) : abs(r), bRate = abs(beta) > 0.09 / lvl && beta * r < 0;
        if ((over > th && abs(r) > 0.06) || bRate) { const M = clamp((over - th) * 9 + (bRate ? (abs(beta) - 0.09 / lvl) * 7 : 0), 0, 1); const o = r > 0 ? 0 : 1; bT[o] = M * this.Tb * 0.30; bT[o + 2] = M * this.Tb * 0.06; this.dscOn = M; this.tcut = max(0, this.tcut - 0.05 * M); }
        else if (abs(ref) - abs(r) > th * 1.6 && ref * r >= 0 && vf > 8) { const M = clamp((abs(ref) - abs(r) - th * 1.6) * 3, 0, 1); const ii = ref > 0 ? 3 : 2; bT[ii] = M * this.Tb * 0.12; this.dscOn = M * 0.6; this.tcut = max(0.25, this.tcut - 0.02 * M); }
      }
      let sl = 0; for (const i of (c.drive === 'awd' ? [0, 1, 2, 3] : [this.P1, this.P1 + 1])) { const k = (W[i].w * this.ty[i].Re - vf) / max(3, av); if (k > sl) sl = k; }
      const kt = this.aids.dsc === 'on' ? 0.085 : 0.17; this.tcOn = 0; if (lvl && sl > kt && this.pedal > 0.02) { this.tcut = max(0.12, this.tcut - min(0.03, (sl - kt) * 0.16)); this.tcP = clamp((sl - kt) * 1.6, 0, 0.6); this.tcOn = 1; } else { this.tcut = min(1, this.tcut + 0.011); this.tcP = 0; }
      if (lvl) { for (const a of [2, 0]) if (a === this.P1 || c.drive === 'awd') { const D = (W[a].w - W[a + 1].w) * this.ty[a].Re; if (abs(D) > 0.6 && this.pedal > 0.1 && vf < 25) bT[D > 0 ? a : a + 1] += min(900, (abs(D) - 0.6) * 260); } }
    }
    cut = lvl ? this.tcut * (1 - (this.tcP || 0)) : 1;
    // ---- gearbox state machine ----
    const gN = this.gear; let gc = S.gearCap, tqr = 1, rev = inp.reverse;
    if (this.shiftT >= 0) {
      this.shiftT += dt; const T = this.aids.auto && this.mode === 'D' ? S.shiftD * (1 + .4 * (1 - this.pedal)) : S.shiftT, x = this.shiftT / T, up = this.target > this.from;
      if (c.auto) { if (x > 0.22) this.gear = this.target; gc = x < 0.22 ? S.gearCap : S.gearCap * (0.35 + 0.65 * clamp((x - 0.22) / 0.6, 0, 1)); tqr = up && x > 0.12 && x < 0.85 ? 0.45 : up ? 1 : (x < 0.7 ? 0.9 : 1); this.blip = !up && x > 0.15 && x < 0.85; }
      else { this.gear = x > 0.35 ? this.target : this.from; this.cl = x < 0.55 ? 0 : (x - 0.55) / 0.45; tqr = up ? (x < 0.8 ? 0.02 : 0.6) : 1; this.blip = !up && x < 0.8; if (x > 0.28 && x < 0.5) gc = 0; }
      if (x >= 1) { this.shiftT = -1; this.gearT = 0; this.gear = this.target; this.blip = false; }
    } else this.cl = 1;
    const ratioG = rev ? -(c.rev || (c.auto ? 3.403 : 4.6)) : c.gears[this.gear - 1], fd = c.fd;
    // ---- engine ----
    const lim = S.vmax && vf * 3.6 > S.vmax - 1.5 ? clamp((S.vmax + 0.5 - vf * 3.6) / 2, 0, 1) : 1;
    const n = this.we * 30 / PI, launch = c.auto && this.brk > 0.3 && av < 1 ? min(this.pedal, 0.55) : this.pedal; let ped = this.blip && launch < 0.35 ? (this.we < this.wo * c.gears[this.target - 1] ? 0.5 : 0) : launch;
    if (this.n % 2 === 0) this.Te = this.eng.step(dt * 2, n, max(0, ped), this.atm, max(0, vf), cut * tqr * lim * (1 - this.damage * 0.5)); const Te = this.Te || 0;
    // ---- converter + lockup, or dry clutch ----
    const we = this.we, wt = this.wt, Ie = E.I + (c.auto ? 0.09 : 0.03), It = c.auto ? 0.055 : 0.022; let Tp = 0, Tt = 0, capL;
    if (c.auto) {
      const SR = clamp(wt / max(we, 1), -0.2, 1.25), K = S.K0; const cf = SR < 1 ? pow(max(0, 1 - pow(max(0, SR), 7)), 0.75) : -0.35 * min(1, (SR - 1) * 6); Tp = pow(n / K, 2) * cf; const TR = SR < 0.87 ? 1.92 - 0.92 * max(0, SR) / 0.87 : 1; Tt = Tp * (SR < 1 ? TR : 1);
      const want = this.shiftT < 0 && !rev && wt * 30 / PI > (this.gear === 1 ? 1500 - 250 * S.early : 1050 - 100 * S.early * (this.gear < 4)) && (this.gear > 1 || SR > 0.86 - .06 * S.early) && (SR > 0.80 - .08 * S.early * (this.gear < 4) || this.lock > 0.3) ? 1 : (this.shiftT >= 0 && this.lock > 0 ? 0.55 : 0); this.lock += clamp(want - this.lock, -8 * dt, 3.2 * dt); capL = this.lock * S.gearCap * 0.95;
    } else {
      const nT = max(750, 1000 + this.pedal * (E.gas ? 2300 : 1000)), eng = clamp((n - nT + 250) / 500, 0, 1), lk = abs(we - wt) < 12 && n > 850; capL = (rev || this.gear === 1 ? (lk ? 1 : eng * 0.72) : (n > 780 || lk ? 1 : 0)) * this.cl * S.gearCap; if (inp.clutch) capL *= 1 - inp.clutch; if (this.brk > 0.1 && n < 900 || (this.pedal < 0.02 && n < 820 && av < 3)) capL = min(capL, 0);
      if (this.pedal < 0.02 && this.gear === 1 && av < 2.2 && this.brk < 0.02 && !inp.park) capL = max(capL, 28);
    }
    const oilDrag = c.auto ? 7 + n * 0.0016 : 3;                                              // pump and churning losses
    // shafts (half-shaft compliance at the wheels)
    const P1 = this.P1, P2 = 2 - P1, wR = (W[P1].w + W[P1 + 1].w) / 2, wF = (W[P2].w + W[P2 + 1].w) / 2, awd = c.drive === 'awd', kh = 15500 * (S.suv ? 1.4 : 1), ch = 210;
    const dR = this.wo / fd - wR; this.phiR += dR * dt; let TR_ = kh * this.phiR + ch * dR, TF_ = 0;
    if (awd) { const sl = this.wfP / fd - wF; this.phiF += sl * dt; TF_ = kh * this.phiF + ch * sl; }
    const gearEff = 0.965 - (this.gear < 3 ? 0.012 : 0) - (awd ? 0.03 : c.xoff ? 0.008 : 0), diffEff = 0.97;
    // projected Gauss-Seidel over two friction couplings (converter lockup, gear clutch) + centre clutch
    const Io = 0.045 + (awd ? 0 : 0), Ifp = 0.03, Tout = -TR_ / fd; let e_ = we + dt * (Te - Tp - oilDrag) / Ie, t_ = wt + dt * (Tt - (c.auto ? 0 : 0)) / It, o_ = this.wo + dt * Tout / Io, f_ = awd ? this.wfP + dt * (-TF_ / fd) / Ifp : 0, j1 = 0, j2 = 0, j3 = 0; const m1 = 1 / (1 / Ie + 1 / It), m2 = 1 / (1 / It + ratioG * ratioG / Io), m3 = 1 / (1 / Io + 1 / Ifp);
    const cen = awd ? (260 + 0.55 * abs(this.Tprop || 0) + 260 * clamp((wR - wF) * 0.35, 0, 4)) * clamp(1.2 - av / 70, 0.35, 1) : 0;
    for (let k = 0; k < 8; k++) {
      let d = -(e_ - t_) * m1, nj = clamp(j1 + d, -capL * dt, capL * dt); d = nj - j1; j1 = nj; e_ += d / Ie; t_ -= d / It;
      d = -(t_ - ratioG * o_) * m2; nj = clamp(j2 + d, -gc * dt, gc * dt); d = nj - j2; j2 = nj; t_ += d / It; o_ -= d * ratioG / Io;
      if (awd) { d = -(o_ - f_) * m3; nj = clamp(j3 + d, -cen * dt, cen * dt); d = nj - j3; j3 = nj; o_ += d / Io; f_ -= d / Ifp; }
    }
    this.slipLU = e_ - t_; const gs = abs(t_ - ratioG * o_); this.gbHeat += dt * ((abs(j2) / dt * gs + abs(j1) / dt * abs(this.slipLU) + abs(Tp * (we - wt))) * 0.8 / 16000 - (this.gbHeat - 85) * (0.002 + av * 0.0002)); this.slipping = this.shiftT < 0 && gs > 6;
    this.we = max(e_, 0); this.wt = t_; this.wo = o_; if (awd) this.wfP = f_; this.Tprop = -j2 / dt * ratioG; this.Tclutch = -j1 / dt;
    if (this.we < 40) this.we = 60;                                                            // auto-restart
    const lossR = TR_ > 0 ? gearEff * diffEff : 1 / (gearEff * diffEff), TaR = TR_ * lossR, TaF = TF_ * lossR, dwR = W[P1].w - W[P1 + 1].w;
    const lockR = S.lsd ? clamp(dwR * 160, -(80 + 0.32 * abs(TaR)), 80 + 0.32 * abs(TaR)) : clamp(dwR * 20, -25, 25);
    const Td = this.Td || (this.Td = [0, 0, 0, 0]); Td[P2] = Td[P2 + 1] = awd ? TaF / 2 : 0; Td[P1] = TaR / 2 - lockR / 2; Td[P1 + 1] = TaR / 2 + lockR / 2;
    // ---- brakes ----
    const bias = S.tune.bias, Fp = this.brk; this.absOn = 0;
    // ---- wheels ----
    let Fx = 0, Fy = 0, Fz_ = 0, Mx = 0, My = 0, Mz = 0, Fu = 0; const wx = w[0], wy = w[1], wz = w[2], Wx = rx * wx + ux * wy - fx * wz, Wy = ry * wx + uy * wy - fy * wz, Wz = rz * wx + uz * wy - fz * wz, o = this.o;
    const ab = this.abu || 0;
    for (let i = 0; i < 4; i++) {
      const k = W[i], ty = this.ty[i], rd = k.road, yb = k.yw + k.s;
      const ax = rx * k.x + ux * yb - fx * k.z, ay = ry * k.x + uy * yb - fy * k.z, az = rz * k.x + uz * yb - fz * k.z, cx = p[0] + ax, cy = p[1] + ay, cz = p[2] + az;
      if ((this.n + i) % 4 === 0 || k.dp === undefined) { const h0 = k.dp === undefined ? NaN : rd.h; this.road(cx, cz, rd, cy); bank(rd, h0, cx, cz, .01); rd.x0 = cx; rd.z0 = cz; }
      const nx = rd.nx, ny = rd.ny, nz = rd.nz, hh = rd.h - ((cx - rd.x0) * nx + (cz - rd.z0) * nz) / ny; let dp = ty.R - (cy - hh) * ny;
      if (rd.rough) { const q = this.odo + k.z * -1; dp += rd.rough * (sin(q * 1.31 + i % 2 * 2) * 0.45 + sin(q * 3.7 + i % 2 * 4.1) * 0.25 + sin(q * 9.1 + i % 2) * 0.14); }
      const dd = k.dp === undefined ? 0 : (dp - k.dp) / dt; k.dp = dp; const tread = clamp((nx * ux + ny * uy + nz * uz - 0.25) / 0.35, 0, 1), over = dp - 0.075; const Fz = k.Fz = dp > 0 && tread > 0 ? min(48000, max(0, ty.kz * min(dp, 0.075) + (over > 0 ? over * (dd > 0 ? 700000 : 120000) : 0) + ty.cz * clamp(dd, -8, 8))) * tread : 0;
      // wheel frame on the road plane
      const sn = sin(k.steer), cs = cos(k.steer); let tx = fx * cs + rx * sn, ty_ = fy * cs + ry * sn, tz = fz * cs + rz * sn; const dn = tx * nx + ty_ * ny + tz * nz; tx -= nx * dn; ty_ -= ny * dn; tz -= nz * dn; const il = 1 / hypot(tx, ty_, tz); tx *= il; ty_ *= il; tz *= il;
      const lx = ty_ * nz - tz * ny, ly = tz * nx - tx * nz, lz = tx * ny - ty_ * nx;           // t x n = right
      const px = ax - nx * (ty.R - max(dp, 0)), py = ay - ny * (ty.R - max(dp, 0)), pz = az - nz * (ty.R - max(dp, 0));  // contact point rel. CM
      const cvx = v[0] + Wy * pz - Wz * py, cvy = v[1] + Wz * px - Wx * pz, cvz = v[2] + Wx * py - Wy * px, vx = cvx * tx + cvy * ty_ + cvz * tz, vy = cvx * lx + cvy * ly + cvz * lz, avx = abs(vx);
      // Near standstill the tread stores little more than its peak-grip deflection. Letting it wind up further returns energy as the load shifts, and a stopped car rocks forever.
      const Vsx = k.w * ty.Re - vx, sX = ty.relX * clamp(sqrt(Fz / ty.Fz0), 0.3, 1.5) + 0.02, sY = ty.relY * clamp(sqrt(Fz / ty.Fz0), 0.3, 1.5) + 0.03;
      k.kx = (k.kx + dt * Vsx / sX) / (1 + dt * avx / sX); k.ky = (k.ky - dt * vy / sY) / (1 + dt * avx / sY); const lk = avx < 1 ? 0.12 + avx * 2.73 : 3; k.kx = clamp(k.kx, -min(lk, 1.5), lk); k.ky = clamp(k.ky, -lk, lk);
      const kd = (avx < 4 ? 0.055 * (1 - avx / 4) : 0) + (avx < 1 ? 0.18 * (1 - avx) : 0), kx = k.kx + kd * Vsx, ky = k.ky - kd * vy, vs = hypot(Vsx, vy);
      const lean = (ux * lx + uy * ly + uz * lz) * 0.55 - k.side * k.camS * -1 * 1, tg = tempGrip(S.ty, k.st.Ts * 0.6 + k.st.Tc * 0.4);
      let mu = rd.mu * tg; const loose = rd.loose && this.wet !== 2; if (rd.kind === 0 && this.wet) mu *= this.wet === 2 ? S.ty.snow : loose ? .88 : S.ty.wet * (1 - clamp((av - 24) / 60, 0, 0.35));
      let Tr;
      if (Fz > 5) { const sc = loose ? GRAVEL.soft * 21 / S.ty.cx : 1, gk = loose ? S.ty.grv ?? 1 : 1; o.vsx = Vsx * sc; o.vsy = -vy * sc; this.model.force(ty, k.st, kx * sc, ky * sc, Fz, this.model.dynamic ? max(avx, abs(k.w * ty.Re)) : max(avx, 0.1), vs, loose ? mu * GRAVEL.mu * gk / (S.ty.muX / 1.14) : mu, lean, dt, o);
        if (loose) { const q = hypot(kx, ky); if (q > 1e-6) { const P = GRAVEL.plough[this.model.id] * gk * mu * (1 - Math.exp(-q / GRAVEL.dig)) * Fz / q; o.fx += P * kx; o.fy += P * ky; } } // stones pile up in front of a sliding tyre, so it holds more the further it slides
        k.fx = o.fx; k.fy = o.fy; k.mz = o.mz; k.sat = o.sat; Tr = (ty.crr * (1 + avx * avx * 0.00009) * (1 + max(0, 45 - k.st.Tc) * 0.004) + rd.roll) * Fz * ty.Re; } else { k.fx = k.fy = k.mz = k.sat = 0; Tr = 0; }
      k.vs = vs; k.load = Fz; if (this.n % 4 === 0) tyreThermal(k.st, ty, dt * 4, abs(k.fx * Vsx) + abs(k.fy * vy), Fz, avx, this.atm.T - 273.15, this.atm.T - 273.15 + (this.wet ? 0 : 9), this.wet);
      if (rd.dig && Fz > 5) { const q = -rd.dig * Fz * vy / hypot(vx, vy, 1), m = 1.2 * Fz; k.fy = clamp(k.fy + q, -m, m); }   // sidewall ploughing through soil
      // brakes: ABS pressure modulation, disc temperature and pad fade
      if (this.aids.abs && avx > 1.6 && (Fp > 0.02 || bT[i] > 0)) { const slip = (vf < 0 ? -k.w : k.w) * ty.Re / max(avx, 1) - 1, tgt = this.wet === 2 ? -0.16 : -0.095, er = slip - tgt; k.pm = clamp(k.pm + clamp(er * (er < 0 ? 260 : 70), -34, 5) * dt, 0.03, 1); if (k.pm < 0.93 && Fp > 0.1) this.absOn = 1; } else k.pm += (1 - k.pm) * min(1, dt * 20);
      const fade = clamp(1 - (k.Tdisc - S.brake.fade) / 420, 0.35, 1) * S.brake.mu, hb = inp.hand && !k.front ? 2300 * inp.hand : 0; let Tb = (Fp * this.Tb * (k.front ? bias : 1 - bias) / 2 * fade + bT[i]) * k.pm + hb + (inp.park ? 2500 : 0);
      if (this.n % 8 === 0) { const mC = (k.front ? 9.5 : 6.5) * S.brake.C * (S.suv ? 1.15 : 1) * 470; k.Tdisc += dt * 8 * (abs(k.tb * k.w) * 0.9 - (k.Tdisc - this.atm.T + 273.15) * ((k.front ? 9 : 6) + avx * (k.front ? 2.3 : 1.5) * S.brake.C) - 2.4e-9 * (pow(k.Tdisc + 273, 4) - pow(this.atm.T, 4))) / mC; }
      // wheel spin
      const wn = k.w + dt * (Td[i] - k.fx * ty.Re - Tr * clamp(k.w * 2, -1, 1)) / k.Iw, jb = Tb * dt / k.Iw; k.w = abs(wn) <= jb ? 0 : wn - sign(wn) * jb; k.tb = abs(wn) <= jb ? 0 : Tb; k.ang += k.w * dt;
      // suspension + link (roll-centre / anti-dive) forces along body-up
      const j = W[i ^ 1], stop = k.s > 0.062 ? (k.s - 0.062) * 160000 : k.s < -0.085 ? (k.s + 0.085) * 90000 : 0, damp = k.sd * (k.sd > 0 ? k.cb : k.cr) * (abs(k.sd) > 0.18 ? 0.18 / abs(k.sd) * (1 + (abs(k.sd) - 0.18) / 0.18 * 0.45) : 1);
      let Fsp = max(-2000, k.Fs0 + k.k * k.s + damp + k.karb * (k.s - j.s) + stop), Fl = -k.side * k.fy * k.hrc / abs(k.x) + (k.front ? -k.fx : k.fx) * k.tanP, nu = nx * ux + ny * uy + nz * uz;
      const acS = (Fz * nu - Fsp - Fl) / this.mu_[i] - (G * uy + ab + (this.alx || 0) * -k.z * -1 * 0); k.sd += acS * dt; k.s += k.sd * dt; if (k.s > 0.11 || k.s < -0.12) { const hi = k.s > 0; k.s = hi ? 0.11 : -0.12; k.sd = hi ? min(0, k.sd) : max(0, k.sd); if (hi ? acS > 0 : acS < 0) Fsp = Fz * nu - Fl - this.mu_[i] * (G * uy + ab); /* on the stop the wheel moves with the body */ }
      const Fv = Fsp + Fl, gx = tx * k.fx + lx * k.fy + Fz * (nx - ux * nu), gy = ty_ * k.fx + ly * k.fy + Fz * (ny - uy * nu), gz = tz * k.fx + lz * k.fy + Fz * (nz - uz * nu); k.Fv = Fv;
      Fx += gx; Fy += gy; Fz_ += gz; Fu += Fv; const qx = gx + ux * Fv, qy = gy + uy * Fv, qz = gz + uz * Fv; Mx += py * qz - pz * qy; My += pz * qx - px * qz + k.mz * -1; Mz += px * qy - py * qx;
      if (rd.soft && avx > 0.3) { const D = -rd.soft * Fz * sign(vx) * min(1, avx / 4) * (.4 + .6 * min(1, avx / 13)); /* throwing stones aside costs more the faster you go */ Fx += tx * D; Fz_ += tz * D; }
    }
    // ---- aerodynamics (air density falls ~30 % by the Eisenhower Tunnel) ----
    const rho = this.atm.rho, q = 0.5 * rho * vf * abs(vf), D = q * c.cd * c.A; Fx -= fx * D; Fy -= fy * D; Fz_ -= fz * D; { const vl = 0.5 * rho * vr * abs(vr) * 2.2; Fx -= rx * vl; Fy -= ry * vl; Fz_ -= rz * vl; }
    const lift = uy > 0.6 ? q * c.A : 0; Fu += lift * 0.13; const Mp = lift * (0.07 * this.a - 0.06 * this.b);  // small lift F 0.07 / R 0.06
    if (this.ext) { Fx += this.ext[0]; Fy += this.ext[1]; Fz_ += this.ext[2]; Mx += this.ext[3]; My += this.ext[4]; Mz += this.ext[5]; }
    // ---- integrate body ----
    const pu = Fx * ux + Fy * uy + Fz_ * uz, im = 1 / this.m, A = (Fu + pu) / this.ms, axw = (Fx - ux * pu) * im + ux * A, ayw = (Fy - uy * pu) * im + uy * A - G, azw = (Fz_ - uz * pu) * im + uz * A; this.abu = A - G * uy;
    v[0] += axw * dt; v[1] += ayw * dt; v[2] += azw * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; this.odo += vf * dt;
    const L0 = rx * Mx + ry * My + rz * Mz + Mp, L1 = ux * Mx + uy * My + uz * Mz, L2 = -(fx * Mx + fy * My + fz * Mz), I0 = this.Ix, I1 = this.Iy, I2 = this.Iz;
    const Ld = 0.019 * rho * c.dims[2] * pow(c.dims[0], 4), Lr = 0.019 * rho * c.dims[0] * pow(c.dims[1], 4), T0 = L0 - Ld * wx * abs(wx), T1 = L1 - Ld * wy * abs(wy), T2 = L2 - Lr * wz * abs(wz);
    const hx = wx + dt / 2 * (T0 - (I2 - I1) * wy * wz) / I0, hy = wy + dt / 2 * (T1 - (I0 - I2) * wz * wx) / I1, hz = wz + dt / 2 * (T2 - (I1 - I0) * wx * wy) / I2;
    w[0] += dt * (T0 - (I2 - I1) * hy * hz) / I0; w[1] += dt * (T1 - (I0 - I2) * hz * hx) / I1; w[2] += dt * (T2 - (I1 - I0) * hx * hy) / I2;
    const Q = this.q, [a, b, d, e] = Q, h = dt / 2; Q[0] += h * (e * w[0] + b * w[2] - d * w[1]); Q[1] += h * (e * w[1] + d * w[0] - a * w[2]); Q[2] += h * (e * w[2] + a * w[1] - b * w[0]); Q[3] -= h * (a * w[0] + b * w[1] + d * w[2]);
    const N = 1 / sqrt(Q[0] * Q[0] + Q[1] * Q[1] + Q[2] * Q[2] + Q[3] * Q[3]); Q[0] *= N; Q[1] *= N; Q[2] *= N; Q[3] *= N; this.basis();
    { let near = uy < 0.93 || this.hull > 0; for (let i = 0; i < 4 && !near; i++) { const k = W[i]; near = k.s > 0.05 || k.road.kind === 1 || k.Fz === 0; } if (near) this.ground(dt); else this.hull = 0; }
    const f1 = min(1, dt / 0.06); this.gx += ((axw * fx + (ayw + G) * fy + azw * fz) / G - this.gx) * f1; this.gy += ((axw * rx + (ayw + G) * ry + azw * rz) / G - this.gy) * f1;
    if (this.eng.wear > this.damage) this.damage = this.eng.wear;
  }
}
// Far from the road, the ground that belongs to one bend meets the ground of the next, and the two can differ in height. Nothing climbs or drops faster than a steep bank there.
function bank(g, h0, x, z, slack) { const was = g.held || g.pk === 1; g.held = false; g.pk = g.kind; if (!((g.kind === 1 || was) && h0 === h0)) return; const s = Math.hypot(x - g.x0, z - g.z0); if (!(s < 1.5)) return; const lim = 1.55 * s + slack; if (g.h > h0 + lim) { g.h = h0 + lim; g.held = true; } else if (g.h < h0 - lim) { g.h = h0 - lim; g.held = true; } }
// Loose gravel over a hard base. A rolling tyre finds about half its asphalt grip and needs more slip to get it, and a sliding one ploughs. Set so a locked stop from
// 50 km/h averages 0.59 to 0.66 g (NHTSA-hosted ESV paper 98-S2-W-36) and ABS stops are about 27% longer (SAE 1999-01-1287).
export const GRAVEL = { mu: .44, soft: .34, plough: { mf: .285, brush: .205, tmeasy: .245, lugre: .15 }, dig: .4 }; // each tyre model keeps a different share of its grip when sliding, so the ploughing part differs
export const gravelRoad = (x, z, c) => { flatRoad()(x, z, c); c.loose = 1; c.roll = .010; c.rough = .0035; };
export const flatRoad = (mu = 1) => (x, z, c) => { c.h = 0; c.nx = 0; c.ny = 1; c.nz = 0; c.mu = mu; c.rough = 0; c.roll = 0; c.soft = 0; c.dig = 0; c.kind = 0; };
