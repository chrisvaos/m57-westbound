// The small road and hill files hold exactly the numbers of the files they were made from (tools/squeeze.mjs).
import fs from 'fs'; import { unz, un } from '../src/world/road.js';
const D = decodeURI(new URL('../data/', import.meta.url).pathname), J = f => JSON.parse(fs.readFileSync(D + f)), W = { x: Int32Array, y: Int32Array, z: Int32Array, oi: Int32Array, e: Int16Array, hl: Int16Array, hr: Int16Array, lanes: Uint8Array, v: Uint8Array, fl: Uint8Array, join: Uint8Array, share: Uint8Array, pf: Uint8Array, pb: Uint8Array };
let bad = 0, n = 0; const eq = (a, b, m) => { let ok = a.length === b.length && a.constructor === b.constructor; for (let i = 0; ok && i < a.length; i++) ok = a[i] === b[i]; n += a.length; if (!ok) { bad++; console.log('BAD ', m); } }, same = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('BAD ', m); } };
for (const r of ['', ...fs.readdirSync(D).filter(f => fs.existsSync(`${D}${f}/route.json`)).map(f => f + '/')]) {
  const a = J(r + 'route.json'), b = J(r + 'road.json'); same(Object.keys(a), Object.keys(b), r + ' keys');
  for (const k in a) if (k === 'wb' || k === 'eb') { same(Object.keys(a[k]), Object.keys(b[k]), r + k); for (const q in a[k]) if (typeof a[k][q] === 'string') { const T = W[q] || Uint16Array; eq(await unz(a[k][q], T), await un(b[k][q], T), `${r}${k}.${q}`); } else same(a[k][q], b[k][q], r + k + q); } else same(a[k], b[k], r + k);
  const F = J(r + 'world/far.json'), H = J(r + 'world/hills.json'), S = {}; for (const k in F) if (k !== 'l1' && k !== 'l2') same(F[k], H[k], r + 'hills ' + k); same(Object.keys(F.l1), H.l1, r + 'hill list'); same(Object.keys(F.l2), Object.keys(H.l2), r + 'vista list');
  for (const k in F.l2) eq(await unz(F.l2[k], Int16Array), await un(H.l2[k], Int16Array), r + 'vista ' + k);
  for (const k in F.l1) { const [i, j] = k.split('_').map(q => Math.floor(q / 8)), f = `${r}world/l${i}_${j}.json`; eq(await unz(F.l1[k], Int16Array), await un((S[f] ||= J(f))[k], Int16Array), r + 'hill ' + k); }
}
console.log(bad ? bad + ' BAD' : `squeeze: all ${n.toLocaleString('en-US')} numbers match`); process.exit(bad ? 1 : 0);
