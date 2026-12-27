import { NAMED, named, XHP } from './tunes.js';
// BMW M57 cars. `pub` = published figures (auto-data.net / BMW press / US road tests) used as validation targets.
// Fields listed in `est` are engineering estimates: BMW never published them or I could not find a source.
export const ENGINES = {
  M57D30: { code: 'M57D30 (306D1)', disp: '2,926 cc', Vd: 2.926e-3, bore: '84 x 88 mm', turboName: 'Garrett GT2556V variable-geometry', cr: 18.0,
    cal: { T: 410, nT: 1750, nT2: 2900, P: 142, nP: 4000, boost: 2.25, lamMin: 1.28, lamT: 1.45, egtMax: 780 }, nGov: 4750, idle: 700, I: 0.24, eta: 0.462, ve: 0.95,
    turbo: { K: 3600, etaC: 0.74, etaT: 0.66, PRmax: 2.75, mOpt: 0.13, mChoke: 0.245, mSpool: 0.050, PRt: 2.6 }, pumpKW: 205, injKW: 200, dpf: 0.06 },
  M57D30E: { code: 'M57D30 (306D1), 184 hp version', disp: '2,926 cc', Vd: 2.926e-3, bore: '84 x 88 mm', turboName: 'Garrett GT2556V variable-geometry', cr: 18.0,
    cal: { T: 410, nT: 1750, nT2: 2900, P: 135.5, nP: 4000, boost: 2.25, lamMin: 1.28, lamT: 1.45, egtMax: 780 }, nGov: 4750, idle: 700, I: 0.24, eta: 0.462, ve: 0.95,
    turbo: { K: 3600, etaC: 0.74, etaT: 0.66, PRmax: 2.75, mOpt: 0.13, mChoke: 0.245, mSpool: 0.050, PRt: 2.6 }, pumpKW: 205, injKW: 200, dpf: 0.06 },
  M57TU: { code: 'M57D30TU (306D2)', disp: '2,993 cc', Vd: 2.993e-3, bore: '84 x 90 mm', turboName: 'Garrett GT2260V variable-geometry', cr: 17.0,
    cal: { T: 410, nT: 1500, nT2: 3250, P: 150, nP: 4000, boost: 2.35, lamMin: 1.26, lamT: 1.45, egtMax: 780 }, nGov: 4750, idle: 700, I: 0.24, eta: 0.462, ve: 0.95,
    turbo: { K: 3900, etaC: 0.75, etaT: 0.67, PRmax: 2.95, mOpt: 0.15, mChoke: 0.28, mSpool: 0.050, PRt: 2.7 }, pumpKW: 235, injKW: 225, dpf: 0.08 },
  M57TU2TOP: { code: 'M57D30TU2 TOP (306D5)', disp: '2,993 cc', Vd: 2.993e-3, bore: '84 x 90 mm', turboName: 'BorgWarner KP39 + K26 two-stage', cr: 16.5,
    cal: { T: 580, nT: 1750, nT2: 2250, P: 210, nP: 4400, boost: 2.85, lamMin: 1.22, lamT: 1.44, egtMax: 790 }, nGov: 4850, idle: 680, I: 0.25, eta: 0.462, ve: 0.95,
    turbo: { K: 1900, K2: 1.6, etaC: 0.75, etaT: 0.68, PRmax: 3.6, mOpt: 0.21, mChoke: 0.46, mSpool: 0.043, PRt: 3.0 }, pumpKW: 296, injKW: 400, dpf: 0.20 },
  M57US: { code: 'M57D30TU2 TOP, US BluePerformance', disp: '2,993 cc', Vd: 2.993e-3, bore: '84 x 90 mm', turboName: 'BorgWarner KP39 + K26 two-stage', cr: 16.5,
    cal: { T: 576, nT: 1750, nT2: 2250, P: 197.6, nP: 4200, boost: 2.85, lamMin: 1.24, lamT: 1.46, egtMax: 780 }, nGov: 4850, idle: 680, I: 0.25, eta: 0.462, ve: 0.95,
    turbo: { K: 1900, K2: 1.6, etaC: 0.75, etaT: 0.68, PRmax: 3.6, mOpt: 0.21, mChoke: 0.46, mSpool: 0.043, PRt: 3.0 }, pumpKW: 296, injKW: 400, dpf: 0.26 }
};
const ZF6 = [4.171, 2.340, 1.521, 1.143, 0.867, 0.691], HP8 = [4.714, 3.143, 2.106, 1.667, 1.285, 1.000, 0.839, 0.667]; // 8HP70, ZF / Wikipedia
const base = { rad: 1750, ic: { eps: 0.80, UA: 620, C: 5200, dp: 0.035 }, steer: 16.0 };
export const CARS = [
  { id: 'e90us', name: '335d Sedan', chassis: 'E90 LCI', market: 'US', years: '2009-2011', body: 'sedan', engine: 'M57US', auto: true, gears: ZF6, fd: 2.813, drive: 'rwd', mass: 1735, wf: 0.51, wb: 2.760, tf: 1.500, tr: 1.529, turn: 11.0, h: 0.52, cd: 0.30, A: 2.17, dims: [4.541, 1.817, 1.421],
    tyF: [225, 45, 17], tyR: [255, 40, 17], vmax: 209, tank: 61, discs: [348, 336], pub: { hp: 265, nm: 576, t60: [5.3, 6.0], qm: [14.1, 14.4], trap: [98, 100], g: [0.89, 0.91], b70: 161, b60: 109, vmax: 209 }, est: ['h', 'A'], price: 9500 },
  { id: 'e92', name: '335d Coupe', chassis: 'E92', market: 'EU', years: '2006-2010', body: 'e92', engine: 'M57TU2TOP', auto: true, gears: ZF6, fd: 2.813, drive: 'rwd', mass: 1570, wf: 0.51, wb: 2.760, tf: 1.500, tr: 1.513, turn: 11.0, h: 0.505, cd: 0.30, A: 2.10, dims: [4.580, 1.782, 1.395],
    tyF: [225, 45, 17], tyR: [255, 40, 17], vmax: 250, tank: 61, discs: [348, 336], pub: { hp: 286, nm: 580, t100: [5.9, 6.1], vmax: 250 }, est: ['turn', 'wf', 'h', 'A', 'fd'], price: 10500 },
  { id: 'e46', name: '330d Saloon', chassis: 'E46 LCI', market: 'EU', years: '2003-2005', body: 'e46', engine: 'M57TU', auto: false, gears: [5.14, 2.83, 1.79, 1.26, 1.00, 0.831], fd: 2.35, drive: 'rwd', mass: 1655, wf: 0.51, wb: 2.725, tf: 1.471, tr: 1.483, turn: 10.5, h: 0.52, cd: 0.29, A: 2.11, dims: [4.471, 1.739, 1.434],
    tyF: [225, 45, 17], tyR: [225, 45, 17], vmax: 0, tank: 63, discs: [325, 320], pub: { b60: 113, hp: 204, nm: 410, t100: [7.2, 7.2], vmax: 242 }, est: ['wf', 'h', 'cd', 'A', 'fd'], price: 5500 },
  { id: 'e39', og: 0.94, name: '530d Saloon', chassis: 'E39 LCI', market: 'EU', years: '2000-2003', body: 'e39', engine: 'M57D30', auto: false, gears: [5.09, 2.80, 1.76, 1.25, 1.00], fd: 2.16, drive: 'rwd', mass: 1625, wf: 0.51, wb: 2.830, tf: 1.516, tr: 1.530, turn: 11.3, h: 0.53, cd: 0.28, A: 2.17, dims: [4.775, 1.800, 1.435],
    tyF: [225, 55, 16], tyR: [225, 55, 16], vmax: 0, tank: 70, discs: [324, 298], pub: { b60: 119, hp: 193, nm: 410, t100: [7.8, 7.8], vmax: 230 }, est: ['turn', 'wf', 'h', 'cd', 'A', 'gears', 'fd'], price: 4200 },
  { id: 'e38', og: 0.94, name: '730d Saloon', chassis: 'E38 LCI', market: 'EU', years: '1998-2000', body: 'e38', engine: 'M57D30E', auto: true, gears: [3.57, 2.20, 1.51, 1.00, 0.80], cap: 540, fd: 3.08, drive: 'rwd', mass: 1830, wf: 0.51, wb: 2.930, tf: 1.552, tr: 1.568, turn: 11.6, h: 0.54, cd: 0.30, A: 2.27, dims: [4.984, 1.862, 1.435],
    tyF: [235, 60, 16], tyR: [235, 60, 16], vmax: 0, tank: 85, discs: [324, 324], pub: { hp: 184, nm: 410, t100: [9.2, 9.2], vmax: 220 }, est: ['wf', 'h', 'A', 'gears', 'fd'], price: 5000 },
  { id: 'e60', name: '535d Saloon', chassis: 'E60 LCI', market: 'EU', years: '2007-2010', body: 'e60', engine: 'M57TU2TOP', auto: true, gears: ZF6, fd: 2.813, drive: 'rwd', mass: 1660, wf: 0.51, wb: 2.888, tf: 1.558, tr: 1.581, turn: 11.4, h: 0.53, cd: 0.27, A: 2.26, dims: [4.841, 1.846, 1.468],
    tyF: [225, 50, 17], tyR: [225, 50, 17], vmax: 250, tank: 70, discs: [348, 345], pub: { hp: 286, nm: 580, t100: [6.4, 6.4], vmax: 250 }, est: ['wf', 'h', 'A', 'fd'], price: 8500 },
  { id: 'e63', name: '635d Coupe', chassis: 'E63 LCI', market: 'EU', years: '2007-2010', body: 'coupe', engine: 'M57TU2TOP', auto: true, gears: ZF6, fd: 2.813, drive: 'rwd', mass: 1650, wf: 0.52, wb: 2.780, tf: 1.558, tr: 1.596, turn: 11.4, h: 0.50, cd: 0.30, A: 2.13, dims: [4.820, 1.855, 1.374],
    tyF: [245, 50, 17], tyR: [245, 50, 17], vmax: 250, tank: 70, discs: [348, 345], pub: { hp: 286, nm: 580, t100: [6.3, 6.3], vmax: 250 }, est: ['wf', 'h', 'A', 'fd'], price: 13000 },
  { id: 'e53', og: 0.94, name: 'X5 3.0d', chassis: 'E53', market: 'EU', years: '2001-2003', body: 'suv3', engine: 'M57D30E', auto: true, gears: [3.42, 2.21, 1.60, 1.00, 0.75], cap: 540, fd: 3.73, drive: 'awd', mass: 2170, wf: 0.49, wb: 2.820, tf: 1.576, tr: 1.576, turn: 12.1, h: 0.68, cd: 0.35, A: 2.80, dims: [4.666, 1.872, 1.717],
    tyF: [235, 65, 17], tyR: [235, 65, 17], vmax: 0, tank: 93, discs: [332, 324], pub: { hp: 184, nm: 410, t100: [10.5, 10.5], vmax: 200 }, est: ['wf', 'h', 'A', 'gears'], price: 5500 },
  { id: 'e83', name: 'X3 3.0sd', chassis: 'E83 LCI', market: 'EU', years: '2006-2010', body: 'suv', engine: 'M57TU2TOP', auto: true, gears: ZF6, fd: 3.15, drive: 'awd', mass: 1875, wf: 0.50, wb: 2.795, tf: 1.524, tr: 1.542, turn: 11.7, h: 0.64, cd: 0.35, A: 2.65, dims: [4.569, 1.853, 1.674],
    tyF: [235, 50, 18], tyR: [235, 50, 18], vmax: 0, tank: 67, discs: [325, 320], pub: { hp: 286, nm: 580, t100: [6.4, 6.6], vmax: 240 }, est: ['wf', 'h', 'A', 'fd'], price: 8000 },
  { id: 'e70', name: 'X5 xDrive35d', chassis: 'E70', market: 'US', years: '2009-2013', body: 'suv2', engine: 'M57US', auto: true, gears: ZF6, fd: 3.91, drive: 'awd', mass: 2355, wf: 0.50, wb: 2.933, tf: 1.644, tr: 1.650, turn: 12.8, h: 0.69, cd: 0.35, A: 2.86, dims: [4.857, 1.933, 1.776],
    tyF: [255, 55, 18], tyR: [255, 55, 18], vmax: 210, tank: 85, discs: [348, 320], pub: { hp: 265, nm: 576, t60: [6.7, 7.2], qm: [15.1, 15.3], trap: [88, 93], g: [0.82, 0.82], b60: 121, vmax: 210 }, est: ['wf', 'h', 'A', 'fd'], price: 12500 }
].map(c => ({ ...base, ...c }));

