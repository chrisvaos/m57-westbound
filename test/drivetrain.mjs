// Effect of the 8HP swap and of switching xDrive off, on a flat pad.
import { CARS, resolve, carBy } from '../src/data/cars.js'; import { accel, vmax } from './validate.mjs';
const run = (id, b) => { const s = resolve(carBy(id), b), a = accel(s, 'mf'); console.log(id.padEnd(6), JSON.stringify(b).padEnd(70), s.car.gears.length + '-speed', s.car.drive, '0-60', a.t60.toFixed(2), '1/4', a.qm.toFixed(2), '@', a.trap.toFixed(1), 'cap', s.gearCap.toFixed(0)); };
const big = { tune: 's2', exhaust: 'pipe' };
const L = [['e90us', {}], ['e90us', { gearbox: 'hp8' }], ['e90us', { ...big, gearbox: 'tcu' }], ['e90us', { ...big, gearbox: 'hp8' }], ['e90us', { ...big, gearbox: 'hp8b' }], ['e46', {}], ['e46', { gearbox: 'hp8' }], ['e39', { gearbox: 'hp8' }], ['e83', {}], ['e83', { drive: 'rwd' }], ['e70', {}], ['e70', { drive: 'rwd' }], ['e70', { gearbox: 'hp8' }], ['e70', { ...big, gearbox: 'hp8b' }], ['e70', { ...big, gearbox: 'hp8b', drive: 'rwd' }], ['e90us', { drive: 'rwd' }]];
const [i, n] = (process.argv[2] || '0/1').split('/').map(Number); L.forEach((x, k) => { if (k % n === i) run(...x); });
