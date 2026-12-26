// writes data/validation.json for the in-game "how close is it?" table. usage: export.mjs model > out
import { CARS, resolve } from '../src/data/cars.js'; import { accel, vmax, brake, skid } from './validate.mjs';
const m = process.argv[2], r = (x, n = 1) => x === undefined ? null : +x.toFixed(n), o = {};
for (const c of CARS) { const s = resolve(c, {}), a = accel(s, m); o[c.id] = { t60: r(a.t60), t100: r(a.t100), qm: r(a.qm), trap: r(a.trap, 0), g: r(skid(s, m), 2), b60: r(brake(s, m, 60), 0), vmax: r(vmax(s, m), 0) }; }
console.log(JSON.stringify(o));
