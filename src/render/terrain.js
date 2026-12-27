// Streams the baked USGS terrain: 16 m grid beside the road, 64 m mid field, 512 m vistas, all draped with aerial imagery.
import * as THREE from 'three';
import { unz, un } from '../world/road.js';
const T1 = 4096, T0 = 1024, T2 = 32768, { floor, max, min, hypot, abs } = Math;
export const U = { beam: { value: new THREE.Vector4(0, 0, 0, 0) }, bdir: { value: new THREE.Vector2(0, -1) }, snow: { value: 0 }, wet: { value: 0 }, time: { value: 0 }, box: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, boxB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, org: { value: new THREE.Vector3() }, night: { value: 0 }, tone: { value: 0 }, eu: { value: 0 } };
const dq = (a, zb = 1000) => { const q = new Float32Array(4225); const c = new Int32Array(4225); for (let r = 0; r < 65; r++) { let v = 0; for (let k = 0; k < 65; k++) { const i = r * 65 + k; if (k === 0) v = (r ? c[(r - 1) * 65] : 0) + a[i]; else v += a[i]; c[i] = v; q[i] = v / 10 + zb; } } return q; };
export const NOISE = `uniform float uTone;
float h21(vec2 p){p=mod(p,1024.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.25+vn(p*4.1+3.)*.15+vn(p*8.3)*.1;}
vec3 toneG(vec3 c){float l=dot(c,vec3(.3,.59,.11));vec3 r=mix(vec3(l),c,1.28)*1.22/(1.+2.7*pow(l,1.5))+.010;return mix(r,dot(r,vec3(.3,.59,.11))*vec3(1.20,.97,.68),.60*smoothstep(.12,.40,l)*(1.-uTone));}`;
// Low-beam pattern painted onto near-horizontal surfaces, where a point light at bumper height grazes out.
export const BEAM = `uniform vec4 uBeam;uniform vec2 uBdir;float beamK(vec3 w){vec3 v=w-uBeam.xyz;float a=dot(v.xz,uBdir),l=v.x*uBdir.y-v.z*uBdir.x;if(uBeam.w<=0.||a<.3)return 0.;float g=l/(a+1.5);return uBeam.w*smoothstep(.3,7.,a)*exp(-g*g*9.)/(1.+pow(a/30.,2.))*(1.-smoothstep(60.,120.,a))*(1.-smoothstep(.2,2.2,v.y));}`;
function groundMaterial(map, detail) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSnow: U.snow, uWet: U.wet, uBox: U.box, uBoxB: U.boxB, uOrg: U.org, uBeam: U.beam, uBdir: U.bdir, uTone: U.tone });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vNw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vNw=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vNw;uniform float uSnow,uWet;uniform vec3 uOrg;uniform vec4 uBox[4],uBoxB[4];' + NOISE + BEAM)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*beamK(vW);')
      .replace('#include <map_fragment>', `#include <map_fragment>
      ${detail ? `for(int i=0;i<4;i++){vec2 q=vW.xz-uBox[i].xy;vec2 d=uBox[i].zw;float a=dot(q,d),l=q.x*d.y-q.y*d.x;if(uBoxB[i].x>0.&&abs(a)<uBoxB[i].x&&abs(l)<uBoxB[i].y&&vW.y<uBoxB[i].z)discard;}` : ''}
      vec2 wp=vW.xz+mod(uOrg.xz,1024.);float dist=length(vW-cameraPosition);
      ${detail ? `float k=1.-smoothstep(60.,900.,dist);float n=fbm(wp*.35)*.6+fbm(wp*1.9)*.4;diffuseColor.rgb*=mix(1.,.62+n*.78,k*.85);
      float sl=1.-smoothstep(.60,.80,vNw.y);if(sl>.01){vec3 bc=texture2D(map,vMapUv,5.).rgb;float bl=dot(bc,vec3(.3,.59,.11));vec3 rc=mix(vec3(bl),bc,.55)*.35+vec3(.150,.108,.078)*(.55+bl*1.6);float hz=dot(wp,vec2(.61,.79)),bd=fbm(vec2(vW.y*.16+fbm(wp*.013)*2.5,hz*.004)),bf=vn(vec2(vW.y*1.1+fbm(wp*.05)*2.,hz*.03)),jt=vn(vec2(hz*.42,vW.y*.05)),gr=vn(vec2(hz*2.3,vW.y*2.9));rc*=(.52+bd*.62+bf*.26*k+(jt-.5)*.42*k+(gr-.5)*.32*(1.-smoothstep(30.,260.,dist)));diffuseColor.rgb=mix(diffuseColor.rgb,rc,sl*.88);}` : ''}
      diffuseColor.rgb=toneG(diffuseColor.rgb);
      float sn=uSnow*smoothstep(.55,.8,vNw.y+(fbm(wp*.02)-.5)*.25);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.94)*(.9+.1*vn(wp*.8)),sn*.93);diffuseColor.rgb*=1.-uWet*.22;`);
  }; m.customProgramCacheKey = () => 'g' + detail; return m;
}
const loadTex = async b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); const b = new Blob([u], { type: 'image/jpeg' }), im = await createImageBitmap(b, { imageOrientation: 'flipY' }), t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; t.im = im; return t; };

