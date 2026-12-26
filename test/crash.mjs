// Crash behaviour: drive off the real road at speed and record how long the car is airborne, how fast it spins and when it stops.
import fs from 'fs'; import { Route } from '../src/world/road.js'; import { Vehicle } from '../src/physics/vehicle.js'; import { CARS, resolve, defaultBuild, carBy } from '../src/data/cars.js';
const route = await Route.load(JSON.parse(fs.readFileSync(new URL('../data/route.json', import.meta.url)))), cw = route.wb, road = (x, z, c) => cw.surface(x, z, c);
const sites = []; for (let s = 1200; s < cw.n * 10 - 2000; s += 13550) sites.push(s); const [part, parts] = (process.argv[2] || '0/1').split('/').map(Number);
let worst = { air: 0, spin: 0, stop: 0, up: 0, e: 0 }, bad = 0, n = 0;
for (const [k, s] of sites.entries()) for (const side of [-1, 1]) for (const mph of [45, 80, 120]) for (const id of ['e90us', 'e70']) {
  if (Math.floor(n++ / 2) % parts !== part) continue; const car = carBy(id) || CARS.find(c => c.id.startsWith(id)) || CARS[0], v = new Vehicle(resolve(car, defaultBuild()), road, { model: 'mf' }), o = cw.at(s), c = { i: o.i }; cw.surface(o.x, o.z, c); for (const w of v.W) w.road.i = o.i;
  v.place(o.x, c.h, o.z, o.h + side * .30, mph * .44704, Math.atan(o.g)); const inp = { throttle: .3, brake: 0, steer: 0 }, bc = { i: o.i }, sf = { i: o.i }; let air = 0, airM = 0, spin = 0, stop = 0, hi = 0, T = 0, eMax = 0, e0 = .5 * v.m * v.vf ** 2 + v.m * 9.81 * v.p[1], nan = false, spinT = 0;
  for (let t = 0; t < 45000; t++) { v.ext ||= [0, 0, 0, 0, 0, 0]; v.ext.fill(0); cw.barrier(v, bc); if (t > 1500) { inp.throttle = 0; inp.brake = 1; } v.step(inp); T = t / 1000; if (!isFinite(v.p[0] + v.q[0])) { nan = true; break; }
    const w = Math.hypot(...v.w), sp = Math.hypot(...v.v), on = v.W.some(q => q.Fz > 50) || v.hull > 0; air = on ? 0 : air + .001; airM = Math.max(airM, air); spin = Math.max(spin, w); if (w > 2) spinT += .001; if (t % 20 === 0) { sf.i = bc.i ?? sf.i; cw.surface(v.p[0], v.p[2], sf); hi = Math.max(hi, v.p[1] - sf.h); const I = [v.Ix, v.Iy, v.Iz], e = .5 * v.m * sp * sp + v.m * 9.81 * v.p[1] + .5 * (I[0] * v.w[0] ** 2 + I[1] * v.w[1] ** 2 + I[2] * v.w[2] ** 2); eMax = Math.max(eMax, (e - e0) / v.m); } if (sp > .5 || w > .3) stop = T; }
  const R = { air: airM, spin, spinT, stop, hi, eMax }; const f = nan || airM > 3.5 || spinT > 8 || stop > 30 || hi > 12 || eMax > 40; if (f) { bad++; if (bad < 14) console.log('BAD', nan ? 'NaN' : '', `s=${s} side=${side} ${mph}mph ${id}`, Object.entries(R).map(([a, b]) => a + ' ' + b.toFixed(1)).join('  ')); }
  for (const a in R) worst[a] = Math.max(worst[a] ?? 0, R[a]);
}
console.log('part', part, 'of', parts, 'sweep', n, 'bad', bad, 'worst', Object.entries(worst).map(([a, b]) => a + ' ' + b.toFixed(1)).join('  '));
