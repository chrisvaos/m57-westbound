// Guardrail and wall hits on the real road, straight-line approach, no driver input. usage: node test/barrier.mjs [road.js to test]
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const rj = process.argv[2] ? pathToFileURL(path.resolve(process.argv[2])).href : '../src/world/road.js';
const { Route } = await import(rj), { Vehicle } = await import('../src/physics/vehicle.js'), { CARS, resolve, carBy } = await import('../src/data/cars.js');
const R = await Route.load(JSON.parse(fs.readFileSync(new URL('../data/route.json', import.meta.url)))), cw = R.wb, { hypot, abs, max, sin, cos, PI } = Math, out = [];
// straight, gently graded places with a barrier of each kind on the right
const kinds = {}; for (let i = 300; i < cw.n - 60; i += 7) { const t = cw.tR[i]; if (!(cw.bR[i] < 6) || (kinds[t] ||= []).length > 2) continue; let ok = 1; for (let k = -4; k < 22; k++) if (abs(cw.K[i + k]) > .0006 || cw.tR[i + k] !== t || abs(cw.bR[i + k] - cw.bR[i]) > .4) { ok = 0; break; } if (ok) { kinds[t].push(i); i += 400; } }
let bad = 0;
for (const t in kinds) for (const [mph, deg] of [[57, 5], [57, 12], [62, 25], [85, 12]]) { let gA = 0, yw = 0, rot = 0, def = 0, vo = 0, ro = 9, n = 0; for (const i0 of kinds[t]) for (const id of ['e90us', 'e70']) {
  const car = carBy(id), v = new Vehicle(resolve(car, {}), (x, z, o, y) => cw.surface(x, z, o, y), { model: 'mf' }), U = mph * .44704, a = deg * PI / 180, o = cw.at(i0 * 10), off = -(cw.R[i0] + cw.bR[i0] - 3.2), c = { i: i0 }; o.x += o.lx * off; o.z += o.lz * off; cw.surface(o.x, o.z, c); for (const w of v.W) w.road.i = i0;
  v.place(o.x, c.h, o.z, o.h + a, U, Math.atan(o.g)); const I = { throttle: 0, brake: 0, steer: 0, hand: 0 }; const h = []; let y0 = v.w[1], first = -1;
  for (let k = 0; k < 2500; k++) { const hit = cw.barrier(v, c); v.step(I); if (hit && first < 0) first = k; if (first >= 0) { h.push([v.v[0], v.v[2]]); if (h.length > 50) { const p = h[h.length - 51], q = h[h.length - 1]; gA = max(gA, hypot(q[0] - p[0], q[1] - p[1]) / .05 / 9.81); } yw = max(yw, abs(v.w[1]) * 57.3); cw.locate(v.p[0], v.p[2], c.i, c); def = max(def, -c.d - cw.R[c.i] - cw.bR[c.i] + car.dims[1] / 2); ro = Math.min(ro, v.R[4]); } }
  vo += hypot(v.v[0], v.v[2]) / U; n++; }
  const lim = +t === 1 || +t === 4 ? 12 : 22; if (gA > lim || ro < .8) bad++; console.log(`${gA > lim || ro < .8 ? 'BAD' : 'ok '} kind ${t} ${mph} mph ${deg} deg: peak ${gA.toFixed(1)} g (50 ms), yaw ${yw.toFixed(0)} deg/s, side pushed in ${def.toFixed(2)} m, speed kept ${(vo / n * 100).toFixed(0)}%, upright ${ro.toFixed(2)}`); }
process.exit(bad ? 1 : 0);
