// The three petrol cars: published power, and road-test times where a source has them.
import { HIDDEN, resolve } from '../src/data/cars.js'; import { Engine } from '../src/physics/engine.js'; import { accel } from './validate.mjs';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'ok  ' : 'BAD ', m); };
for (const c of HIDDEN) { const s = resolve(c, { tune: 's3', turbo: 'compound' }), D = new Engine(s.E).dyno(0, 15, 1200, s.E.nGov - 100, 100, .6), P = Math.max(...D.map(d => d.P)) * 1.34102, T = Math.max(...D.map(d => d.T)), hi = Math.max(...new Engine(s.E).dyno(3400, 5, 1200, s.E.nGov - 100, 100, .6).map(d => d.P)) * 1.34102, a = accel(s, 'mf');
  ok(Math.abs(P / c.pub.hp - 1) < .03 && Math.abs(T / c.pub.nm - 1) < .03, `${c.name}: ${P.toFixed(0)} hp (${c.pub.hp}), ${T.toFixed(0)} Nm (${c.pub.nm}), at 11,155 ft ${hi.toFixed(0)} hp`); ok(isFinite(a.t60) && a.t60 < 14, `   0-60 ${a.t60.toFixed(2)} s, quarter ${a.qm.toFixed(2)} @ ${a.trap.toFixed(1)}${c.pub.t60 ? ', tested ' + c.pub.t60[0] : c.pub.t100 ? ', 0-100 km/h published ' + c.pub.t100[0] : ''}`); }
process.exit(bad ? 1 : 0);
