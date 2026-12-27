// I-70 geometry: decodes data/route.json and answers "what is under this wheel?" for the physics.
// World frame: X east, Y up, Z south, metres. s = distance along the westbound centreline. d = lateral, + left of travel.
const { abs, min, max, floor, sqrt, hypot } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export async function unz(b64, T) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), st = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate')); return new T(await new Response(st).arrayBuffer());
}
// Numbers kept as differences (tools/squeeze.mjs): s = how far back each one looks, p = bytes in each, all the low bytes first.
export async function un(v, T) {
  if (typeof v === 'string') return unz(v, T);
  const u = await unz(v.b, Uint8Array), n = u.length / v.p, a = new Int32Array(n); for (let q = 0; q < v.p; q++) for (let i = 0, o = q * n; i < n; i++) a[i] |= u[o + i] << (8 * q); for (let i = 0; i < n; i++) a[i] = (a[i] >>> 1) ^ -(a[i] & 1);
  for (const k of v.s) for (let i = k; i < n; i++) a[i] += a[i - k]; return T.from(a);
}
const cum = (a, k) => { const o = new Float64Array(a.length); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; o[i] = s * k; } return o; };
const scale = (a, k) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * k; return o; };

export const LW = 3.6576; // 12 ft lane
const box = (a, k) => { const n = a.length, o = new Float32Array(n); let s = 0; for (let i = -k; i <= k; i++) s += a[clamp(i, 0, n - 1)]; for (let i = 0; i < n; i++) { o[i] = s / (2 * k + 1); s += a[min(n - 1, i + k + 1)] - a[max(0, i - k)]; } return o; };
// Soft ground. Rolling straight costs 0.15 g on the verge and 0.21 g beyond it (tests: 0.1 g on firm ground, about 0.45 g in loose gravel or thick brush).
// A tyre dragged sideways ploughs a furrow, which adds this share of its load on top of friction, so a broadside slide stops harder than braking does.
const DIG = [.45, .50];
export class Carriageway {
  static async load(j, step, top = {}) {
    const r = new Carriageway(); r.n = j.n; r.step = step; r.bare = !!top.bare; r.rails = top.reg === 'es'; /* the A-397 is railed at almost every drop */ r.FR = top.fr;
    const [x, y, z, lanes, v, fl, L, R, e, WL, join, SL, SR, oi] = await Promise.all([un(j.x, Int32Array), un(j.y, Int32Array), un(j.z, Int32Array), un(j.lanes, Uint8Array), un(j.v, Uint8Array), un(j.fl, Uint8Array), un(j.L, Uint16Array), un(j.R, Uint16Array), un(j.e, Int16Array), un(j.WL, Uint16Array), un(j.join, Uint8Array), un(j.SL, Uint16Array), un(j.SR, Uint16Array), un(j.oi, Int32Array)]);
    r.X = cum(x, 0.01); const yy = cum(y, 0.01); r.Z = yy.map(q => -q); r.Y = Float64Array.from(z, q => q / 1000); r.lanes = lanes; r.vlim = v; r.fl = fl; r.L = scale(L, .01); r.R = scale(R, .01); r.e = scale(e, 1e-4); r.WL = scale(WL, .01); r.join = join; r.oi = oi;
    const n = r.n, h = (a) => { const o = new Float32Array(n * 5); for (let k = 0; k < 5; k++) for (let i = 0; i < n; i++) o[i * 5 + k] = a[k * n + i] / 20 + (top.zb ?? 1000); return o; }; r.SL = h(SL); r.SR = h(SR);
    if (j.hl) { const [hl, hr, ct, ow, share, pf, pb] = await Promise.all([un(j.hl, Int16Array), un(j.hr, Int16Array), un(j.ct, Uint16Array), un(j.ow, Uint16Array), un(j.share, Uint8Array), un(j.pf, Uint8Array), un(j.pb, Uint8Array)]); Object.assign(r, { hl: scale(hl, .01), hr: scale(hr, .01), ct: scale(ct, .01), ow: scale(ow, .01), share, pf, pb, two: true }); }
    else { r.ct = r.ow = new Float32Array(n); r.share = r.pf = r.pb = new Uint8Array(n); r.two = false; }
    r.finish(); return r;
  }
  finish() {
    const n = this.n, s = this.step, H = this.H = new Float64Array(n), K = this.K = new Float32Array(n), G = this.G = new Float32Array(n); // H: heading, 0 = north, + clockwise. K: curvature + = left turn
    for (let i = 0; i < n; i++) { const a = max(0, i - 1), b = min(n - 1, i + 1); H[i] = Math.atan2(this.X[b] - this.X[a], -(this.Z[b] - this.Z[a])); G[i] = (this.Y[b] - this.Y[a]) / ((b - a) * s); }
    for (let i = 1; i < n; i++) { while (H[i] - H[i - 1] > Math.PI) H[i] -= 2 * Math.PI; while (H[i] - H[i - 1] < -Math.PI) H[i] += 2 * Math.PI; }
    for (let i = 0; i < n; i++) { const a = max(0, i - 1), b = min(n - 1, i + 1); K[i] = -(H[b] - H[a]) / ((b - a) * s); }
    this.WR = new Float32Array(n).fill(48); if (this.two && this.FR) { this.hairpins(); this.legs(); }
    if (!this.two) this.markings(); // two-lane highways ship with their painted edges already worked out
    // roadside protection, derived from the real terrain beside the road. Lateral offset from pavement edge, or 99 = none. type 1 rail, 2 concrete, 3 tunnel wall, 4 cable
    const br = this.bR = new Float32Array(n).fill(99), bl = this.bL = new Float32Array(n).fill(99), tr = this.tR = new Uint8Array(n), tl = this.tL = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const f = this.fl[i], z = this.Y[i], q = i * 5;
      if (f & 2) { br[i] = bl[i] = 0.05; tr[i] = tl[i] = 3; continue; }
      if (f & 1) { br[i] = bl[i] = 0.15; tr[i] = tl[i] = 2; continue; }
      // the high passes really have very little guardrail: only the outside of tight bends above a steep drop
      if (this.bare) { let k = 0; for (let m = max(0, i - 3); m <= min(n - 1, i + 3); m++) if (abs(K[m]) > abs(k)) k = K[m]; if (k > 1 / 55 && (this.SR[q + 1] < z - 2.5 || this.SR[q + 2] < z - 6)) { br[i] = .5; tr[i] = 1; } if (k < -1 / 55 && !this.join[i] && (this.SL[q + 1] < z - 2.5 || this.SL[q + 2] < z - 6)) { bl[i] = .5; tl[i] = 1; } continue; }
      if (this.two) { const g1 = this.rails ? 2.2 : 4, g2 = this.rails ? 4.5 : 9; if (this.SR[q + 1] < z - g1 || this.SR[q + 2] < z - g2) { br[i] = .5; tr[i] = 1; } if (!this.join[i] && (this.SL[q + 1] < z - g1 || this.SL[q + 2] < z - g2)) { bl[i] = .5; tl[i] = 1; } if (this.join[i] && this.vlim[i] >= 50 && this.WL[i] < 7.5) { bl[i] = max(.25, this.WL[i] / 2 - .3); tl[i] = 2; } continue; }
      if (this.SR[q + 2] < z - 1.8 || this.SR[q + 3] < z - 5 || this.SR[q + 3] > z + 7) { br[i] = 0.6; tr[i] = 1; }
      if (this.join[i]) { if (this.WL[i] < 7.5) { bl[i] = max(0.25, this.WL[i] / 2 - .3); tl[i] = 2; } else if (this.WL[i] < 17) { bl[i] = this.WL[i] / 2; tl[i] = 4; } else if (abs(this.SL[q + 4] - z) > 4) { bl[i] = .6; tl[i] = 1; } }
      else if (this.SL[q + 2] < z - 1.8 || this.SL[q + 3] < z - 5 || this.SL[q + 3] > z + 7) { bl[i] = 0.6; tl[i] = 1; }
    }
    const fix = (b, t) => { // close gaps under 80 m, drop stubs under 60 m, smooth offsets
      for (let i = 1; i < n; i++) if (!t[i] && t[i - 1]) { let k = i; while (k < n && !t[k] && k - i < 9) k++; if (k < n && k - i < 9) for (; i < k; i++) { t[i] = t[i - 1] === 3 || t[i - 1] === 2 ? 1 : t[i - 1]; b[i] = max(b[i - 1], .5) > 90 ? .6 : max(b[i - 1], .5); } }
      for (let i = 0; i < n; i++) if (t[i]) { let k = i; while (k < n && t[k]) k++; if (k - i < 6) for (let m = i; m < k; m++) if (t[m] < 2 || t[m] === 4) { t[m] = 0; b[m] = 99; } i = k; }
      const o = b.slice(); for (let i = 2; i < n - 2; i++) if (t[i]) { let s = 0, c = 0; for (let k = -2; k <= 2; k++) if (o[i + k] < 90) { s += o[i + k]; c++; } b[i] = min(o[i] + .4, s / c); } };
    fix(br, tr); fix(bl, tl);
  }
  // Painted edges. hl / hr = distance from the centreline to the left and right edge lines.
  // Lanes open and close on the right with long tapers; the left edge drifts slowly, so through lanes never jump.
  markings() {
    const n = this.n, N = Float32Array.from(this.lanes), old = box(N.map(v => v * LW / 2), 8), shL = this.L.map((v, i) => max(.5, v - old[i])), shR = this.R.map((v, i) => max(.7, v - old[i]));
    const runs = () => { const r = []; for (let i = 0; i < n;) { let k = i; while (k < n && N[k] === N[i]) k++; r.push([i, k, N[i]]); i = k; } return r; };
    for (let go = 1; go;) { go = 0; const r = runs(); for (let q = 0; q < r.length; q++) { const [a, b, v] = r[q], p = r[q - 1]?.[2] ?? r[q + 1]?.[2] ?? v, x = r[q + 1]?.[2] ?? p; if (b - a < 45 && (v > max(p, x) || v < min(p, x))) { N.fill(v > p ? max(p, x) : min(p, x), a, b); go = 1; break; } } } // ramp-side auxiliary scraps under 450 m
    const hl = this.hl = box(box(N.map(v => v * LW / 2), 18), 18), F = N.slice(); for (let i = 1; i < n; i++) if (N[i] > N[i - 1]) for (let k = 0; k < 12 && i + k < n; k++) F[i + k] = min(F[i + k], N[i - 1] + (N[i] - N[i - 1]) * k / 12); else if (N[i] < N[i - 1]) for (let k = 1; k <= 18 && i - k >= 0; k++) F[i - k] = min(F[i - k], N[i] + (N[i - 1] - N[i]) * k / 18);
    this.hr = F.map((v, i) => v * LW - hl[i]); this.lanes = Uint8Array.from(F, v => floor(v + .02)); for (let i = 0; i < n; i++) { const l = hl[i] + shL[i]; if (this.join[i]) this.WL[i] = max(.6, this.WL[i] + this.L[i] - l); this.L[i] = l; this.R[i] = this.hr[i] + shR[i]; }
  }
  at(s, o = {}) { // centreline sample with cubic smoothing
    const u = clamp(s / this.step, 0, this.n - 1.001), i = floor(u), f = u - i, st = this.step, lx = this.X[i + 1] - this.X[i], lz = this.Z[i + 1] - this.Z[i], sag = -this.K[i] * st * st * f * (1 - f) / 2, il = 1 / hypot(lx, lz);
    // left normal of chord in XZ (heading north -Z: left = -X): left = (lz, -lx)
    o.i = i; o.f = f; o.x = this.X[i] + lx * f + lz * il * sag; o.z = this.Z[i] + lz * f - lx * il * sag; o.h = this.H[i] + (this.H[i + 1] - this.H[i]) * f; o.y = this.height(i, f); o.k = this.K[i] + (this.K[i + 1] - this.K[i]) * f; o.g = this.G[i] + (this.G[i + 1] - this.G[i]) * f; o.e = this.e[i] + (this.e[i + 1] - this.e[i]) * f; o.L = this.L[i] + (this.L[i + 1] - this.L[i]) * f; o.R = this.R[i] + (this.R[i + 1] - this.R[i]) * f; o.hl = this.hl[i] + (this.hl[i + 1] - this.hl[i]) * f; o.hr = this.hr[i] + (this.hr[i + 1] - this.hr[i]) * f; o.ct = this.ct[i] + (this.ct[i + 1] - this.ct[i]) * f; o.ow = this.ow[i] + (this.ow[i + 1] - this.ow[i]) * f; o.lx = -Math.cos(o.h); o.lz = -Math.sin(o.h); return o;
  }
  height(i, f) { const a = this.Y[i], b = this.Y[i + 1], g0 = this.G[i] * this.step, g1 = this.G[i + 1] * this.step, f2 = f * f, f3 = f2 * f; return a * (2 * f3 - 3 * f2 + 1) + g0 * (f3 - 2 * f2 + f) + b * (3 * f2 - 2 * f3) + g1 * (f3 - f2); }
  // Which cross-section of the road a point sits on. Each survey point owns the line square to the road through it; the point lies between the two
  // lines it is ahead of and behind. Neighbours share a line, so sections meet edge to edge on both sides of a curve with no gap, overlap or step.
  locate(x, z, hint, o) {
    if (!this.TX) { this.TX = new Float64Array(this.n); this.TZ = new Float64Array(this.n); for (let k = 0; k < this.n; k++) { this.TX[k] = Math.sin(this.H[k]); this.TZ[k] = -Math.cos(this.H[k]); } }
    const { X, Z, TX, TZ, n } = this, st = this.step; let i = clamp(hint | 0, 0, n - 2), a = (x - X[i]) * TX[i] + (z - Z[i]) * TZ[i], b = (x - X[i + 1]) * TX[i + 1] + (z - Z[i + 1]) * TZ[i + 1], dir = 0;
    for (let k = 0; k < 400; k++) { if (a < 0 && i > 0 && dir <= 0) { i--; b = a; a = (x - X[i]) * TX[i] + (z - Z[i]) * TZ[i]; dir = -1; } else if (b >= 0 && i < n - 2 && dir >= 0) { i++; a = b; b = (x - X[i + 1]) * TX[i + 1] + (z - Z[i + 1]) * TZ[i + 1]; dir = 1; } else break; }
    const u = a - b > st * .05 ? clamp(a / (a - b), 0, 1) : a < 0 ? 0 : b > 0 ? 1 : .5, lx = X[i + 1] - X[i], lz = Z[i + 1] - Z[i], il = 1 / hypot(lx, lz), sag = -this.K[i] * st * st * u * (1 - u) / 2;
    let tx = TX[i] + (TX[i + 1] - TX[i]) * u, tz = TZ[i] + (TZ[i + 1] - TZ[i]) * u; const q = 1 / hypot(tx, tz); tx *= q; tz *= q;
    o.i = i; o.f = u; o.s = (i + u) * st; o.d = (x - X[i] - lx * u - lz * il * sag) * tz - (z - Z[i] - lz * u + lx * il * sag) * tx; o.tx = tx; o.tz = tz; return o;
  }
  // Cutting across the inside of a switchback: once another leg of the road is clearly nearer, follow that one.
  leg(x, z, i, c) { const j = this.closest(x, z); if (j < 0 || abs(j - i) < 5 || hypot(this.X[j] - x, this.Z[j] - z) > ((c.d > 0 ? this.cl : this.cr)?.[i] ? 1 : .6) * hypot(this.X[i] - x, this.Z[i] - z)) return false; c.i = min(j, this.n - 2); return true; }
  // Index of the closest point on any leg of the road, or -1 when none is within about 128 m. locate() only walks downhill from
  // its hint, so on switchbacks it can settle on the wrong leg; start it from here whenever the hint isn't already close by.
  closest(x, z) {
    const C = 64, key = (a, b) => a * 65536 + b; if (!this.cellMap) { const m = this.cellMap = new Map(); for (let i = 0; i < this.n; i++) { const k = key(Math.floor(this.X[i] / C), Math.floor(this.Z[i] / C)), l = m.get(k); if (l) l.push(i); else m.set(k, [i]); } }
    const a = Math.floor(x / C), b = Math.floor(z / C); let D = 1e12, r = -1; for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) { const l = this.cellMap.get(key(a + p, b + q)); if (l) for (const i of l) { const d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < D) { D = d; r = i; } } } return r;
  }
  // Roadside ground x metres outside the pavement edge (edge height y0): height, and slope per metre outward. The surveyed section is too coarse to show
  // that the ground in front of a barrier is graded nearly level (1V:10H or flatter in state design manuals), so it is graded here, and falls or rises to the survey behind it.
  // Inside a tight bend the roadside strips of neighbouring stations meet at the bend's centre. Stop them there and give the whole bend one height at that point,
  // so the ground has no step where they meet.
  hairpins() {
    const { n, K } = this, FR = this.FR, km = i => { let k = 0; for (let m = max(0, i - 5); m <= min(n - 1, i + 5); m++) { const v = K[m] * min(1, 1.17 - abs(i - m) / 6); if (abs(v) > abs(k)) k = v; } return k; }, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 1; i < n - 1; i++) { const k0 = km(i); if (abs(k0) < 1 / 58) continue; const sg = k0 > 0 ? 1 : -1; let b = i, gap = 0; for (let m = i + 1; m < n - 1 && gap < 4; m++) if (km(m) * sg > 1 / 58) { b = m; gap = 0; } else gap++;
      const S = sg > 0 ? this.SL : this.SR, WW = sg > 0 ? this.WL : this.WR, E = m => (sg > 0 ? this.L[m] : this.R[m]), old = (m, x) => { const W = WW[m], t = x / W, q = m * 5; let k = 0; while (k < 4 && t > FR[k]) k++; const y0 = this.Y[m] - this.e[m] * sg * E(m), t0 = k ? FR[k - 1] : 0, a = k ? S[q + k - 1] : y0; return t > 1 ? S[q + 4] : a + (S[q + k] - a) * (t - t0) / (FR[k] - t0); };
      let hc = 0, w = 0; for (let m = i; m <= b; m++) { const k = max(abs(km(m)), 1e-3), q = k * k; hc += old(m, max(1, .8 / k - E(m))) * q; w += q; } hc /= w;
      for (let m = i; m <= b; m++) { if (sg > 0 && this.join[m]) continue; const k = max(km(m) * sg, 1e-3), W = clamp(.8 / k - E(m), 1.5, WW[m]), u = ss(1 / 58, 1 / 42, k), h = FR.map(q => { const o = old(m, q * W); return o + (hc - o) * u * ss(.2, .85, q); }); for (let j = 0; j < 5; j++) S[m * 5 + j] = h[j]; WW[m] = W; }
      i = b; }
  }
  // Where a mountain road doubles back, the roadside strips of two legs would lie on top of each other and one could cover the other's pavement.
  // End each strip on the line where it meets the other leg's, and give both the same height there.
  legs() {
    const { n, FR, X, Z } = this, cl = this.cl = new Uint8Array(n), cr = this.cr = new Uint8Array(n), WL0 = this.WL.slice(), WR0 = this.WR.slice(), SL0 = this.SL.slice(), SR0 = this.SR.slice(), o = {};
    const old = (m, sg, x) => { const S = sg > 0 ? SL0 : SR0, W = sg > 0 ? WL0[m] : WR0[m], t = x / W, q = m * 5; let k = 0; while (k < 4 && t > FR[k]) k++; const y0 = this.Y[m] - this.e[m] * sg * (sg > 0 ? this.L[m] : this.R[m]), t0 = k ? FR[k - 1] : 0, a = k ? S[q + k - 1] : y0; return t > 1 ? S[q + 4] : a + (S[q + k] - a) * (t - t0) / (FR[k] - t0); };
    this.closest(X[0], Z[0]); const C = 64, cells = this.cellMap, far = i => { const a = Math.floor(X[i] / C), b = Math.floor(Z[i] / C); for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) for (const j of cells.get((a + p) * 65536 + b + q) || []) if (abs(j - i) > 3 && hypot(X[j] - X[i], Z[j] - Z[i]) < min(125, abs(j - i) * this.step * .8)) return true; return false; };
    for (let i = 0; i < n; i++) { if (!far(i)) continue; const hx = -Math.cos(this.H[i]), hz = -Math.sin(this.H[i]);
      for (const sg of [1, -1]) { if (sg > 0 && this.join[i]) continue; const W0 = sg > 0 ? WL0[i] : WR0[i], E = sg > 0 ? this.L[i] : this.R[i]; let W = 0, hB = 0;
        for (let x = .5; x <= W0; x += .5) { const px = X[i] + hx * sg * (E + x), pz = Z[i] + hz * sg * (E + x), j = this.closest(px, pz); if (j < 0 || abs(j - i) < 4) continue; this.locate(px, pz, j, o); if (abs(o.i - i) < 3) continue;
          const sb = o.d > 0 ? 1 : -1, m = o.f < .5 ? o.i : o.i + 1, xb = abs(o.d) - (sb > 0 ? this.L[m] : this.R[m]); if (xb < x && xb <= (sb > 0 ? WL0[m] : WR0[m])) { W = x; hB = old(m, sb, max(0, xb)); break; } }
        if (!W) continue; const S = sg > 0 ? this.SL : this.SR, hc = (old(i, sg, W) + hB) / 2; W = max(W, .6); for (let k = 0; k < 5; k++) { const h = old(i, sg, FR[k] * W), u = clamp((FR[k] - .15) / .85, 0, 1); S[i * 5 + k] = h + (hc - old(i, sg, W)) * u; } (sg > 0 ? this.WL : this.WR)[i] = W; (sg > 0 ? cl : cr)[i] = 1; } }
  }
  verge(i, f, side, x, y0) {
    const o = this.vq ||= {}, W = o.W = side > 0 ? this.WL[i] + (this.WL[i + 1] - this.WL[i]) * f : this.WR[i] + (this.WR[i + 1] - this.WR[i]) * f, S = side > 0 ? this.SL : this.SR, FR = this.FR, q = i * 5, t = x / W; let k = 0; while (k < 4 && t > FR[k]) k++;
    const v = j => j < 0 ? y0 : S[q + j] + (S[q + 5 + j] - S[q + j]) * f, t0 = k ? FR[k - 1] : 0, a = v(k - 1), b = v(k); o.in = t <= 1; o.m = o.in ? clamp((b - a) / ((FR[k] - t0) * W), -2.5, 2.5) : 0; o.h = o.in ? a + (b - a) * (t - t0) / (FR[k] - t0) : b;
    const B = side > 0 ? this.bL : this.bR, b0 = B[i], b1 = B[i + 1], w = (b0 < 90 ? 1 - f : 0) + (b1 < 90 ? f : 0); o.x1 = min(.9, W * .4); o.x2 = min(1.9, W * .6); if (w <= 0) return o;
    const at = b0 > 90 ? b1 : b1 > 90 ? b0 : b0 + (b1 - b0) * f, x1 = min(at + .3, W * .8), x2 = x1 + clamp((W - x1) * .8, .05, 1), g = clamp((v(0) - y0) / (FR[0] * W), -.1, .1); o.x1 = x1; o.x2 = x2; if (x >= x2) return o;
    const hs = y0 + g * x, u = x > x1 ? (x - x1) / (x2 - x1) : 0, c = u * u * (3 - 2 * u), dh = o.h - hs, ms = g + (o.m - g) * c + dh * 6 * u * (1 - u) / (x2 - x1); o.h += (hs + dh * c - o.h) * w; o.m = clamp(o.m + (ms - o.m) * w, -2.5, 2.5); return o;
  }
  // full wheel query
  surface(x, z, c) {
    const px = x, o = this.locate(x, z, c.i ?? 0, c), i = o.i, f = o.f, d = o.d, L = this.L[i] + (this.L[i + 1] - this.L[i]) * f, R = this.R[i] + (this.R[i + 1] - this.R[i]) * f, e = this.e[i] + (this.e[i + 1] - this.e[i]) * f, y = this.height(i, f), g = this.G[i] + (this.G[i + 1] - this.G[i]) * f; let h, m, kind = 0, rough = 0.0012, roll = 0, soft = 0, dig = 0, mu = 1, loose = 0;
    if (d <= L && d >= -R) {
      h = y - e * d; m = -e; const off = d > 0 ? d - this.hl[i] - this.ct[i] - this.ow[i] : -d - this.hr[i]; if (off > 0.25 && off < 0.65 && !(this.two && this.vlim[i] < 40)) { rough = 0.007; } if (off > .1) mu = .97; if (this.fl[f < .5 ? i : i + 1] & 8) { loose = 1; rough = .0035; roll = .010; mu = 1; } if (this.fl[i] & 4) rough = 0.0018; if (this.fl[i] & 1) rough = 0.002;
    } else { // roadside cross-section
      const side = d > 0 ? 1 : -1, E = side > 0 ? L : R, x = abs(d) - E, q = this.verge(i, f, side, x, y - e * side * E); h = q.h; m = q.m * side;
      if (q.in) { const gr = clamp((8 - x) / 3, 0, 1); kind = 1; rough = 0.016; roll = .05 + .02 * gr; soft = .13 + .16 * gr; dig = DIG[0]; mu = .56 - .06 * gr; } // loose gravel along the pavement, firmer ground past it. A UK review of errant vehicles puts unbraked slowing at about 0.1 g on good ground and up to 0.5 g on loose gravel
      else if (this.two && ((c.look = (c.look | 0) + 1) % 8 === 1 || (side > 0 ? this.cl : this.cr)?.[i]) && this.leg(px, z, i, c)) return this.surface(px, z, c);
      else { const on = side > 0 && this.join[i] && x < q.W + 18; if (on) m = 0; kind = on ? 0 : 1; mu = on ? 1 : .55; rough = on ? 0.0012 : 0.02; roll = on ? 0 : .06; soft = on ? 0 : .15; dig = on ? 0 : DIG[1]; }
    }
    // normal from longitudinal grade g (along travel) and lateral slope m (per metre to the left)
    const lx = o.tz, lz = -o.tx, nx = -(g * o.tx + m * lx), nz = -(g * o.tz + m * lz), il = 1 / sqrt(nx * nx + 1 + nz * nz);
    c.h = h; c.nx = nx * il; c.ny = il; c.nz = nz * il; c.kind = kind; c.mu = mu; c.rough = rough; c.roll = roll; c.soft = soft; c.dig = dig; c.loose = loose; return c;
  }
  // Body hull against the roadside barriers. Each wall has a height and a strength. The push grows with depth: steel rail and cable bend
  // up to about a metre, while against concrete and tunnel walls only the car's own bodywork crushes.
  barrier(car, cache, dt = .001) {
    const o = this.locate(car.p[0], car.p[2], cache.i ?? 0, cache), i = o.i, dL = this.bL[i] < 90 ? this.L[i] + this.bL[i] : 1e9, dR = this.bR[i] < 90 ? this.R[i] + this.bR[i] : 1e9;
    if (o.d < dL - 3 && o.d > 3 - dR) return 0; const r = car.R, lx = o.tz, lz = -o.tx, y0 = this.height(i, o.f); let hit = 0;
    const C = this.bcC ||= []; let n = 0, sum = 0, pm = 0;
    for (const h of car.H) { const b = h.b, px = r[0] * b[0] + r[1] * b[1] + r[2] * b[2], py = r[3] * b[0] + r[4] * b[1] + r[5] * b[2], pz = r[6] * b[0] + r[7] * b[1] + r[8] * b[2], d = o.d + px * lx + pz * lz, left = d > 0, pen = left ? d - dL : -d - dR; if (pen <= 0 || pen > 1.6) continue;
      const t = left ? this.tL[i] : this.tR[i], yy = car.p[1] + py - (y0 - this.e[i] * d); if (yy > (t === 3 ? 5 : t === 2 ? .9 : .82)) continue;
      const c = C[n] ||= {}; n++; c.b = b; c.pen = pen; c.t = t; c.sg = left ? -1 : 1; sum += pen + .01; pm = max(pm, pen);
    }
    // one push for the whole contact, shared by depth, so a corner with several points on the rail is not hit several times over
    for (let k = 0; k < n; k++) { const { b, pen, t, sg } = C[k], soft = t === 1 || t === 4, F = soft ? 1 + (t === 1 ? 6.5 : 4.5) * min(pm, 1) + 60 * max(0, pm - 1) : min(28, 2 + 38 * pm);
      hit = max(hit, car.contact(b, lx * sg, 0, lz * sg, pen, soft ? .28 : .38, car.m * 9.81 * F * (pen + .01) / sum, dt, .08));
    } return hit;
  }
}
export class Route {
  static async load(j) { const r = new Route(); Object.assign(r, { sections: j.sections, exits: j.exits, tunnels: j.tunnels, stateLine: j.stateLine, step: j.step, id: j.id || 'i70', roads: j.roads || null, nosemi: !!j.nosemi, dirt: j.id === 'kebler', summit: j.summit || null, reg: j.reg || '', sea: !!j.sea, kmh: !!j.kmh }); if (r.kmh) for (const q of r.roads) q.mp *= 1.609344; [r.wb, r.eb] = await Promise.all([Carriageway.load(j.wb, j.step, j), Carriageway.load(j.eb, j.step, j)]); r.wb.FR = r.eb.FR = j.fr;
    if (r.wb.two) { const a = r.wb, b = r.eb; for (let i = 0; i < b.n; i++) if (b.share[i]) { const k = b.oi[i]; b.bL[i] = a.bR[k]; b.tL[i] = a.tR[k]; b.bR[i] = a.bL[k]; b.tR[i] = a.tL[k]; } } return r; }
  milepost(s) { if (this.roads) { const r = this.roads.find(q => s < q.s1) || this.roads[this.roads.length - 1]; return { state: r.road, mp: r.mp + r.dir * (s - r.s0) / (this.kmh ? 1000 : 1609.344) }; } return s < this.stateLine ? { state: 'CO', mp: (this.stateLine - s) / 1609.344 - 0.9 } : { state: 'UT', mp: 231.7 - (s - this.stateLine) / 1609.344 }; }
}
