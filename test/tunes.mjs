// Every named tune, with the parts its tuner asks for, against the figure they publish.
import { Engine } from '../src/physics/engine.js'; import { CARS, resolve } from '../src/data/cars.js'; import { NAMED } from '../src/data/tunes.js';
let bad = 0; const pk = (c, b) => { const r = resolve(c, b), D = new Engine(r.E).dyno(0, 15, 1200, r.E.nGov); return { hp: Math.max(...D.map(d => d.P)) * 1.34102, nm: Math.max(...D.map(d => d.T)), lim: D.reduce((a, d) => d.P > a.P ? d : a).lim }; };
for (const t of NAMED) for (const e of t.eng) { const c = CARS.find(c => c.engine === e), m = pk(c, { ...t.need, tune: t.id }), a = m.hp / t.hp - 1, b = m.nm / t.nm - 1, ok = Math.abs(a) < .05 && Math.abs(b) < .05; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${c.id.padEnd(6)}${t.name.padEnd(42)} ${m.hp.toFixed(0)} hp (${t.hp.toFixed(0)}) ${(m.nm * .7376).toFixed(0)} lb-ft (${(t.nm * .7376).toFixed(0)})  ${(a * 100).toFixed(1)}% ${(b * 100).toFixed(1)}% ${m.lim}`); }
process.exit(bad ? 1 : 0);
