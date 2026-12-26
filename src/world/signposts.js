// Where every road sign stands. Positions come from three places, and each entry says which:
//   'map'  the sign itself is mapped in OpenStreetMap (speed limits, minimum speeds, message boards, city limits)
//   'geo'  the thing it names is at a known spot (river crossings, county lines, rest areas, overlooks, summits, mileposts, passing zones, curves and grades measured from the road)
//   'est'  the hazard is documented for that stretch or typical of it, but nobody has mapped the post, so the exact spot is an estimate
const { abs, floor, round, sqrt, max, min } = Math, MI = 1609.344;
// [first milepost, last milepost, kind, plaque miles, side of the state line]
const I70 = {
  elk: [[256.2, 2], [170.8, 0], [195.6, 6]], deer: [[251, 8], [173, 15], [158, 15], [143.5, 4], [109, 15], [94, 15], [79, 10], [36, 5]], bear: [[254.6, 3], [180.5, 5]], lion: [[253, 5], [118.6, 0]], sheep: [[231.5, 4], [226.2, 2], [130.5, 0]], moose: [[204, 5], [189, 6]],
  rock: [[243.6, 2], [236.4, 1], [226.9, 2], [172.2, 2], [132.6, 6], [126.5, 6], [120.6, 4], [62.4, 5], [57.2, 4], [49.8, 5], [46.6, 0]],
  avalanche: [[217.6], [188.4]], chain: [[228.6], [219.4], [194.6], [184.6]], low: [[246.6], [212.6], [189.0]], wind: [[230.4], [60.5]], utah: { cattle: [[229, 20], [208, 20], [184, 15]], deer: [[178, 10]], wind: [[222, 20], [198, 0]] }
};
const TOWN = [['240', 'Idaho Springs', 7526], ['228', 'Georgetown', 8530], ['226', 'Silver Plume', 9101], ['205', 'Silverthorne'], ['203', 'Frisco', 9097], ['147', 'Eagle', 6600], ['140', 'Gypsum', 6334], ['116', 'Glenwood Springs', 5761], ['105', 'New Castle', 5597], ['97', 'Silt', 5456], ['90', 'Rifle', 5348], ['75', 'Parachute', 5095], ['62', 'De Beque', 4951], ['42', 'Palisade', 4728]];
// far places on the green distance signs, by the exit you turn off at
const FAR = [['240', 'Idaho Springs'], ['228', 'Georgetown'], ['205', 'Silverthorne'], ['176', 'Vail'], ['147', 'Eagle'], ['116', 'Glenwood Springs'], ['90', 'Rifle'], ['31', 'Grand Junction'], ['19', 'Fruita']];
const PASS = {
  mcclure: { elk: [[29500, 8], [62500, 8]], deer: [[4200, 8], [20500, 10], [86500, 10], [118500, 6], [138500, 8]], bear: [[47600, 6], [70500, 5]], lion: [[31500, 0]], sheep: [[43300, 0]], cattle: [[74000, 6]], rock: [[37400, 3], [48200, 3], [57600, 3], [66200, 2], [93200, 3]], avalanche: [[53200]], low: [[60700]], slide: [[72600]] },
  independence: { elk: [[13200, 6]], deer: [[2600, 6], [59800, 4]], sheep: [[33800, 0]], moose: [[23600, 5]], bear: [[62600, 3]], lion: [[56800, 0]], rock: [[31800, 3], [39300, 3], [48600, 3], [57200, 2]], avalanche: [[27800], [43200]], low: [[38000]], narrow: [[50700], [55800]], closed: [[27200]], len35: [[12600]] },
  pikes: { deer: [[1500, 4]], elk: [[11800, 3]], bear: [[4700, 0]], sheep: [[21100, 4]], rock: [[13100, 2], [18300, 2], [22900, 3], [26500, 2]], bigfoot: [[6100]], uphill: [[900], [13900]], nogas: [[500]], treeline: [[18890]], low: [[20250]], elev: true },
  kebler: { elk: [[6800, 6], [27500, 5]], deer: [[1500, 5], [42500, 4]], bear: [[21800, 5]], lion: [[37200, 0]], moose: [[14600, 4]], cattle: [[12600, 10], [31000, 6]], rock: [[8700, 2], [34800, 3], [44500, 2]], closed: [[3300]], low: [[11700], [33600]], narrow: [[29400]], dust: [[4600]] },
  berthoud: { elk: [[4300, 5], [34200, 4]], deer: [[1100, 6]], moose: [[24800, 8], [40600, 3]], bear: [[36200, 0]], sheep: [[7200, 0]], rock: [[9100, 2], [14800, 4]], avalanche: [[17400], [23800]], low: [[23100]], chain: [[13600]] },
  pa6: { deer: [[6200, 6], [19800, 8], [40600, 10], [61800, 6]], bear: [[25600, 4], [52600, 5]], rock: [[22800, 1], [54200, 2]], low: [[59500], [60600]] },
  keys: { keydeer: [[117600, 3], [121000, 2], [127000, 2]], evac: [[6200], [20400], [50300], [86200], [131000], [152600]], fish: [[65150], [44500]], span: [[55150, ['CHANNEL 5 BRIDGE']], [65230, ['LONG KEY BRIDGE']], [95000, ['SEVEN MILE BRIDGE']], [111600, ['BAHIA HONDA BRIDGE']]] },
  ronda: { cattle: [[26600, 0], [35600, 0]], deer: [[10400, 0], [17600, 0], [23200, 0], [30400, 0]], rock: [[8600, 0], [13800, 0], [19400, 0], [27800, 0]] },
  loveland: { sheep: [[2900, 0]], elk: [[13600, 5]], moose: [[18200, 4]], deer: [[24600, 4]], bear: [[17200, 0]], rock: [[1900, 2], [7300, 3]], avalanche: [[1200], [6900]], low: [[6400]], hazmat: [[700]] }
};
const COUNTY = { i70: [[23500, 'CLEAR CREEK'], [76940, 'SUMMIT'], [115600, 'EAGLE'], [212310, 'GARFIELD'], [317860, 'MESA'], [423690, 'GRAND'], [534420, 'EMERY']], mcclure: [[24530, 'PITKIN'], [54330, 'GUNNISON'], [58060, 'PITKIN'], [60060, 'GUNNISON'], [101310, 'DELTA']], independence: [[37530, 'PITKIN']], berthoud: [[22710, 'GRAND']], pa6: [[33000, 'POTTER']], loveland: [[6000, 'SUMMIT']] };

