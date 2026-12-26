// Mean-value turbo-diesel model of the BMW M57. Torque is computed from trapped air, injected fuel,
// friction and pumping, so altitude, heat soak, lag, smoke limits and hardware limits all emerge.
import { atmosphere } from './atmosphere.js';
const { PI, max, min, pow, sqrt, abs, exp } = Math, Ra = 287.05, cp = 1005, cpe = 1150, LHV = 42.8e6, AFs = 14.5;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const NM_LBFT = 0.737562, KW_HP = 1.34102;

export class Engine {
  constructor(e) { this.e = e; this.reset(); }
  reset() { this.turboSpeed = 0; Object.assign(this, { PR: 1.02, Tic: 300, Tcool: 361, Toil: 363, egt: 500, fuelKg: 0, idleI: 0, torque: 0, pim: 101325, lam: 3, mf: 0, limit: '', wear: 0, mdot: 0.02, soot: 0, Tim: 310, PRt: 1.1, egtProt: 1, etaL: 0.44 }); }
  // full-load torque the calibration asks for (Nm at the crank)
  request(n) {
    const c = this.e.cal, w = n * PI / 30, lo = c.shape || 1;
    const spool = clamp(0.30 + 0.70 * (n - 800) / (c.nT * lo - 800), 0.2, 1);
    const Tp = c.P * 1000 / (c.nP * PI / 30);                                     // torque at rated power
    let T = c.T; if (n > c.nT2) { const x = (n - c.nT2) / (c.nP - c.nT2); T = c.T + (Tp - c.T) * pow(min(x, 1), 1.15); }
    if (n > c.nP) T = Tp * (1 - 0.55 * pow((n - c.nP) / 500, 1.5));
    return max(max(0, min(T, c.P * 1000 / max(w, 1) * 1.0)) * spool, min(T, this.e.Vd * 66e3)); // off boost it still pulls like an unblown diesel: about 66 Nm a litre before it smokes
  }
  friction(n) { const k = n / 1000, fm = 0.8 + 0.25 * k + 0.04 * k * k, cold = 1 + max(0, 360 - this.Toil) * 0.006; return fm * cold * 1e5 * this.e.Vd / (4 * PI); }
  // one step. pedal 0..1, cut = external torque reduction 0..1 (1 = none), v = road speed for coolers
  step(dt, n, pedal, atm, v, cut = 1) {
    if (this.e.gas) return this.petrol(dt, n, pedal, atm, v, cut);
    const e = this.e, c = e.cal, t = e.turbo, Vd = e.Vd; n = max(n, 50); const cyc = n / 120;     // cycles/s (all cylinders)
    this.limit = '';
    // --- fuel request ---
    const Tf = this.friction(n), pemEst = atm.p * this.PRt, Tpump = (pemEst - this.pim) * Vd / (4 * PI) * 0.9;
    const idleErr = (e.idle - n); this.idleI = clamp(this.idleI + idleErr * dt * 0.25, 0, 60);
    let Tdrv = pedal > 0.004 ? this.request(n) * pow(pedal, 1.12) : 0; Tdrv *= cut * this.egtProt * (1 - 0.5 * this.wear);
    let Tidle = n < e.idle + 350 ? max(0, idleErr * 0.45 + this.idleI) : 0;
    let Treq = max(Tdrv, Tidle); const gov = clamp(1 - (n - e.nGov) / 160, 0, 1);
    if (n > e.nGov) this.limit = 'governor';
    const fuelled = (pedal > 0.004 || Tidle > 0) && gov > 0;
    let mfReq = fuelled ? 4 * PI * (Treq * gov + (Tdrv > Tidle ? Tf + Tpump : (Treq > 0 ? Tf + Tpump : 0))) / (this.etaL * LHV) : 0;   // kg per engine cycle
    // --- air ---
    const ve = e.ve * (0.96 - 0.05 * (e.revs || 1) * pow((n - 2300) / 1700, 2)); this.Tim = max(atm.T - 5, this.Tim);
    const air = ve * this.pim * Vd / (Ra * this.Tim), mdot = this.mdot = air * cyc;                 // kg/cycle, kg/s
    let mf = mfReq; const smoke = air / (AFs * c.lamMin); if (mf > smoke) { mf = smoke; this.limit = 'air'; }
    const pumpMax = min(e.pumpKW, e.injKW * (n > 3600 ? 1 - (n - 3600) / 9000 : 1)) * 1000 / (0.378 * LHV) / cyc; if (mf > pumpMax) { mf = pumpMax; this.limit = 'fuel'; }
    this.lam = mf > 0 ? min(9, air / (AFs * mf)) : 9; this.mf = mf;
    const eta = e.eta * (1 - 0.32 * pow(max(0, 1.42 - this.lam), 1.6)) * (1 - 0.022 * (e.revs || 1) * pow((n - 2300) / 1000, 2)) * (mf > 0 ? 1 : 0);
    if (eta > 0) this.etaL += (max(0.3, eta) - this.etaL) * min(1, dt / 0.05);
    const Tind = mf * LHV * eta / (4 * PI);
    this.torque = Tind - Tf - Tpump; this.Tfric = Tf;
    // --- exhaust ---
    const mex = mdot + mf * cyc, Texh = this.Tim + (mf > 0 ? 0.355 * mf * LHV / ((air + mf) * cpe) : 60);
    this.egt += (Texh - 273 - this.egt) * min(1, dt / 0.35);
    const egtLim = c.egtMax; this.egtProt = clamp(this.egtProt + dt * (this.egt > egtLim ? -0.10 * min(3, (this.egt - egtLim) / 20) : 0.05), 0.55, 1); if (this.egtProt < 0.985) this.limit = 'EGT';
    // --- turbo energy balance: K dPR/dt = Wturbine - Wcompressor ---
    const mcor = mdot * sqrt(atm.T / 288) / (atm.p / 101325), etac = t.etaC * clamp(1 - 0.38 * pow((mcor - t.mOpt) / t.mOpt, 2), 0.62, 1);
    const PRcap = 1 + (t.PRmax - 1) * clamp(1 - pow(max(0, mcor / t.mChoke - 0.72) / 0.55, 2), 0.25, 1);
    const Wc = mdot * cp * atm.T / etac * (pow(this.PR, 0.2857) - 1);
    const pInlet = atm.p * 0.985, lamT = c.lamT, pNeed = lamT * AFs * mfReq * Ra * this.Tim / (ve * Vd);
    const pT = clamp(max(pNeed, atm.p * 1.03), atm.p, c.boost * 1e5), PRt_ = min(PRcap, pT / pInlet);
    if (pNeed > c.boost * 1.02e5 && !this.limit) this.limit = 'boost'; if (pT / pInlet > PRcap && pedal > 0.8 && this.limit === 'air') this.limit = 'turbo speed';
    const K = t.K * (1 + (t.K2 || 0) * clamp((n - 1800) / 1400, 0, 1)), H = mex * cpe * (Texh);
    const want = Wc + K * (PRt_ - this.PR) / 0.12, avail = min(t.PRt, 1 + 1.9 * pow(mcor / t.mSpool, 1.7)), x = clamp(want / (t.etaT * H + 1), 0, 1 - pow(avail, -0.25));
    const prt = pow(1 - x, -4); this.PR = max(1.0, this.PR + dt * (t.etaT * H * x - Wc) / K);
    if (this.PR > PRcap) this.PR += (PRcap - this.PR) * min(1, dt / 0.08);
    const back = e.dpf * pow(mex / 0.28, 2) * 1e5 * (101325 / atm.p) * 0.6 / 101325; this.PRt += (prt * (1 + back) - this.PRt) * min(1, dt / 0.05);
    this.turboSpeed = sqrt((this.PR - 1) / (t.PRmax - 1));
    // --- charge air ---
    const T2 = atm.T * (1 + (pow(this.PR, 0.2857) - 1) / etac), ic = e.ic, UA = ic.UA * (0.25 + pow(v / 28, 0.75)) * pow(atm.rho / 1.225, 0.6);
    const qIn = mdot * cp * ic.eps * (T2 - this.Tic); this.Tic += dt * (qIn - UA * (this.Tic - atm.T)) / ic.C;
    const Tnew = T2 - ic.eps * (T2 - this.Tic); this.Tim += (Tnew - this.Tim) * min(1, dt / 0.15); this.pim += (pInlet * this.PR * (1 - ic.dp * pow(mdot / 0.27, 2)) - this.pim) * min(1, dt / 0.045);
    // --- heat rejection ---
    const fuelW = mf * cyc * LHV, stat = clamp((this.Tcool - 361) / 9, 0, 1), rad = e.rad * (0.35 + pow(v / 28, 0.7)) * pow(atm.rho / 1.225, 0.6) * stat;
    this.Tcool += dt * (0.19 * fuelW + 2500 - 900 - rad * (this.Tcool - atm.T)) / 52000; this.Toil += dt * (0.045 * fuelW + Tf * n * PI / 30 * 0.5 - 520 * (this.Toil - this.Tcool)) / 14000;
    if (this.Tcool > 391) { this.egtProt = min(this.egtProt, clamp(1 - (this.Tcool - 391) / 25, 0.45, 1)); this.limit = 'coolant'; }
    // visible smoke: clean above about 1.3 times the air the fuel needs, a haze near 1.2, black near 1.05. A particulate filter that is still fitted catches nearly all of it.
    this.soot = this.lam < 1.30 && mf > 0 ? min(1, pow((1.30 - this.lam) / .25, 2)) * (e.dpf > 0.15 ? 0.015 : 1) : 0;
    this.fuelKg += mf * cyc * dt;
    // --- mechanical stress on the bottom end (stock rods/pistons survive to ~1570 Nm crank: Santjer via Diesel World) ---
    if (this.torque > e.Tsafe) this.wear = min(1, this.wear + dt * 0.02 * pow(this.torque / e.Tsafe - 1, 1) * 8);
    return this.torque;
  }
  // Petrol engine (the three hidden cars): published full-load torque curve, scaled with air density. A belt-driven blower keeps its pressure ratio, so it thins out with altitude too.
  petrol(dt, n, pedal, atm, v, cut) {
    const e = this.e, g = e.gas, C = g.curve; n = max(n, 50); const cyc = n / 120, k = n / 1000, u = e.Vd * 1e5 / (4 * PI), cold = 1 + max(0, 360 - this.Toil) * .005;
    const Tf = (0.97 + 0.15 * k * .6 + 0.05 * k * k * .5) * u * cold, dens = atm.p / 101325 * sqrt(288 / atm.T); let i = 0; while (i < C.length - 2 && n > C[i + 1][0]) i++; const Tw = max(0, C[i][1] + (C[i + 1][1] - C[i][1]) * (n - C[i][0]) / (C[i + 1][0] - C[i][0])) * (n < C[0][0] ? n / C[0][0] : 1);
    const err = e.idle - n; this.idleI = clamp(this.idleI + err * dt * .25, 0, 60); const Tid = n < e.idle + 350 ? max(0, err * .30 + this.idleI) : 0, gov = clamp(1 - (n - e.nGov) / 120, 0, 1), load = pedal > .004 ? (1 - pow(1 - min(pedal, 1), 1.6 - .5 * min(1, n / e.cal.nP))) * cut * (1 - .5 * this.wear) : 0;
    const pump = .62 * u * (1 - load), ind = max((Tw + Tf) * dens * load, Tid > 0 ? Tid + Tf + pump : 0) * gov; this.limit = gov < 1 ? 'rev limiter' : ''; this.torque = ind - Tf - pump; this.Tfric = Tf;
    this.lam = ind > 0 ? load > .85 ? .88 : 1 : 9; this.mf = ind * 4 * PI / (.355 * 43.5e6 * min(1, this.lam + .06)); const m = max(this.mf * 14.6 * min(this.lam, 1), e.Vd * .25); this.mdot = m * cyc; this.PR = 1 + ((g.sc || 1) - 1) * load * min(1, n / 2500); this.pim = atm.p * (.30 + .70 * load) * this.PR; this.Tim = atm.T + 12 + (this.PR - 1) * 110; this.Tic = this.Tim;
    this.egt += (420 + 430 * load * min(1, n / 4500) - this.egt) * min(1, dt / .5); this.turboSpeed = 0; this.soot = 0; this.fuelKg += this.mf * cyc * dt; this.Tcool += (361 + 8 * load - this.Tcool) * dt / 60; this.Toil += (this.Tcool + 8 * load - this.Toil) * dt / 120; return this.torque;
  }
  // steady-state dyno pull using exactly the same code the car drives with
  dyno(alt = 0, T0 = 15, n0 = 1200, n1 = 4800, inc = 100, settle = 2.2) {
    const s = new Engine(this.e), atm = atmosphere(alt, T0), out = []; for (let i = 0; i < 1500; i++) s.step(0.002, n0, 1, atm, 28);
    for (let n = n0; n <= n1; n += inc) { for (let i = 0; i < settle / 0.002; i++) { s.step(0.002, n, 1, atm, 28); s.Tcool = 363; } out.push({ n, T: s.torque, P: s.torque * n * PI / 30000, boost: s.pim / 1e5, lam: s.lam, egt: s.egt, lim: s.limit }); }
    return out;
  }
}