function gridGeo(H, cell, uv, skirt, omit) { // H 65x65 row = north index; vertex local x = c*cell, z = -r*cell
  const n = 65, V = n * n, sk = 4 * n, P = new Float32Array((V + sk) * 3), N = new Float32Array((V + sk) * 3), T = new Float32Array((V + sk) * 2), I = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const i = r * n + c, h = H[i]; P[i * 3] = c * cell; P[i * 3 + 1] = h; P[i * 3 + 2] = -r * cell; const a = H[r * n + max(0, c - 1)], b = H[r * n + min(64, c + 1)], d = H[max(0, r - 1) * n + c], e = H[min(64, r + 1) * n + c], sx = (c === 0 || c === 64 ? 1 : 2) * cell, sz = (r === 0 || r === 64 ? 1 : 2) * cell; let nx = -(b - a) / sx, nz = (e - d) / sz; const l = 1 / hypot(nx, 1, nz); N[i * 3] = nx * l; N[i * 3 + 1] = l; N[i * 3 + 2] = nz * l; T[i * 2] = uv[0] + c * uv[2]; T[i * 2 + 1] = uv[1] + r * uv[2]; }
  for (let r = 0; r < 64; r++) for (let c = 0; c < 64; c++) { if (omit && omit(c, r)) continue; const a = r * n + c, b = a + 1, d = a + n, e = d + 1; if ((r + c) & 1) I.push(a, b, d, b, e, d); else I.push(a, b, e, a, e, d); }
  const edge = [k => k, k => 64 * n + k, k => k * n, k => k * n + 64]; edge.forEach((f, q) => { for (let k = 0; k < n; k++) { const s = V + q * n + k, i = f(k); P[s * 3] = P[i * 3]; P[s * 3 + 1] = P[i * 3 + 1] - skirt; P[s * 3 + 2] = P[i * 3 + 2]; for (let w = 0; w < 3; w++) N[s * 3 + w] = N[i * 3 + w]; T[s * 2] = T[i * 2]; T[s * 2 + 1] = T[i * 2 + 1]; if (k < 64) { const j = f(k + 1), t = s + 1; if (omit && omit(q === 3 ? 63 : q === 2 ? 0 : k, q === 0 ? 0 : q === 1 ? 63 : k)) continue; I.push(i, j, s, j, t, s, i, s, j, j, s, t); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
export class Terrain {
  constructor(scene, base) { this.scene = scene; this.base = base; this.root = new THREE.Group(); scene.add(this.root); this.near = new Map(); this.far = new Map(); this.tex = new Map(); this.busy = 0; this.org = { x: 0, z: 0 }; this.quality = 1; }
  async init(far) { this.F = await far; this.zb = this.F.zb ?? 1000; this.nearSet = new Set(this.F.near); this.l1 = new Set(this.F.l1); this.hills = new Map(); }
  // The 64 m hills come by 32 km square, as you get near them.
  async hill(k, i, j) { const n = `l${i}_${j}`; let p = this.hills.get(n); if (!p) { p = fetch(`${this.base}${n}.json`).then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); }); p.catch(() => this.hills.delete(n)); this.hills.set(n, p); } return un((await p)[k], Int16Array); }
  // Tiles ship in packs of five, in route order; the last dozen packs stay in memory.
  async tile(name) { const n = this.F.packs[name]; if (n === undefined) throw new Error('no tile ' + name); this.packs ||= new Map(); let p = this.packs.get(n); if (p) this.packs.delete(n); else { p = fetch(`${this.base}p${n}.json`).then(r => { if (!r.ok) throw new Error('pack ' + n + ' ' + r.status); return r.json(); }); p.catch(() => this.packs.delete(n)); } this.packs.set(n, p); if (this.packs.size > 12) this.packs.delete(this.packs.keys().next().value); return (await p)[name]; }
  setOrigin(x, z) { this.org.x = x; this.org.z = z; U.org.value.set(x, 0, z); this.root.children.forEach(m => this.pos(m)); }
  pos(m) { m.position.set(m.userData.x - this.org.x, 0, m.userData.z - this.org.z); m.updateMatrixWorld(); }
  add(g, mat, x, z) { const m = new THREE.Mesh(g, mat); m.userData = { x, z }; m.matrixAutoUpdate = true; this.pos(m); this.root.add(m); return m; }
  farTex(i, j) { const k = i + '_' + j; if (!this.tex.has(k)) this.tex.set(k, this.tile(`f_${i}_${j}`).then(q => loadTex(q.jpg)).then(t => groundMaterial(t, 0)).catch(() => new THREE.MeshLambertMaterial({ color: 0x6b6a52 }))); return this.tex.get(k); }
  async loadNear(k) {
    const [i, j] = k.split('_').map(Number), e = { i, j, state: 0, meshes: [], l0: new Map(), H0: {}, k }; this.near.set(k, e); this.busy++;
    try {
      const { d, jpg } = await this.tile('t_' + k), t = await loadTex(jpg); e.H = dq(await unz(d.h, Int16Array), this.zb); e.lc = await unz(d.lc, Uint8Array); e.b = d.b; e.mat = groundMaterial(t, 1); e.tex = t;
      await Promise.all(Object.entries(d.l0).map(async ([q, v]) => { e.H0[q] = dq(await unz(v, Int16Array), this.zb); })); if (this.cw) await this.tuck(e, i, j);
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(t.im, 0, 0, 128, 128); e.px = cx.getImageData(0, 0, 128, 128).data; e.state = 1;
    } catch (err) { console.warn('tile', k, err.message); this.near.delete(k); e.dead = true; } this.busy--;
  }
  // Between the legs of a switchback the 16 m ground grid can rise through the graded roadside. Keep it just below the road and its verges.
  async tuck(e, i, j) {
    const w = this.cw, o = {}; w.closest(w.X[0], w.Z[0]); for (const q in e.H0) { const x0 = i * T1 + +q[0] * T0, z0 = -(j * T1 + +q[1] * T0), H = e.H0[q]; let any = false; for (let a = floor(x0 / 64) - 1; a <= floor((x0 + T0) / 64) + 1 && !any; a++) for (let b = floor((z0 - T0) / 64) - 1; b <= floor(z0 / 64) + 1; b++) if (w.cellMap.has(a * 65536 + b)) { any = true; break; } if (!any) continue;
      for (let v = 0; v < 65; v++) for (let u = 0; u < 65; u++) { const x = x0 + u * T0 / 64, z = z0 - v * T0 / 64, k = w.closest(x, z); if (k < 0 || w.fl[k] & 3) continue; w.locate(x, z, k, o); const m = o.i, s = o.d > 0 ? 1 : -1, E = s > 0 ? w.L[m] : w.R[m], c = abs(o.d) - E, W = s > 0 ? w.WL[m] : w.WR[m]; if ((W > 47 && c > W - 2) || c > W + 3 || (s > 0 && w.join[m])) continue; const y0 = w.height(m, o.f) - w.e[m] * s * min(abs(o.d), E), g = k => k <= 0 ? y0 - w.e[m] * s * k : w.verge(m, o.f, s, min(k, W), y0).h, y = min(g(c - 12), g(c - 6), g(c), g(c + 6), g(c + 12)) - (c < 14 ? 1.4 : .6), n = v * 65 + u; if (H[n] > y) H[n] = y; }
      await new Promise(r => setTimeout(r, 0)); }
  }
  dispose() { this.root.removeFromParent(); this.root.traverse(m => m.geometry?.dispose()); for (const e of this.near.values()) { e.tex?.dispose(); e.tex?.im?.close?.(); e.mat?.dispose(); } for (const p of this.tex.values()) p.then(m => { m.map?.dispose(); m.map?.im?.close?.(); m.dispose(); }); this.near.clear(); this.far.clear(); this.tex.clear(); this.l2 = null; this.packs = null; this.hills = new Map(); }
  height(x, z) { // best available ground height
    const i = floor(x / T1), j = floor(-z / T1), e = this.near.get(i + '_' + j); if (!e || !e.H) return null; const lx = x - i * T1, ly = -z - j * T1, a = floor(lx / T0), b = floor(ly / T0), h0 = e.H0[`${a}${b}`]; const H = h0 || e.H, c = h0 ? 16 : 64, u = (h0 ? lx - a * T0 : lx) / c, v = (h0 ? ly - b * T0 : ly) / c, p = min(63, floor(u)), q = min(63, floor(v)), f = u - p, g = v - q, o = q * 65 + p; return H[o] * (1 - f) * (1 - g) + H[o + 1] * f * (1 - g) + H[o + 65] * (1 - f) * g + H[o + 66] * f * g;
  }
  loaded(x, z) { const k = floor(x / T1) + '_' + floor(-z / T1), e = this.near.get(k); return !this.nearSet.has(k) || !!(e && e.px); }
  color(x, z, out) { const i = floor(x / T1), j = floor(-z / T1), e = this.near.get(i + '_' + j); if (!e || !e.px) { out[0] = .32; out[1] = .3; out[2] = .22; return 52; } const u = min(127, floor((x - i * T1) / 32)), v = min(127, floor((-z - j * T1) / 32)), q = (v * 128 + u) * 4; out[0] = e.px[q] / 255; out[1] = e.px[q + 1] / 255; out[2] = e.px[q + 2] / 255; return e.lc[v * 128 + u]; }
  // call once per frame; does a bounded amount of work
  update(x, z, dirx = 0, dirz = 0) {
    const R = 11000 * this.quality, ci = floor(x / T1), cj = floor(-z / T1), want = []; const rr = Math.ceil(R / T1);
    for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) { const i = ci + a, j = cj + b, k = i + '_' + j, dx = max(abs(x - (i + .5) * T1) - T1 / 2, 0), dz = max(abs(-z - (j + .5) * T1) - T1 / 2, 0), d = hypot(dx, dz); if (d > R) continue; if (this.nearSet.has(k)) want.push([d, k, 1]); else if (this.l1.has(k)) want.push([d, k, 0]); }
    want.sort((p, q) => p[0] - q[0]); let work = 0;
    for (const [d, k, near] of want) {
      if (near) {
        const e = this.near.get(k); if (!e) { if (this.busy < 3) this.loadNear(k); continue; } if (e.state < 1) continue;
        const det = d < 3800 * this.quality;
        if (e.mode !== det && work < 1) { work++; if (e.mesh) { this.root.remove(e.mesh); e.mesh.geometry.dispose(); } e.mesh = this.add(gridGeo(e.H, 64, [0, 0, 1 / 64], 90, det ? (c, r) => e.H0[`${c >> 4}${r >> 4}`] : null), e.mat, e.i * T1, -e.j * T1); e.mode = det; if (!det) { for (const m of e.l0.values()) { this.root.remove(m); m.geometry.dispose(); } e.l0.clear(); } }
        if (e.mode) for (const q in e.H0) if (!e.l0.has(q) && work < 3) { work++; const a = +q[0], b = +q[1], m = this.add(gridGeo(e.H0[q], 16, [a / 4, b / 4, 1 / 256], 25), e.mat, e.i * T1 + a * T0, -(e.j * T1 + b * T0)); m.receiveShadow = false; e.l0.set(q, m); }
      } else if (!this.far.has(k) && work < 2) {
        work++; const e = { }; this.far.set(k, e); const [i, j] = k.split('_').map(Number), fi = floor(i / 8), fj = floor(j / 8); Promise.all([this.hill(k, fi, fj), this.farTex(fi, fj)]).then(([a, mat]) => { if (this.far.get(k) !== e) return; e.mesh = this.add(gridGeo(dq(a, this.zb), 64, [(i - fi * 8) / 8, (j - fj * 8) / 8, 1 / 512], 90), mat, i * T1, -j * T1); }).catch(() => setTimeout(() => { if (this.far.get(k) === e) this.far.delete(k); }, 3000)); // asked for again
      }
    }
    const f2 = 55000; if (!this.l2) { this.l2 = new Map(); }
    for (const k in this.F.l2) { const [i, j] = k.split('_').map(Number), d = hypot(max(abs(x - (i + .5) * T2) - T2 / 2, 0), max(abs(-z - (j + .5) * T2) - T2 / 2, 0)); if (d < f2 && !this.l2.has(k)) { const e = {}; this.l2.set(k, e); Promise.all([un(this.F.l2[k], Int16Array), this.farTex(i, j)]).then(([a, mat]) => { const o = (c, r) => { const q = (i * 8 + (c >> 3)) + '_' + (j * 8 + (r >> 3)); return this.nearSet.has(q) || this.l1.has(q); }; const H = dq(a, this.zb); e.mesh = this.add(gridGeo(H, 512, [0, 0, 1 / 64], 260, o), mat, i * T2, -j * T2); }); } else if (d > f2 + 25000 && this.l2.has(k)) { const e = this.l2.get(k); if (e.mesh) { this.root.remove(e.mesh); e.mesh.geometry.dispose(); this.l2.delete(k); } } }
    for (const [k, e] of this.near) { const d = hypot(max(abs(x - (e.i + .5) * T1) - T1 / 2, 0), max(abs(-z - (e.j + .5) * T1) - T1 / 2, 0)); if (d > R + 3000 && e.state) { for (const m of [e.mesh, ...e.l0.values()]) if (m) { this.root.remove(m); m.geometry.dispose(); } e.tex.dispose(); e.tex.im.close?.(); e.mat.dispose(); this.near.delete(k); this.onDrop?.(e); } }
    for (const [k, e] of this.far) if (e.mesh) { const [i, j] = k.split('_').map(Number); if (hypot(x - (i + .5) * T1, -z - (j + .5) * T1) > R + 7000) { this.root.remove(e.mesh); e.mesh.geometry.dispose(); this.far.delete(k); } }
  }
  ready(x, z) { const i = floor(x / T1), j = floor(-z / T1); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (i + a) + '_' + (j + b); if (this.nearSet.has(k)) { const e = this.near.get(k); if (!e || e.mode === undefined || (e.mode && e.l0.size < Object.keys(e.H0).length)) return false; } } return true; }
}
