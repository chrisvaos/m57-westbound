// usage: node tools/bake_bmw.mjs e46   (bakes the BMWs shaped from the E90)
import { pack } from './build_cars.mjs'; import * as S from './bmw_shapes.mjs';
const FILE = { e63: 'coupe', e70: 'suv2', e53: 'suv3' };
for (const n of process.argv.slice(2)) { const t = Date.now(), [parts, meta] = S[n](); pack(FILE[n] || n, parts, meta); console.log('  ', Date.now() - t, 'ms'); }
