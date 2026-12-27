// The campaign's rules: money, what is owned, and sixteen events, one for each section of I-70. No screens here (those are in campaign.js), so all of it can be tested on its own.
import { CARS, PARTS, TUNES, carBy, defaultBuild } from './data/cars.js';
export const CASH = 6000, CLEAN = .1, AGAIN = .4, SHARE = [1, .6, .4, .15], VERSION = 1; // what you start with; bonus for touching nothing; what a repeat pays; what each place pays
// ---- the events. Rivals have their own cars and parts, whatever you drive, so a better car really is an advantage ----
const S1 = { tune: 's1', tyres: 'summer' }, S2 = { tune: 's2', exhaust: 'pipe', tyres: 'summer', susp: 'sport', trans: 'xhp2' }, S3 = { tune: 's2', exhaust: 'pipe', ic: 'wagner', fuel: 'r90', tyres: 'track', susp: 'kw', brakes: 'pads', trans: 'xhp3', diff: 'lsd' }, H = { tune: 's3', turbo: 'hybrid', fuel: 'dual', exhaust: 'pipe', ic: 'wagner', gearbox: 'built', diff: 'lsd', tyres: 'track', susp: 'kw', brakes: 'bbk' };
const ev = (purse, dist, level, field, o = {}) => ({ purse, dist, level, field: field.map(f => Array.isArray(f) ? f : [f, {}]), light: 'morning', wet: 0, traffic: 1, ...o });
export const EVENTS = [
  ev(1000, 3, 'easy', ['e38', 'e53', 'e39'], { say: 'Three stock diesels and a long climb out of Golden.' }),
  ev(1200, 4, 'easy', ['e53', 'e46', 'e38', 'e39'], { say: 'Tight bends along the creek. Brake early.' }),
  ev(1400, 5, 'easy', ['e39', ['e53', S1], 'e46', ['e46', S1]], { light: 'noon', say: 'Uphill all the way. Power starts to matter here.' }),
  ev(1700, 4, 'quick', ['e38', 'e53', 'e39', 'e46'], { light: 'golden', say: 'Down from the tunnel. The drivers get quicker from here on.' }),
  ev(2000, 5, 'quick', ['e39', 'e46', ['e39', S1], 'e83'], { wet: 1, say: 'Rain in the canyon. Everything takes longer to stop.' }),
  ev(2600, 5, 'quick', ['e39', 'e53', 'e46', 'e70'], { wet: 2, say: 'Snow over Vail Pass, and the others are on winter tyres. Fit a set.' }),
  ev(2700, 6, 'quick', [['e39', S1], 'e70', ['e46', S1], 'e83'], { light: 'noon', say: 'The valley opens up. Top speed counts.' }),
  ev(3000, 5, 'quick', ['e70', ['e46', S1], 'e90us', 'e60'], { light: 'night', say: 'The first night race.' }),
  ev(3400, 6, 'quick', ['e90us', ['e46', S2], 'e60', 'e92'], { light: 'golden', say: 'Glenwood Canyon, with the river on one side and the wall on the other.' }),
  ev(3800, 6, 'quick', [['e83', S1], ['e46', S2], 'e63', ['e90us', S1]], { say: 'Tuned cars at the front from now on.' }),
  ev(4200, 6, 'quick', [['e70', S1], ['e83', S1], ['e90us', S1], ['e92', S1]], { wet: 1, light: 'noon', say: 'Fast, open and wet.' }),
  ev(4800, 6, 'quick', [['e83', S2], ['e60', S1], ['e90us', S2], ['e92', S2]], { light: 'night', traffic: 2, say: 'De Beque Canyon at night, with more traffic.' }),
  ev(5400, 7, 'quick', [['e70', S2], ['e60', S2], ['e63', S2], ['e90us', S3]], { light: 'golden', say: 'Seven miles across the Grand Valley.' }),
  ev(6200, 7, 'fast', ['e60', 'e63', ['e90us', S1], ['e92', S1]], { say: 'Into Utah. These four never lift.' }),
  ev(7500, 7, 'fast', [['e60', S1], ['e90us', S2], ['e63', S2], ['e92', S2]], { light: 'night', say: 'Empty desert, no lights and nowhere to hide a slow car.' }),
  ev(15000, 8, 'fast', [['e60', S2], ['e63', S3], ['e90us', S3], ['e92', H]], { light: 'golden', say: 'The last eight miles to Green River, against the four fastest diesels on the road.' })
];
// ---- the save ----
const free = o => !o.price, has = (o, k) => Object.hasOwn(o, k), opt = (k, id) => has(PARTS, k) ? PARTS[k].opts.find(o => o.id === id) : undefined;
export const fits = (car, k, o) => (!PARTS[k].awd || car.drive === 'awd') && (!PARTS[k].six || (car.auto && !car.cap)) && (!o.eng || o.eng.includes(car.engine));
const newCar = color => ({ build: defaultBuild(), own: {}, tune: { ...TUNES }, color });
export const fresh = () => ({ v: VERSION, cash: CASH, car: '', cars: {}, done: {}, races: 0, wins: 0, earned: 0 });
const int = (x, a, b, d) => typeof x === 'number' && isFinite(x) ? Math.max(a, Math.min(b, Math.floor(x))) : d;
const LIM = { boost: [.8, 1.25], torque: [.7, 1.2], power: [.7, 1.2], smoke: [-1, 1], springs: [.8, 1.6], dampers: [.6, 1.8], arbF: [.5, 2], arbR: [.5, 2], camberF: [-3.5, 0], camberR: [-3, 0], bias: [.55, .78] };
// A save comes from this browser's storage or from a file somebody picked, so nothing in it is trusted: anything unknown is dropped, and a part that is fitted but not owned comes off.
export function clean(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.v !== VERSION || typeof m.cars !== 'object' || !m.cars) return null; const D = fresh();
  D.cash = int(m.cash, 0, 9999999, 0); for (const k of ['races', 'wins', 'earned']) D[k] = int(m[k], 0, 99999999, 0);
  for (const c of CARS) { if (!has(m.cars, c.id)) continue; const a = m.cars[c.id]; if (!a || typeof a !== 'object') continue; const n = D.cars[c.id] = newCar(/^#[0-9a-f]{6}$/i.test(a.color) ? a.color : '#e4e6e6');
    for (const k in PARTS) { const L = Array.isArray(a.own?.[k]) ? a.own[k].filter((id, i, A) => A.indexOf(id) === i && opt(k, id) && !free(opt(k, id)) && fits(c, k, opt(k, id))) : []; if (L.length) n.own[k] = L; const o = opt(k, a.build?.[k]); if (o && fits(c, k, o) && (free(o) || L.includes(o.id))) n.build[k] = o.id; }
    for (const k in LIM) if (typeof a.tune?.[k] === 'number' && isFinite(a.tune[k])) n.tune[k] = Math.max(LIM[k][0], Math.min(LIM[k][1], a.tune[k])); }
  for (let i = 0; i < EVENTS.length; i++) { const p = m.done?.[i]; if (Number.isInteger(p) && p > 0 && p < 10) D.done[i] = p; } D.car = has(D.cars, m.car) ? m.car : Object.keys(D.cars)[0] || ''; return D;
}
// ---- what is open, and what it pays ----
export const PASS = 3, isOpen = (D, i) => i === 0 || (D.done[i - 1] || 9) <= PASS, next = D => { let i = 0; while (i < EVENTS.length - 1 && (D.done[i] || 9) <= PASS) i++; return i; }, won = D => Object.values(D.done).filter(p => p === 1).length;
const ten = x => Math.round(x / 10) * 10;
export const prize = (i, pos) => ten(EVENTS[i].purse * (SHARE[pos - 1] ?? SHARE[3]));
export function finish(D, i, pos, hits) { // pays out, and says what for
  const was = D.done[i] || 0, better = !was || pos < was, open0 = i + 1 < EVENTS.length && isOpen(D, i + 1), base = better ? prize(i, pos) : ten(prize(i, pos) * AGAIN), bonus = hits ? 0 : ten(base * CLEAN), total = base + bonus;
  D.cash += total; D.earned += total; D.races++; if (pos === 1) D.wins++; if (better) D.done[i] = pos; return { pos, base, bonus, total, repeat: !better, opened: !open0 && i + 1 < EVENTS.length && isOpen(D, i + 1) ? i + 1 : 0, end: i === EVENTS.length - 1 && pos <= PASS && !(was && was <= PASS) };
}
// ---- the shop ----
export const owns = (D, car, k, id) => { const o = opt(k, id); return !!o && !!D.cars[car] && (free(o) || !!D.cars[car].own[k]?.includes(id)); };
export function buyCar(D, id, color) { const c = CARS.find(c => c.id === id); if (!c || D.cars[id] || D.cash < c.price) return false; D.cash -= c.price; D.cars[id] = newCar(color); D.car = id; return true; }
export const cost = (D, car, L) => L.reduce((s, [k, id]) => s + (owns(D, car, k, id) ? 0 : opt(k, id).price), 0);
export function buy(D, car, L) { const a = D.cars[car], c = carBy(car); if (!a || !L.every(([k, id]) => opt(k, id) && fits(c, k, opt(k, id)))) return false; const p = cost(D, car, L); if (D.cash < p) return false; D.cash -= p; for (const [k, id] of L) { if (!owns(D, car, k, id)) (a.own[k] ||= []).push(id); a.build[k] = id; } return true; }
export const worth = (D, car) => ten(.5 * (carBy(car).price + Object.entries(D.cars[car].own).reduce((s, [k, L]) => s + L.reduce((t, id) => t + opt(k, id).price, 0), 0))); // half of what it cost, with the parts still on
export function sell(D, car) { if (!D.cars[car] || Object.keys(D.cars).length < 2) return 0; const w = worth(D, car); D.cash += w; delete D.cars[car]; if (D.car === car) D.car = Object.keys(D.cars)[0]; return w; }
