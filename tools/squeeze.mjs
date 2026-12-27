// data/<route>/route.json and world/far.json -> the smaller files the game downloads: road.json, world/hills.json and world/l<i>_<j>.json (the 64 m hills, by 32 km square).
// Nothing is rounded: numbers are stored as differences from their neighbours, low bytes first, which deflates far better. test/squeeze.mjs compares every value. usage: node tools/squeeze.mjs
import fs from 'fs'; import zlib from 'zlib';
const dir = decodeURI(new URL('../data/', import.meta.url).pathname), W = { x: 4, y: 4, z: 4, oi: 4, lanes: 1, v: 1, fl: 1, join: 1, share: 1, pf: 1, pb: 1 }, S = { x: 1, y: 1, z: 1, oi: 1, e: 1, hl: 1, hr: 1 };
const read = (b, w, s) => { const u = zlib.inflateSync(Buffer.from(b, 'base64')), a = new Int32Array(u.length / w); for (let i = 0; i < a.length; i++) a[i] = w === 1 ? u[i] : w === 2 ? s ? u.readInt16LE(i * 2) : u.readUInt16LE(i * 2) : u.readInt32LE(i * 4); return a; };
const pack = (a, strides) => { const d = Int32Array.from(a); for (const k of strides) for (let i = d.length - 1; i >= k; i--) d[i] -= d[i - k]; let top = 0; const z = new Uint32Array(d.length); for (let i = 0; i < d.length; i++) { z[i] = (d[i] << 1) ^ (d[i] >> 31); if (z[i] > top) top = z[i]; } const p = top > 0xffffff ? 4 : top > 0xffff ? 3 : top > 0xff ? 2 : 1, o = Buffer.alloc(d.length * p); for (let q = 0; q < p; q++) for (let i = 0; i < d.length; i++) o[q * d.length + i] = z[i] >>> (8 * q); return { s: strides, p, b: zlib.deflateSync(o, { level: 9, memLevel: 9 }).toString('base64') }; };
const best = (b, w, s, tries) => { const a = read(b, w, s); let m = b, n = b.length; for (const t of tries) { const c = pack(a, t); if (c.b.length + 24 < n) { m = c; n = c.b.length + 24; } } return m; };
const size = f => zlib.gzipSync(fs.readFileSync(f)).length / 1e3 | 0;
for (const r of ['', ...fs.readdirSync(dir).filter(f => fs.existsSync(`${dir}${f}/route.json`)).map(f => f + '/')]) {
  const j = JSON.parse(fs.readFileSync(dir + r + 'route.json')), w = dir + r + 'world/', F = JSON.parse(fs.readFileSync(w + 'far.json')), hill = b => best(b, 2, 1, [[65], [65, 1], [1]]);
  for (const c of [j.wb, j.eb]) for (const k in c) if (typeof c[k] === 'string') c[k] = best(c[k], W[k] || 2, S[k], [[1], [1, 1], ...(k === 'SL' || k === 'SR' ? [[c.n], [c.n, 1], [c.n, 1, 1]] : [])]);
  fs.writeFileSync(dir + r + 'road.json', JSON.stringify(j)); const B = {}; for (const k in F.l1) { const [a, b] = k.split('_').map(q => Math.floor(q / 8)); (B[`l${a}_${b}`] ||= {})[k] = hill(F.l1[k]); }
  for (const k in F.l2) F.l2[k] = hill(F.l2[k]); F.l1 = Object.keys(F.l1); fs.writeFileSync(w + 'hills.json', JSON.stringify(F)); let most = 0; for (const b in B) { fs.writeFileSync(w + b + '.json', JSON.stringify(B[b])); most = Math.max(most, size(w + b + '.json')); }
  console.log((r || 'i70/').padEnd(14), `road ${size(dir + r + 'route.json')} -> ${size(dir + r + 'road.json')} KB, hills ${size(w + 'far.json')} -> ${size(w + 'hills.json')} KB and ${Object.keys(B).length} squares of up to ${most} KB`);
}
