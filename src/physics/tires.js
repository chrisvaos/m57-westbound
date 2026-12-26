// Four selectable tyre force models. All four are driven by the same measured-style tyre data
// (peak friction, load sensitivity, cornering / slip stiffness), so switching model changes
// how the tyre behaves around and past the limit, not how much grip the car was given.
//
// Inputs  kx = longitudinal slip ratio (drive +), ky = tan(slip angle) (positive slip -> positive force)
//         Fz load N, V hub speed m/s, vs sliding speed m/s, mu surface x temperature multiplier, cam camber rad
// Outputs out.fx, out.fy, out.mz (self-aligning), out.sat (0..1+ usage)
const { abs, sqrt, exp, atan, sin, cos, tanh, min, max, hypot, sign } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

export function makeTyre(o) {
  // o: {w: width mm, ar: aspect, rim: in, muX, muY, load: friction loss per +100 % load, cy: cornering stiffness coeff 1/rad, cx: slip stiffness coeff, fall, kv}
  const R = (o.rim * 25.4 / 2 + o.w * o.ar / 100) / 1000;
  return { ...o, R, Re: R * 0.965, Fz0: o.Fz0 || 4500, kz: o.kz || (190000 + (o.w - 205) * 700 - (o.ar - 45) * 1500), cz: 350,
    relY: 0.30 + (o.ar - 40) * 0.004, relX: 0.12, crr: o.crr || 0.0105 };
}
// load-dependent basics shared by every model
function basics(t, Fz, mu, b) {
  const r = Fz / t.Fz0, d = r - 1;
  const ls = clamp(1 - t.load * d, 0.6, 1.25);
  b.Dx = t.muX * ls * mu * Fz; b.Dy = t.muY * ls * mu * Fz;
  // degressive cornering stiffness: K = cy*Fz0*sin(2 atan(Fz/(k2 Fz0))) as in MF "PKY"
  const k2 = 1.9; b.Cy = t.cy * t.Fz0 * sin(2 * atan(r / k2)) / sin(2 * atan(1 / k2)); b.Cx = t.cx * Fz * (1 - 0.06 * d);
  return b;
}
const B = { Dx: 0, Dy: 0, Cx: 0, Cy: 0 };