// Tyre compounds: peak friction at reference load on dry asphalt, stiffness, temperature window, wet/snow behaviour.
// og on a car: grip of its own factory tyre next to the default one, from published stopping distances where there are any (E39, 4Runner, Camry), estimated for the E38 and E53.
export const TYRES = {
  touring: { name: 'Run-flat all-season (OE)', muX: 1.14, muY: 1.05, load: 0.10, cy: 17.5, cx: 21, fall: 0.22, kv: 7, Tlo: 25, Thi: 88, Tw: 45, wet: 0.80, snow: 0.36, grv: 1, crr: 0.0112, price: 0 },
  summer: { name: 'Max-performance summer', muX: 1.27, muY: 1.19, load: 0.10, cy: 20.5, cx: 25, fall: 0.20, kv: 8, Tlo: 38, Thi: 100, Tw: 42, wet: 0.84, snow: 0.17, grv: .95, crr: 0.0108, price: 1000 },
  track: { name: '200-treadwear track day', muX: 1.40, muY: 1.32, load: 0.11, cy: 23, cx: 28, fall: 0.18, kv: 9, Tlo: 55, Thi: 112, Tw: 40, wet: 0.70, snow: 0.12, grv: .88, crr: 0.0125, price: 1300 },
  winter: { name: 'Studless winter', muX: 1.00, muY: 0.93, load: 0.10, cy: 14, cx: 17, fall: 0.20, kv: 6, Tlo: -5, Thi: 70, Tw: 45, wet: 0.82, snow: 0.50, grv: 1.05, crr: 0.0118, price: 850 },
  terrain: { name: 'All-terrain for gravel', muX: 1.00, muY: 0.91, load: 0.10, cy: 13, cx: 16, fall: 0.18, kv: 7, Tlo: 10, Thi: 90, Tw: 45, wet: 0.76, snow: 0.42, grv: 1.13, crr: 0.0138, price: 1000 } // estimated from the way block-tread tyres compare in general
};
// Parts. Prices/limits marked src come from Diesel World's M57 parts guide, tuner sites or owner dyno threads.
export const PARTS = {
  tune: { label: 'ECU calibration', opts: [
    { id: 'stock', name: 'Factory DDE', note: 'BMW calibration and speed limiter', price: 0 },
    { id: 's1', by: 'Generic stages', name: 'Stage 1', note: 'Stock hardware. US 335d about 300 whp / 470 lb-ft, EU 335d 341 hp, 330d about 248 hp, 530d 221 hp', price: 600 },
    { id: 's2', by: 'Generic stages', name: 'Stage 2', note: 'Limit of the stock turbos: 311 to 351 whp across tuned 335ds on one dyno day. 330d about 272 hp', price: 900 },
    { id: 's3', by: 'Generic stages', name: 'Stage 3 (upgraded turbo and fuel)', note: 'Calibrated for hybrid turbos and a second CP3', price: 1300 },
    { id: 's4', by: 'Generic stages', name: 'Race file', note: 'For big compound turbos. Will find the limit of the rods', price: 1800 },
    ...NAMED.map(t => ({ ...t, note: `Published: ${t.pub}.` + (t.est ? ` Estimated here: ${t.est}.` : '') }))] },
  turbo: { label: 'Turbochargers', opts: [
    { id: 'stock', name: 'Factory', note: 'KP39 + K26 two-stage, or Garrett VGT on earlier cars', price: 0 },
    { id: 'hybrid', name: 'Hybrid upgrade', note: "Bigger wheels in stock housings (Tim's Turbos class, 450 whp claimed)", price: 1700 },
    { id: 'compound', name: 'Triple / compound', note: 'Santjer-style layout. The reference car made 787 whp on fuel with built internals. On the single-turbo engines the result is an estimate', price: 9500 }] },
  fuel: { label: 'Fuel system', opts: [
    { id: 'stock', name: 'Single CP3, stock injectors', note: 'Supports about 360 rwhp on a 335d', price: 0 },
    { id: 'r90', name: 'R90 CP3, stock injectors', note: 'One bigger pump: 0.9 cc a turn against 0.7. Price is an estimate', price: 900 },
    { id: 'dual', name: 'Dual CP3', note: 'Supports about 425 rwhp on stock injectors', price: 2175 },
    { id: 'big', name: 'Dual CP3 + 100 % over injectors', note: 'S&S injectors, 1,000 rwhp class', price: 5955 }] },
  exhaust: { label: 'Exhaust and emissions', opts: [
    { id: 'stock', name: 'DPF and EGR intact', note: 'Road legal', price: 0 },
    { id: 'pipe', name: '3 in downpipe, DPF and EGR deleted', note: 'Adds almost nothing without a tune, because the factory DDE holds torque to its target. Off-road only: illegal on public roads in the US and EU', price: 750 }] },
  ic: { label: 'Intercooler', opts: [{ id: 'stock', name: 'Factory', note: '', price: 0 }, { id: 'wagner', name: 'Wagner competition core', note: 'More volume, slower heat soak on long climbs', price: 1300 }] },
  gearbox: { label: 'Gearbox', opts: [{ id: 'stock', name: 'Factory', note: 'Factory automatics slip when torque exceeds their clutch pressure', price: 0 }, { id: 'tcu', name: 'TCU / clutch upgrade', note: 'More line pressure, faster shifts. Unopened six-speeds have held up in 1,000 lb-ft cars this way', price: 700 }, { id: 'built', name: 'Built internals', note: 'Extra clutches and a tighter converter', price: 4500 },
    { id: 'hp8', name: 'ZF 8HP70 eight-speed swap', note: '4.71 to 0.67 ratios, 0.2 s shifts, rated 700 Nm (516 lb-ft). Your final drive stays. Price is an estimate; the M57 adapter alone is about $1,200', price: 5500 },
    { id: 'hp8b', name: 'ZF 8HP70, reinforced clutches', note: 'Same ratios, for stage 2 torque and beyond. Torque capacity and price are estimates', price: 9000 }] },
  trans: { label: 'Gearbox tune (ZF six-speed)', six: true, opts: [{ id: 'stock', name: 'Factory TCU', note: 'Shifts up by itself at the limiter, even in Manual', price: 0 },
    { id: 'xhp1', name: 'xHP Stage 1', note: 'Better Drive shift points, converter locks sooner in 1st to 3rd, torque limit raised to 1,000 Nm (737 lb-ft). The torque at which the clutches slip is an estimate', price: 330 },
    { id: 'xhp2', name: 'xHP Stage 2', note: 'Adds upshifts about 25% faster in every mode and firmer clutch pressure', price: 360 },
    { id: 'xhp3', name: 'xHP Stage 3', note: 'Shifts about 50% faster in Sport and Manual, 25% in Drive. True manual: it holds your gear at the limiter', price: 390 }] },
  drive: { label: 'xDrive', awd: true, opts: [{ id: 'stock', name: 'xDrive on (factory)', note: 'Transfer-case clutch sends torque to the front axle as needed', price: 0 }, { id: 'rwd', name: 'xDrive off, rear-wheel drive only', note: 'Transfer-case clutch held open. The front shafts still turn, so no weight is saved', price: 0 }] },
  diff: { label: 'Differential', opts: [{ id: 'open', name: 'Open (factory)', note: '', price: 0 }, { id: 'lsd', name: 'Wavetrac limited slip', note: 'As fitted to the Santjer car', price: 1500 }] },
  tyres: { label: 'Tyres', opts: Object.entries(TYRES).map(([id, t]) => ({ id, name: t.name, note: '', price: t.price })) },
  susp: { label: 'Suspension', opts: [{ id: 'stock', name: 'Factory', note: '', price: 0 }, { id: 'sport', name: 'Sport springs and dampers', note: '-20 mm', price: 1100 }, { id: 'kw', name: 'KW V3 coilovers', note: '-30 mm, adjustable damping', price: 2700 }] },
  brakes: { label: 'Brakes', opts: [{ id: 'stock', name: 'Factory', note: '', price: 0 }, { id: 'pads', name: 'High-temperature pads and fluid', note: 'Resists fade on 7 % descents', price: 400 }, { id: 'bbk', name: '380 mm six-piston kit', note: '', price: 3200 }] },
  weight: { label: 'Weight', opts: [{ id: 'stock', name: 'Full interior', note: '', price: 0 }, { id: 'light', name: 'Light strip (-70 kg)', note: '', price: 300 }, { id: 'gutted', name: 'Gutted and caged (-190 kg)', note: '', price: 2500 }] }
};
// Torque and power multipliers per engine where tuners publish before/after figures (crank). Engines not listed use the US 335d set in resolve().
// EU 335d stage 1: 341 hp / 681 Nm. 330d 204 hp: stage 1 246-250 hp / 496-500 Nm, stage 2 270-273 hp / 520-523 Nm, hybrid with 535d nozzles and bigger pump 350-375 hp / 730-760 Nm.
// 530d 193 hp stage 1: 221 hp / 480 Nm. 184 hp version: 220 hp / 480 Nm. Stage 2 and 3 on those two are scaled from the 330d (estimates).
const MAPS = {
  M57TU2TOP: { s1: [1.175, 1.20], s2: [1.49, 1.58], s3: [1.74, 1.86], s4: [2.73, 3.53] },
  M57TU: { s1: [1.215, 1.225], s2: [1.27, 1.335], s3: [1.85, 1.86] },
  M57D30: { s1: [1.17, 1.155], s2: [1.22, 1.24], s3: [1.75, 1.85] },
  M57D30E: { s1: [1.17, 1.20], s2: [1.22, 1.29], s3: [1.75, 1.94] }
};
export const defaultBuild = () => Object.fromEntries(Object.entries(PARTS).map(([k, p]) => [k, p.opts[0].id]));
// Hand-tuning on top of the parts
export const TUNES = { boost: 1, torque: 1, power: 1, smoke: 0, camberF: -1.0, camberR: -1.5, springs: 1, dampers: 1, arbF: 1, arbR: 1, bias: 0.66, psi: 35 };

