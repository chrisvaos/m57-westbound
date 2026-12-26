// What drives where? Subaru share of the cars (semis aside) on every road, at every traffic setting.
import { Traffic } from '../src/world/traffic.js';
let bad = 0; const want = { '': [.3, .62], pa: [.01, .09], keys: [0, 0], es: [0, .05] };
for (const [reg, [lo, hi]] of Object.entries(want)) for (const n of [4, 14, 28]) { let cars = 0, sub = 0, most = 0, semi = 0; const kinds = new Set(), T = new Traffic({ reg }, n); for (let k = 0; k < 3000; k++) { const L = T.deck(n); if (L.length !== n || L.some(x => !x)) bad++; const S = L.filter(x => /outback|forester/.test(x)).length; semi += L.filter(x => x === 'semi').length; cars += L.filter(x => x !== 'semi').length; sub += S; most = Math.max(most, S); L.forEach(x => kinds.add(x)); }
  const f = sub / cars, ok = f >= lo && f <= hi && (reg || f >= .4); bad += !ok; console.log(`${ok ? 'ok  ' : 'FAIL'} ${(reg || 'co').padEnd(5)} ${String(n).padStart(2)} vehicles: ${(f * 100).toFixed(1)}% Subaru, most in one drive ${most}, ${(semi / 3000).toFixed(1)} semis, ${kinds.size} kinds`); }
process.exit(bad ? 1 : 0);
