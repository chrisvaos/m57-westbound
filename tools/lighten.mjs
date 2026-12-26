// Writes data/cars/light/<name>.json for every car, or for the ones named. The builders do this themselves; this redoes it for files that already exist.
import fs from 'fs'; import { lighten } from './build_cars.mjs';
const all = fs.readdirSync(new URL('../data/cars/', import.meta.url)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
for (const n of process.argv.length > 2 ? process.argv.slice(2) : all) lighten(n);