// ---- not on the menu: three petrol cars from the author's own driveway ----
export const GAS = {
  J35: { code: 'J35Z2 V6 petrol', disp: '3,471 cc', Vd: 3.471e-3, bore: '89 x 93 mm', turboName: 'no turbo', gas: { cyl: 6, curve: [[1000, 240], [1500, 275], [2000, 298], [3000, 318], [4000, 331], [5000, 340], [5800, 327], [6200, 313.6], [6800, 275]] }, cal: { T: 340, nT: 3000, nT2: 5000, P: 203.6, nP: 6200, boost: 1 }, nGov: 6800, idle: 700, I: .20, eta: .355, dpf: 0, turbo: {} },
  AZ2: { code: '2AZ-FE four-cylinder petrol', disp: '2,362 cc', Vd: 2.362e-3, bore: '88.5 x 96 mm', turboName: 'no turbo', gas: { cyl: 4, curve: [[1000, 165], [1500, 182], [2000, 197], [3000, 213], [4000, 221], [5000, 211], [5700, 199.9], [6300, 176]] }, cal: { T: 221, nT: 2800, nT2: 4000, P: 119.3, nP: 5700, boost: 1 }, nGov: 6300, idle: 700, I: .16, eta: .355, dpf: 0, turbo: {} },
  VZ5: { code: '5VZ-FE V6 petrol', disp: '3,378 cc', Vd: 3.378e-3, bore: '93.5 x 82 mm', turboName: 'TRD Roots supercharger', gas: { cyl: 6, sc: 1.42, curve: [[1000, 245], [1500, 285], [2000, 315], [2800, 343], [3600, 353], [4600, 350], [5400, 343], [5800, 315]] }, cal: { T: 353, nT: 2600, nT2: 4600, P: 194, nP: 5400, boost: 1.42 }, nGov: 5800, idle: 720, I: .22, eta: .34, dpf: 0, turbo: {} }
};
export const HIDDEN = [
  { id: 'camry05', og: 0.93, name: 'Camry LE 5-speed', chassis: 'XV30', market: 'US', years: '2005', body: 'camry05', cab: 'sedan', paint: '#b7a789', engine: 'AZ2', auto: false, gears: [3.54, 2.05, 1.33, .97, .73], rev: 3.58, fd: 3.944, drive: 'fwd', mass: 1410, wf: .60, wb: 2.720, tf: 1.544, tr: 1.534, turn: 11.0, h: .55, cd: .28, A: 2.22, dims: [4.805, 1.795, 1.490], tyF: [205, 65, 15], tyR: [205, 65, 15], vmax: 0, tank: 70, discs: [275, 229], pub: { hp: 160, nm: 221, t100: [9.3, 9.3] }, est: ['wf', 'h', 'A', 'turn'], price: 0 },
  { id: 'runner00', og: 0.81, name: '4Runner Limited 4WD, supercharged', chassis: 'N180', market: 'US', years: '2000', body: 'runner00', cab: 'suv2', lift: .110, low: ['#94805e', .768], paint: '#0e0f11', engine: 'VZ5', auto: true, gears: [2.80, 1.53, 1.00, .71], rev: 2.39, cap: 620, fd: 4.88, drive: 'awd', mass: 1890, wf: .54, wb: 2.675, tf: 1.555, tr: 1.545, turn: 11.4, h: .83, cd: .43, A: 3.05, dims: [4.660, 1.850, 1.890], suv: 1, tyF: [285, 70, 17], tyR: [285, 70, 17], bcap: 1.2, vmax: 0, tank: 70, discs: [319, 295], K0: 118, pub: { b60: 136, hp: 260, nm: 353 }, est: ['mass', 'wf', 'h', 'cd', 'A', 'turn', 'power curve'], price: 0 },
  { id: 'rdx15', name: 'RDX AWD', chassis: 'TB4', market: 'US', years: '2015', body: 'rdx', cab: 'suv', paint: '#0c0d0f', engine: 'J35', auto: true, gears: [3.359, 2.094, 1.484, 1.065, .754, .555], rev: 2.27, cap: 560, fd: 4.25, drive: 'awd', prim: 'f', mass: 1741, wf: .593, wb: 2.685, tf: 1.604, tr: 1.610, turn: 11.9, h: .66, cd: .36, A: 2.70, dims: [4.660, 1.872, 1.678], suv: 1, tyF: [235, 60, 18], tyR: [235, 60, 18], vmax: 0, tank: 61, discs: [312, 305], K0: 118, steer: 15, pub: { hp: 273, nm: 340, t60: [5.8, 6.5], b60: 116 }, est: ['h', 'cd', 'A', 'turn'], price: 0 }
].map(c => ({ ...base, ...c })); Object.assign(ENGINES, GAS);
export const carBy = id => CARS.find(c => c.id === id) || HIDDEN.find(c => c.id === id), petrol = c => !!ENGINES[c.engine].gas;
export function resolve(car, build, tune = {}) {
  if (petrol(car)) { const r = resolve({ ...CARS[0], ...car, engine: CARS[0].engine, cap: car.cap || 500 }, defaultBuild(), {}); /* the owner's own cars: no parts, no tuning, they are what they are */ r.car = car; r.E = structuredClone(ENGINES[car.engine]); r.E.Tsafe = 9999; r.K0 = car.K0 || 90; r.forceUp = false; r.early = 0; r.shiftT = r.shiftD = car.auto ? .38 : .36; r.vmax = 0; r.brake.cap *= car.bcap || 1; return r; }
  if (build?.gearbox?.startsWith('hp8')) car = { ...car, mass: car.mass + (car.auto ? 0 : 35), gears: HP8, auto: true, rev: 3.30, hp8: true };   // 87 kg with oil, about the same as the six-speed automatic
  if (build?.drive === 'rwd' && car.drive === 'awd') car = { ...car, drive: 'rwd', xoff: true };
  const b = { ...defaultBuild(), ...build }, k = { ...TUNES, ...tune }, E = structuredClone(ENGINES[car.engine]), c = E.cal, twin = E.turboName.includes('two-stage');
  // hardware first
  if (b.turbo === 'hybrid') Object.assign(E.turbo, twin ? { K: 2500, K2: 1.7, PRmax: 4.6, mOpt: 0.27, mChoke: 0.64, mSpool: 0.050, etaC: 0.76, PRt: 3.2, name: 'hybrid' } : { K: 5200, PRmax: 3.6, mOpt: 0.20, mChoke: 0.42, mSpool: 0.062, etaC: 0.76, PRt: 3.0 });
  if (b.turbo === 'compound') Object.assign(E.turbo, { K: 4200, K2: 3.2, PRmax: 6.8, mOpt: 0.52, mChoke: 1.42, mSpool: 0.068, etaC: 0.76, etaT: 0.72, PRt: 4.2 });
  if (b.fuel === 'r90') E.pumpKW *= 1.286; if (b.fuel === 'dual') { E.pumpKW *= 1.65; } if (b.fuel === 'big') { E.pumpKW *= 2.6; E.injKW *= 2.35; }
  if (b.exhaust === 'pipe') { E.dpf *= 0.22; E.ve *= 1.02; }
  E.ic = b.ic === 'wagner' ? { eps: 0.88, UA: 980, C: 11500, dp: 0.02 } : { ...car.ic }; E.rad = car.rad;
  // calibrations: requested torque/power. Hardware decides how much of it arrives.
  let nt = named(b.tune); const G = nt ? nt.gen : b.tune; if (nt && !nt.eng.includes(car.engine)) nt = null;   // another engine's file: use the same stage for this one
  const S = { stock: [1, 1, 0, 0, 0], s1: [1.285, 1.30, 0.40, -0.06, 30], s2: [1.50, 1.68, 0.65, -0.11, 60], s3: [1.75, 1.98, 1.45, -0.12, 80], s4: [2.75, 3.75, 3.60, -0.14, 110] }[G].slice(), M = MAPS[car.engine]?.[G];
  if (M) { S[0] = M[0]; S[1] = M[1]; }
  if (nt?.noz) E.injKW *= nt.noz;
  if (nt) { S[0] = nt.nm / c.T; S[1] = nt.hp / 1.34102 / c.P; }
  c.T *= S[0] * k.torque; c.P *= S[1] * k.power; c.boost += S[2]; c.boost = 1 + (c.boost - 1) * k.boost; c.lamMin += S[3] - k.smoke * 0.08; c.lamT += S[3] * 0.8; c.egtMax += S[4];
  if (G !== 'stock') { c.nT2 += G === 's4' ? 700 : 250; if (!nt?.plug) E.nGov += 150; } if (G === 's4') { c.nT = 2400; c.nP += 600; E.nGov += 400; if (b.turbo === 'compound') { c.lamMin -= .07; c.egtMax += 60; E.ve *= 1.10; E.revs = .45; } } // race file: smoky, hot, with a ported head and cams (estimates, set so the reference car makes its published power)
  E.Tsafe = 1570;
  const og = b.tyres === 'touring' && car.og || 1, ty = { ...TYRES[b.tyres], muX: TYRES[b.tyres].muX * og, muY: TYRES[b.tyres].muY * (1 + (og - 1) * .7) }, sus = { stock: [1.20, 1.36, 0.28, 0], sport: [1.45, 1.62, 0.33, 0.020], kw: [1.75, 1.95, 0.40, 0.030] }[b.susp];
  const mass = car.mass - { stock: 0, light: 70, gutted: 190 }[b.weight];
  // Slip limits: about 1.29 x the maker's input rating (ZF 6HP28 and 8HP70 700 Nm, ZF 5HP24 420 Nm, GM 5L50 422 Nm). The margin is an estimate.
  // With raised line pressure an unopened 6HP has survived 1,000 lb-ft cars (Diesel World), so its TCU option goes further.
  const cap0 = car.cap || (car.auto ? 900 : Math.max(620, E.cal.T * 1.0));
  const x = car.auto && !car.cap && !car.hp8 ? XHP[b.trans] : null, six = car.auto && !car.cap && !car.hp8, sh = car.hp8 ? 0.20 : car.auto ? { stock: 0.26, tcu: 0.17, built: 0.14 }[b.gearbox] : 0.34;
  return { car, build: b, tune: k, E, ty, mass: mass + 80, dry: mass, h: car.h - sus[3], fHz: [sus[0], sus[1]], zeta: sus[2], suv: !!car.suv || car.body.startsWith('suv'),
    gearCap: Math.max(x ? x.cap : 0, cap0 * { stock: 1, tcu: car.auto && !car.cap ? 1.8 : 1.35, built: 2.4, hp8: 900 / cap0, hp8b: 2160 / cap0 }[b.gearbox]), shiftT: x ? Math.min(sh, .26 * x.S) : sh, shiftD: x ? Math.min(sh, .26 * x.D) : sh, early: x ? 1 : 0, forceUp: six && !x?.hold, dwell: car.hp8 ? 0.35 : 0.55, K0: b.gearbox === 'built' || b.gearbox === 'hp8b' ? 80 : 90,
    lsd: b.diff === 'lsd', vmax: G === 'stock' || nt?.plug ? car.vmax : 0, brake: { stock: { cap: 1, mu: 1, fade: 480, C: 1 }, pads: { cap: 1, mu: 1.03, fade: 680, C: 1 }, bbk: { cap: 1.2, mu: 1.05, fade: 720, C: 1.35 } }[b.brakes] };
}
export const buildCost = b => Object.entries(b).reduce((s, [k, v]) => s + (PARTS[k].opts.find(o => o.id === v)?.price || 0), 0);

