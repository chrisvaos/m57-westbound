// Where does the ground step under a wheel? Walks out sideways from each bonus road. node test/jump.mjs name...
import fs from 'fs'; import { Route } from '../src/world/road.js';
for (const n of process.argv.slice(2)) { const cw = (await Route.load(JSON.parse(fs.readFileSync(new URL('../data/' + n + '/route.json', import.meta.url))))).wb, H = [], c = { i: 0 };
  for (let i = 20; i < cw.n - 20; i++) { const o = cw.at(i * 10), nx = -Math.cos(o.h), nz = -Math.sin(o.h); for (const sg of [-1, 1]) { let p = null; c.i = i; for (let d = 0; d < 26; d += .1) { cw.surface(o.x + nx * d * sg, o.z + nz * d * sg, c); if (p !== null) { const j = Math.abs(c.h - p); if (j > .35) H.push([j.toFixed(2), i, (d * sg).toFixed(1), 'at ' + c.i, 'r' + (1 / cw.K[i]).toFixed(0)]); } p = c.h; } } }
  H.sort((a, b) => b[0] - a[0]); console.log(n, H.length, H.slice(0, 14).map(h => h.join(' ')).join(' | ')); }