// ---------- 1. Pacejka Magic Formula (MF 6.x structure, cosine-weighted combined slip) ----------
const MF = {
  id: 'mf', name: 'Pacejka Magic Formula 6', short: 'Magic Formula',
  blurb: 'Empirical curve fit used across the car industry. Precise up to the limit, with load sensitivity, camber thrust and combined-slip weighting.',
  force(t, st, kx, ky, Fz, V, vs, mu, cam, dt, out) {
    basics(t, Fz, mu, B);
    const Cx = 1.55, Cyy = 1.38, Ex = -0.4, Ey = -0.75, Dx = B.Dx, Dy = B.Dy;
    const Bx = B.Cx / (Cx * Dx + 1), By = B.Cy / (Cyy * Dy + 1), a = atan(ky);
    const f = (x, b, c, e) => { const q = b * x; return sin(c * atan(q - e * (q - atan(q)))); };
    const fx0 = Dx * f(kx, Bx, Cx, Ex), fy0 = Dy * f(a, By, Cyy, Ey);
    // combined slip weighting functions G (Pacejka / Bayle)
    const Gx = cos(atan(11.5 * cos(atan(9.5 * kx)) * a)), Gy = cos(atan(10.5 * cos(atan(7.5 * a)) * kx));
    let fx = fx0 * Gx, fy = fy0 * Gy + 0.9 * cam * Fz * Gy * min(1, mu);
    // friction-ellipse guard so combined force never exceeds the physical envelope
    const u = hypot(fx / (Dx + 1), fy / (Dy + 1)); if (u > 1) { fx /= u; fy /= u; }
    const aeq = hypot(a, kx * B.Cx / B.Cy) * (By * Dy > 0 ? 1 : 1);
    out.fx = fx; out.fy = fy; out.mz = -fy * 0.036 * sqrt(Fz / t.Fz0) * cos(1.1 * atan(9 * aeq)) ; out.sat = u;
  }
};
// ---------- 2. Brush model with velocity-dependent rubber friction ----------
const BRUSH = {
  id: 'brush', name: 'Physical brush (carcass + rubber friction)', short: 'Brush',
  blurb: 'Bristles deform across a real contact patch, stick, then slide. Grip falls with sliding speed, so slides feel progressive and heat matters most here.',
  force(t, st, kx, ky, Fz, V, vs, mu, cam, dt, out) {
    basics(t, Fz, mu, B);
    // theoretical slip
    const d = max(0.05, 1 + kx), sx = kx / d, sy = ky / d;
    const px = B.Cx * sx, py = B.Cy * sy, g = hypot(px, py);
    if (g < 1e-6) { out.fx = 0; out.fy = 0.9 * cam * Fz; out.mz = 0; out.sat = 0; return; }
    const ux = px / g, uy = py / g, Dk = 1 / hypot(ux / B.Dx, uy / B.Dy);      // friction ellipse along slip direction
    const decay = 1 - t.fall * (1 - exp(-vs / t.kv)), D = Dk * 1.035;            // static -> kinetic
    const th = g / (3 * D), l = 1 - min(1, th);                                  // l = adhering fraction of patch
    const F = th < 1 ? D * ((1 - l * l * l) * (1 - (1 - decay) * (1 - l))) : D * decay;
    out.fx = F * ux; out.fy = F * uy + 0.9 * cam * Fz * l; out.mz = -F * uy * 0.036 * sqrt(Fz / t.Fz0) * 3 * l * l * l / (3 - 3 * (1 - l) + (1 - l) * (1 - l) + 0.02) * 1.0; out.sat = min(1.2, F / D);
  }
};
// ---------- 3. TMeasy (Rill) ----------
function tm(s, df0, sm, Fm, ss, Fs) {   // piecewise curve: rational rise, two parabolas, slide
  if (s <= 0) return 0;
  if (s < sm) { const p = s / sm; return df0 * s / (1 + p * (p + df0 * sm / Fm - 2)); }
  if (s < ss) { const s1 = sm + 0.5 * (ss - sm), q = (s - sm) / (ss - sm); return s < s1 ? Fm - 2 * (Fm - Fs) * q * q : Fs + 2 * (Fm - Fs) * (1 - q) * (1 - q); }
  return Fs;
}
const TMEASY = {
  id: 'tmeasy', name: 'TMeasy (Rill)', short: 'TMeasy',
  blurb: 'Generalised-slip handling model from vehicle-dynamics research. Clear peak and slide zones, very consistent when braking and turning together.',
  force(t, st, kx, ky, Fz, V, vs, mu, cam, dt, out) {
    basics(t, Fz, mu, B);
    const m = max(0.35, min(1, mu)), smx = 2.35 * B.Dx / B.Cx, smy = 2.6 * B.Dy / B.Cy, ssx = smx * 5.5, ssy = smy * 5.5, fs = 1 - t.fall * 0.95;
    const hx = smx / (smx + smy) + (B.Dx / B.Cx) / (B.Dx / B.Cx + B.Dy / B.Cy), hy = smy / (smx + smy) + (B.Dy / B.Cy) / (B.Dx / B.Cx + B.Dy / B.Cy);
    const a = kx / hx, b = ky / hy, s = hypot(a, b);
    if (s < 1e-7) { out.fx = 0; out.fy = 0.9 * cam * Fz; out.mz = 0; out.sat = 0; return; }
    const c = a / s, n = b / s, mix = (p, q) => hypot(p * c, q * n);
    const d0 = mix(B.Cx * hx, B.Cy * hy), sm = mix(smx / hx, smy / hy), FM = mix(B.Dx, B.Dy), sS = mix(ssx / hx, ssy / hy), F = tm(s, d0, sm, FM, sS, FM * fs);
    out.fx = F * c; out.fy = F * n + 0.9 * cam * Fz * max(0, 1 - s / sm);
    const q = s / (sm * 1.0), nL = q < 1 ? 0.17 * (1 - q) * (1 - q * 0.0) : -0.012 * exp(-(q - 1)) * (q - 1);
    out.mz = -F * n * nL * 0.2 * sqrt(Fz / t.Fz0); out.sat = min(1.2, s < sm ? F / FM : 1 + 0.05 * (s / sm - 1));
  }
};
// ---------- 4. LuGre averaged-lumped dynamic friction ----------
const LUGRE = {
  id: 'lugre', name: 'LuGre dynamic friction', short: 'LuGre', dynamic: true,
  blurb: 'Bristle deflection is a live state, not a curve lookup. Captures transients, stick-slip and standing starts that steady-state models approximate.',
  force(t, st, kx, ky, Fz, V, vs, mu, cam, dt, out) {
    basics(t, Fz, mu, B);
    const L = 0.115 * sqrt(Fz / t.Fz0) + 0.03, kap = 7 / (6 * L), zx0 = st.zx, zy0 = st.zy;
    // bristles are the longitudinal relaxation, so they see raw slip velocity; lateral keeps the carcass lag
    const vx = out.vsx, vy = V > 1 ? ky * V : ky * V + out.vsy * (1 - V), v = hypot(vx, vy), roll = max(0.02, V);
    const decay = 1 - t.fall * (1 - exp(-v / (t.kv * 1.0)));
    const mx = B.Dx * 1.17 * decay / Fz, my = B.Dy * 1.18 * decay / Fz;
    // sigma0 chosen so the linear range reproduces the measured slip stiffness: C = sigma0*Fz/kap
    const s0x = B.Cx / Fz * kap, s0y = B.Cy / Fz * kap;
    const g = v > 1e-6 ? 1 / hypot(vx / v / mx, vy / v / my) : mx, iv = v / g;
    // elasto-plastic breakaway (Dupont): bristles stay elastic until they near their break-away deflection
    const u = min(1.15, hypot(s0x * st.zx / mx, s0y * st.zy / my)), al = u * u * u;
    // implicit step of zdot = vr - al sigma0|vr|/g z - kap |wR| z  (unconditionally stable)
    st.zx = (st.zx + dt * vx) / (1 + dt * (al * s0x * iv + kap * roll)); st.zy = (st.zy + dt * vy) / (1 + dt * (al * s0y * iv + kap * roll));
    const dv = 0.0026 / (1 + v * 0.8); let fx = s0x * (st.zx + dv * (st.zx - zx0) / dt), fy = s0y * (st.zy + dv * (st.zy - zy0) / dt); const sat = hypot(fx / mx, fy / my); if (sat > 1) { fx /= sat; fy /= sat; }
    out.fx = fx * Fz; out.fy = fy * Fz + 0.9 * cam * Fz * max(0, 1 - sat); const l = max(0, 1 - sat); out.mz = -out.fy * 0.036 * sqrt(Fz / t.Fz0) * min(1, 2.2 * l); out.sat = min(1.2, sat);
  }
};
export const TYRE_MODELS = { mf: MF, brush: BRUSH, tmeasy: TMEASY, lugre: LUGRE };

// tread / carcass temperature. Q = sliding power + rolling hysteresis; shared by all models
export function tyreThermal(st, t, dt, Pslide, Fz, V, Tair, Troad, wet) {
  const cs = 5200, cb = 11500;                                   // J/K tread surface layer, carcass
  const hAir = (9 + 1.9 * V) * 0.55 * (wet ? 3 : 1), hRoad = Fz > 50 ? 26 * (wet ? 4 : 1) : 0, hSB = 62;
  const qs = 0.62 * Pslide - hAir * (st.Ts - Tair) - hRoad * (st.Ts - Troad) - hSB * (st.Ts - st.Tc);
  st.Ts += dt * qs / cs; st.Tc += dt * (hSB * (st.Ts - st.Tc) + t.crr * 0.75 * Fz * V - (2 + 0.18 * V) * (st.Tc - Tair)) / cb;
  if (st.Ts > 260) st.Ts = 260;
}
export function tempGrip(t, T) { const lo = t.Tlo, hi = t.Thi; if (T < lo) { const x = (lo - T) / t.Tw; return max(0.72, 1 - 0.11 * x * x); } if (T > hi) { const x = (T - hi) / t.Tw; return max(0.70, 1 - 0.14 * x * x); } return 1; }