export function signposts(route, data = {}) {
  const wb = route.wb, id = route.id === 'i70' || !route.roads ? 'i70' : route.id, D = data[id] || {}, out = [], end = wb.n * 10 - 180, i70 = id === 'i70', tun = s => wb.fl[min(wb.n - 1, floor(s / 10))] & 2;
  const put = (s, kind, src, ...a) => { if (s > 240 && s < end && !tun(s)) out.push({ s: round(s), kind, src, a }); };
  const co = mp => route.stateLine - (mp + .9) * MI, ut = mp => route.stateLine + (231.7 - mp) * MI, vl = s => wb.vlim[min(wb.n - 1, floor(s / 10) + 12)];
  for (const [s, kind, v, m] of D.post || []) if (kind === 'speed') { if (vl(s) === v) put(s, 'speed', 'map', v, m); } else put(s, kind, 'map', v);
  for (const [s, n, river] of D.creek || []) put(s - 35, 'creek', 'geo', n, river);
  for (const [s, n] of COUNTY[id] || []) put(s - 12, 'county', 'geo', n);
  for (const [s, n] of D.view || []) if (!(route.summit && abs(s - route.summit[0]) < 300)) { put(s - 420, 'view', 'geo', n, 0); put(s - 40, 'view', 'geo', n, 1); }
  for (const [s, n] of D.rest || []) { const t = n.replace(/^CDOT Rest Area( and Welcome Center)?:? ?/, ''); put(s - MI, 'rest', 'geo', t, 0); put(s - 260, 'rest', 'geo', t, 1); }
  const cities = {}; for (const [s, n, el] of D.city || []) { const c = n.replace(/ ?¶.*| \d+ feet.*/g, '').trim(), e = (n.match(/(\d{4,5}) f/) || [])[1]; if (!cities[c]) { cities[c] = 1; put(s, 'city', 'map', c, e ? +e : 0); } }
  const kinds = o => { for (const k of Object.keys(o)) if (Array.isArray(o[k])) for (const [q, mi] of o[k]) put(q, k, 'est', mi || 0); };
  if (i70) {
    const at = r => route.exits.find(e => e.ref === r && (e.s < route.stateLine))?.s;
    for (const [k, L] of Object.entries(I70)) if (Array.isArray(L)) for (const [mp, mi] of L) put(co(mp), k, 'est', mi || 0);
    for (const [k, L] of Object.entries(I70.utah)) for (const [mp, mi] of L) put(ut(mp), k, 'est', mi || 0);
    for (const [r, n, el] of TOWN) { const s = at(r); if (s && !cities[n]) put(s - 900, 'city', 'est', n, el || 0); }
    const J = route.exits.filter(e => e.ref && e.name !== 'Runaway Truck Ramp'); let last = -1e5; J.forEach((e, k) => { if ((J[k + 1]?.s ?? 1e9) - e.s < 1500) return; put(e.s + 620, 'route', 'est', '70'); if (e.s - last < 14000) return; last = e.s; const s = e.s + 1000, U = s > route.stateLine, far = U ? [['Green River', route.stateLine + (231.7 - 160) * MI]] : FAR.map(([r, n]) => [n, at(r)]).filter(q => q[1] > s + 5000); const L = far.length > 2 ? [far[0], far[1].concat(), far.find(q => q[0] === 'Grand Junction') || far[2]] : U ? far : [...far, ['Green River', route.stateLine + (231.7 - 160) * MI]]; put(s, 'dist', 'est', [...new Map(L.map(q => [q[0], q])).values()].map(q => [q[0], max(1, round((q[1] - s) / MI))])); });
  } else {
    kinds(PASS[id] || {});
    if (id === 'pikes') for (const f of [8000, 9000, 10000, 11000, 12000, 13000, 14000]) { const i = wb.Y.findIndex(y => y * 3.28084 > f); if (i > 30) put(i * 10, 'elev', 'geo', f); }
    if (route.dirt) for (let i = 30; i < wb.n - 30; i++) if ((wb.fl[i] & 8) !== (wb.fl[i - 1] & 8)) put(i * 10 - (wb.fl[i] & 8 ? 150 : 0), wb.fl[i] & 8 ? 'gravel' : 'paved', 'geo');
    if (wb.pf) for (let i = 30; i < wb.n - 30; i++) if (wb.pf[i] > .5) { let e = i; while (e < wb.n - 1 && wb.pf[e] > .5) e++; if (e - i > 28) { put(i * 10, 'pass', 'geo', 1); put(e * 10, 'pass', 'geo', 0); } i = e; }
  }
  return out;
}
// Keep posts readable: mapped and measured ones stay put, estimated ones shuffle along to the nearest gap, and whatever still clashes is dropped.
export function spread(list, gap = 48) {
  const rank = q => q.src === 'est' ? 2 : q.src === 'geo' ? 1 : 0, kept = [], used = []; // used: sorted stations on the right-hand side
  const clear = s => { let lo = 0, hi = used.length; while (lo < hi) { const m = (lo + hi) >> 1; used[m] < s ? lo = m + 1 : hi = m; } return !(used[lo] - s < gap || s - used[lo - 1] < gap) ? lo : -1; };
  for (const q of [...list].sort((a, b) => rank(a) - rank(b) || (a.pri || 0) - (b.pri || 0) || a.s - b.s)) { if (q.side === -1) { kept.push(q); continue; } const T = rank(q) === 0 ? [0, 15, -15, 30, -30] : rank(q) === 1 ? [0, 25, -25, 50, -50, 75, -75] : [0, 50, -50, 100, -100, 150, -150, 200, -200, 300, -300, 400, -400]; for (const d of T) { const k = clear(q.s + d); if (k >= 0) { used.splice(k, 0, q.s + d); q.s += d; kept.push(q); break; } } }
  return kept.sort((a, b) => a.s - b.s);
}
