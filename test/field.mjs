// The four kinds of rival field: every build must resolve, and Mixed must really be mixed.
import { CARS, defaultBuild, resolve, rivalBuild } from '../src/data/cars.js'; import { Engine } from '../src/physics/engine.js';
const mine = { ...defaultBuild(), tune: 'dud2r', exhaust: 'pipe', fuel: 'r90', trans: 'xhp3', tyres: 'track' }; let bad = 0;
for (const match of ['same', 'mixed', 'tyres', 'stock']) for (const section of [0, 1, 5]) { const cfg = { match, section, car: 'e90us', build: mine }, out = []; for (let i = 0; i < 5; i++) { const c = CARS[(i * 3 + 5 + section) % CARS.length], b = rivalBuild(cfg, c, i), D = new Engine(resolve(c, b).E).dyno(0, 15, 1200, 4600, 200, 1); out.push(`${c.name} ${b.tune}/${b.tyres} ${(Math.max(...D.map(d => d.P)) * 1.341).toFixed(0)}hp`); }
  const kinds = new Set(out.map(o => o.split(' ').at(-2))).size, ok = match === 'mixed' ? kinds >= 4 : kinds === 1; if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', match, section, out.join(' | ')); }
process.exit(bad ? 1 : 0);
