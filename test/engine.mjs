import { Engine } from '../src/physics/engine.js'; import { CARS, resolve, carBy } from '../src/data/cars.js';
const show = (car, b, alt = 0) => { const r = resolve(carBy(car), b), d = new Engine(r.E).dyno(alt), T = d.reduce((a, x) => x.T > a.T ? x : a), P = d.reduce((a, x) => x.P > a.P ? x : a);
  console.log(`${car} ${JSON.stringify(b)} alt ${alt}: ${T.T.toFixed(0)} Nm (${(T.T * .7376).toFixed(0)} lb-ft) @${T.n}  ${(P.P * 1.341).toFixed(0)} hp @${P.n}  whp~${(P.P * 1.341 * .86).toFixed(0)}/${(T.T * .7376 * .86).toFixed(0)} boost ${P.boost.toFixed(2)}/${T.boost.toFixed(2)} lam ${P.lam.toFixed(2)} egt ${P.egt.toFixed(0)} lim ${T.lim}|${P.lim}`); return d; };
for (const c of CARS) show(c.id, {});
for (const a of [1750, 2500, 3400]) show('e90us', {}, a);
show('e90us', { tune: 's1' }); show('e90us', { tune: 's2' }); show('e90us', { tune: 's2', exhaust: 'pipe', ic: 'wagner' }); show('e90us', { tune: 's2', exhaust: 'pipe', ic: 'wagner' }, 3400);
show('e90us', { tune: 's3', exhaust: 'pipe', ic: 'wagner', turbo: 'hybrid', fuel: 'dual' }); show('e90us', { tune: 's4', exhaust: 'pipe', ic: 'wagner', turbo: 'compound', fuel: 'big' }); show('e46', { tune: 's1' }); show('e46', { tune: 's3', turbo: 'hybrid', fuel: 'dual', exhaust: 'pipe' });
console.log(show('e90us', {}).filter((_, i) => i % 3 == 0).map(x => `${x.n}:${x.T.toFixed(0)}Nm b${x.boost.toFixed(2)} l${x.lam.toFixed(2)} ${x.lim}`).join('  '));
