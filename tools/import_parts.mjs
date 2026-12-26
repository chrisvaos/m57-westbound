// Packs the cars split by tools/import_parts.py into the game's body format. usage: node tools/import_parts.mjs DIR name ...
import fs from 'fs'; import { Bag, K, TG, wheel, pack, plateAt } from './build_cars.mjs'; import { frame } from './carkit.mjs'; import { OWNED } from './owned_cars.mjs';
const [dir, ...names] = process.argv.slice(2);
for (const name of names) { const S = OWNED[name], J = JSON.parse(fs.readFileSync(`${dir}/${name}.json`)), out = {}, T = new Bag();
  for (const lod of ['near', 'far', 'mini']) { const O = new Bag(); for (const p of J[lod]) { const g = TG[p.m], fine = lod === 'near'; if (g && !fine && p.m === 'clear') continue; const B = g && fine ? T : O, k = g ? fine ? g : { c: g.c, r: .06, m: 0 } : K[p.m], o = B.P.length / 3; for (let i = 0; i < p.V.length; i++) { B.P.push(p.V[i]); B.N.push(p.N[i]); } for (let i = 0; i < p.V.length / 3; i++) { B.C.push(...k.c); B.M.push(k.r, k.m, k.e || 0); } for (const i of p.I) B.I.push(o + i); }
    S.extra?.(O, lod === 'near' ? 0 : lod === 'far' ? 1 : 2, T, J); out[lod] = O; }
  pack(name, { near: out.near, clear: T, far: out.far, mini: out.mini, wheel: wheel(S.wheel, 0), wheelFar: wheel(S.wheel, 1) }, { L: S.L, W: S.W, H: S.H, foh: S.foh, wb: S.wb, R: S.wheel.R, w: S.wheel.w }); }
