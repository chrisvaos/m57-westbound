// Open rooms: strangers find each other through numbered places, with no list and no server of our own.
import { Peer, net } from './fakepeer.mjs'; import { Room, meet, placeCode, newCode, OPEN, MOST, PRE } from '../src/net.js'; import { defaultBuild } from '../src/data/cars.js';
let bad = 0; const ok = (c, t) => { if (!c) { bad++; console.log('BAD', t); } else console.log('ok ', t); }, zz = t => new Promise(r => setTimeout(r, t)), at = n => net.get(PRE + placeCode(n));
const me = { name: 'Rude Name', car: 'e90us', color: '#123f94', build: defaultBuild(), tune: {} };
// a player as src/friends.js runs one: look for a room, start driving if first, look again when the host goes
function player(s = 100) { const P = { log: [], s, on: true }; const make = () => { const R = new Room({ pub: true, lib: Peer, routes: ['i70', 'pikes'], on: { load() { P.log.push('load'); setTimeout(() => P.R === R && R.live && R.loaded(), P.slow || 40); }, go: () => P.log.push('go'), closed: () => { P.log.push('closed'); if (P.on) P.find(P.s); }, left: id => P.log.push('left' + id) } }); return R; };
  P.find = async (from = null) => { P.R = null; if (from !== null) await zz(300 + Math.random() * 600); const R = await meet({ make, me, set: { route: 'pikes', mode: 'race', section: 3, wet: 2, touch: true }, ok: () => P.on, patience: 1500 }); P.R = R; if (R.host) { R.whereabouts = () => P.s; R.begin([], from); } return P; }; P.quit = () => { P.on = false; P.R?.leave(); }; return P; }
const driving = P => P.R?.phase === 'drive', hosts = L => new Set(L.map(p => p.R.code)).size;
ok(Array.from({ length: 4000 }, newCode).every(c => !c.includes('O')) && placeCode(1, 'chrisvaos.github.io') === 'OPEN11' && placeCode(1, 'localhost') !== 'OPEN11', 'private codes never land on an open place, and a local copy keeps to its own');
await Promise.all([
  (async () => { // ---- three arrive one after another ----
    const A = await player(5000).find(); await zz(500); ok(A.R.host && driving(A) && A.R.code === placeCode(1), 'the first one starts a room and drives'); ok(Object.entries(OPEN).every(([k, v]) => A.R.set[k] === v) && A.R.set.section === 3, 'open rooms have fixed rules, whatever was asked for');
    const B = await player().find(), C = await player().find(); await zz(500); ok(!B.R.host && !C.R.host && driving(B) && driving(C) && B.R.at === 5000, 'later ones join it, and start near the host'); ok(C.R.who.size === 3 && [A, B, C].every(p => [...p.R.who.values()].every(w => w.name === `Driver ${w.id}`)), 'nobody\u2019s typed name is shown');
    // ---- someone comes in while the first is still loading ----
    A.s = 7777; A.quit(); B.s = 9000; C.s = 9100; await zz(4500); ok(driving(B) && driving(C) && hosts([B, C]) === 1 && [B, C].filter(p => p.R.host).length === 1, 'when the host leaves, the others find each other again'); const H = B.R.host ? B : C, K = H === B ? C : B; ok(H.R.at === H.s && K.R.at === H.s, 'and carry on from where they were');
    // ---- a full room ----
    const more = await Promise.all(Array.from({ length: MOST - 2 }, () => player().find())); await zz(600); ok(H.R.who.size === MOST && more.every(p => driving(p) && p.R.code === placeCode(1)), `${MOST} fit in one room`); const X = await player().find(), Y = await player().find(); await zz(500); ok(X.R.host && X.R.code === placeCode(2) && Y.R.code === X.R.code && driving(Y), 'the ninth starts a second room and the tenth joins it');
    // ---- the first room empties: a newcomer goes to the people in the second ----
    for (const p of [...more, K, H]) p.quit(); await zz(1500); ok(!at(1), 'an empty place comes free'); const Z = await player().find(); await zz(500); ok(Z.R.code === placeCode(2) && driving(Z) && Z.R.who.size === 3 && !at(1), 'a newcomer finds the people in the second room');
    for (const p of [X, Y, Z]) p.quit(); await zz(1500);
    // ---- a crowd at the same moment ----
    const all = Array.from({ length: 6 }, () => player()); await Promise.all(all.map(p => p.find())); await zz(2500); ok(all.every(driving) && hosts(all) === 1, 'six arriving at once end up in one room'); for (const p of all) p.quit(); await zz(800);
    // ---- in while the host is still loading the road ----
    const S = player(4321); S.slow = 900; await S.find(); const T = await player().find(); await zz(200); ok(!driving(S) && T.log.length === 0, 'someone arriving while the host loads waits'); await zz(1500); ok(driving(S) && driving(T) && T.R.at === 4321, 'and is let in as soon as the host is ready'); T.quit(); S.quit(); await zz(800);
    // ---- a dead place: the matchmaker still holds the code but nobody answers ----
    const dead = { connect() { }, emit() { }, cs: { push() { } } }; net.set(PRE + placeCode(1), dead); const t0 = performance.now(), D = await player().find(); await zz(400); ok(D.R.code === placeCode(2) && driving(D), `a place that does not answer is skipped, ${((performance.now() - t0) / 1000).toFixed(1)} s`); D.quit(); net.delete(PRE + placeCode(1)); await zz(400);
    // ---- cancelling ----
    const Q = player(), f = Q.find().then(() => 'in', e => e.type); Q.on = false; ok(await f === 'quit' && (await zz(500), !at(1) && !at(2)), 'cancelling leaves nothing behind');
  })()]);
console.log(bad ? bad + ' BAD' : 'open: all ok'); process.exit(bad ? 1 : 0);
