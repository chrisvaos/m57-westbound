import { CARS, resolve, carBy } from '../src/data/cars.js'; import { Vehicle, flatRoad } from '../src/physics/vehicle.js';
const s = resolve(carBy(process.argv[2]), JSON.parse(process.argv[4] || '{}')), c = new Vehicle(s, flatRoad(), { model: process.argv[3] }); c.mode = 'S'; const i = { throttle: 1, brake: 1, steer: 0 };
for (let k = 0; k < 1200; k++) c.step(i); i.brake = 0;
for (let k = 0; k < 9000; k++) { c.step(i); if (k % (k < 2000 ? 200 : 600) === 0) console.log((k / 1000).toFixed(1), 'mph', (c.vf / .44704).toFixed(1), 'g', c.gx.toFixed(2), 'gear', c.gear, 'rpm', c.rpm.toFixed(0), 'wt', (c.wt * 9.549).toFixed(0), 'Te', c.Te?.toFixed(0), 'boost', (c.eng.pim / 1e5).toFixed(2), 'kR', c.W[2].kx.toFixed(3), 'cut', c.tcut.toFixed(2), 'lock', c.lock.toFixed(1)); }