// What a rival drives: 'same' = your parts, 'tyres' = factory on your tyres, 'stock' = factory, 'mixed' = one of these builds each. Mixed goes round the list from a
// starting point set by the section and your car, so a restart meets the same field.
const FIELD = [{}, { gen: 's1', tyres: 'summer' }, { gen: 's2', exhaust: 'pipe', tyres: 'summer', susp: 'sport', trans: 'xhp2' }, { tyres: 'summer', susp: 'sport', brakes: 'pads' }, { gen: 's1', ic: 'wagner', tyres: 'summer', trans: 'xhp1' },
  { gen: 's3', turbo: 'hybrid', fuel: 'dual', exhaust: 'pipe', ic: 'wagner', gearbox: 'built', diff: 'lsd', tyres: 'track', susp: 'kw', brakes: 'bbk' }, { gen: 's2', exhaust: 'pipe', ic: 'wagner', tyres: 'track', susp: 'kw', brakes: 'pads', trans: 'xhp3', diff: 'lsd' }];
export function rivalBuild(cfg, car, i) {
  const own = carBy(cfg.car); if (own && petrol(own) && cfg.match !== 'mixed') return defaultBuild(); const b = defaultBuild(), m = cfg.match === true ? 'same' : cfg.match || 'stock'; if (m === 'same') return { ...cfg.build }; if (m === 'tyres') return { ...b, tyres: cfg.build.tyres }; if (m !== 'mixed') return b;
  const F = cfg.level === 'fast' ? [5, 6, 2, 4].map(k => FIELD[k]) : FIELD, { gen, ...parts } = F[(i * 3 + cfg.section * 2 + cfg.car.length) % F.length]; Object.assign(b, parts);
  if (gen) { const L = NAMED.filter(t => t.gen === gen && t.eng.includes(car.engine) && !t.plug && Object.entries(t.need || {}).every(([k, v]) => b[k] === v)); b.tune = L.length ? L[(i + cfg.section) % L.length].id : gen; } return b;
}
// Which cars line up. Flat out brings the quickest ones for their weight; the other levels take a turn through the whole range.
export function rivalCars(cfg, n) {
  if (cfg.field) return cfg.field.slice(0, n).map(([id, b]) => [carBy(id), { ...defaultBuild(), ...b }]); // a campaign event brings its own
  if (cfg.level !== 'fast') return Array.from({ length: n }, (_, i) => { const c = CARS[(i * 3 + cfg.car.length + cfg.section) % CARS.length]; return [c, rivalBuild(cfg, c, i)]; });
  const P = c => c.pub.hp / c.mass * (c.drive === 'awd' ? .97 : 1);
  return [...CARS].sort((a, b) => P(b) - P(a)).slice(0, n).map((c, i) => [c, rivalBuild(cfg, c, i)]).reverse();
}
