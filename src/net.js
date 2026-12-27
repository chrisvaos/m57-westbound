// Driving with friends. One player opens a room and is its host; the others connect straight to that player's browser (WebRTC).
// The free public PeerJS server only introduces the browsers to each other. Nothing here runs, or is even downloaded, until someone opens or joins a room.
// Every browser runs its own car with the full physics and sends the result 20 times a second. Between packets the others are carried forward by their speed and turn rate.
import { carBy, PARTS, TUNES, defaultBuild } from './data/cars.js'; import { KIND } from './world/traffic.js';
const { min, max, abs, floor, hypot, exp, sqrt } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/+esm', PRE = 'm57w-', PROTO = 1, MOST = 8, NP = 23, NT = 8;
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => ABC[b % ABC.length]).join('');
// Open rooms, for people who do not know each other: numbered places with fixed codes, so no list and no server of our own are needed. Codes made by newCode never contain an O. A copy running on this computer keeps to its own places.
export const PLACES = 20, OPEN = { route: 'i70', mode: 'free', dist: 0, traffic: 1, light: 'morning', wet: 0, touch: false }, placeCode = (n, host = globalThis.location?.hostname) => (/^(localhost|127\.0\.0\.1)$/.test(host || '') ? 'OTRY' : 'OPEN') + PROTO.toString(36).toUpperCase() + n.toString(36).toUpperCase();
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
// ---- nothing that arrives from another browser is used before it has been through these ----
const num = (x, a, b, d) => typeof x === 'number' && isFinite(x) ? clamp(x, a, b) : d, pick = (x, L, d) => L.includes(x) ? x : d;
export const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, 16) || 'Driver';
export function cleanCar(m) {
  const c = carBy(m?.car) || carBy('e90us'), build = defaultBuild(), tune = { ...TUNES }; for (const k in PARTS) if (PARTS[k].opts.some(o => o.id === m?.build?.[k])) build[k] = m.build[k];
  for (const [k, a, b] of [['boost', .8, 1.25], ['torque', .7, 1.2], ['power', .7, 1.2], ['smoke', -1, 1], ['springs', .8, 1.6], ['dampers', .6, 1.8], ['arbF', .5, 2], ['arbR', .5, 2], ['camberF', -3.5, 0], ['camberR', -3, 0], ['bias', .55, .78]]) tune[k] = num(m?.tune?.[k], a, b, tune[k]);
  return { name: cleanName(m?.name), car: c.id, color: /^#[0-9a-f]{6}$/i.test(m?.color) ? m.color : '#e4e6e6', build, tune };
}
export function cleanSet(m, routes) { return { route: pick(m?.route, routes, 'i70'), section: floor(num(m?.section, 0, 40, 0)), mode: pick(m?.mode, ['race', 'free'], 'race'), dist: pick(m?.dist, [0, 3, 5, 10], 5), traffic: pick(m?.traffic, [0, 1, 2], 1), light: pick(m?.light, ['morning', 'noon', 'golden', 'night'], 'morning'), wet: pick(m?.wet, [0, 1, 2], 0), touch: m?.touch !== false }; }
const vec = (a, m) => [0, 1, 2].map(i => num(a?.[i], -m, m, 0));
export const cleanDeck = L => Array.isArray(L) ? L.slice(0, 40).filter(k => Object.hasOwn(KIND, k)) : [];

export class Room {
  // on: { change, load, go, end, fin, error }. now() can be replaced in tests.
  constructor({ on = {}, routes = ['i70'], lib = null, now = () => performance.now(), pub = false }) { this.on = on; this.pub = pub; /* an open room: fixed rules, and nobody's typed name is sent or shown */ this.routes = routes; this.lib = lib; this.now = now; this.who = new Map(); this.links = new Map(); this.spare = new Map(); this.run = 0; this.phase = 'off'; this.host = false; this.id = 0; this.off = 0; this.rtt = 0; this.pings = []; this.set = cleanSet({}, routes); this.last = {}; this.tT = 0; this.tP = 0; this.goAt = 0; this.ready = new Set(); this.fins = new Map(); }
  get live() { return this.phase === 'lobby' || this.phase === 'load' || this.phase === 'drive'; }
  rules(s) { const c = cleanSet(s, this.routes); return this.pub ? { ...c, ...OPEN } : c; }
  card(id, m) { const c = cleanCar(m); if (this.pub) c.name = `Driver ${id}`; return { id, ...c }; }
  time() { return this.now() + this.off; } // the host's clock
  async peer(id) { const Peer = this.lib || (await import(LIB)).Peer; return new Promise((ok, no) => { const p = this.p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 }), t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 15000); p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', e => { clearTimeout(t); if (this.phase === 'dial') no(e); else if (e.type !== 'peer-unavailable') console.warn('room', e.type); }); p.on('disconnected', () => { if (this.p === p && !p.destroyed && this.host && this.live) setTimeout(() => { try { p.disconnected && !p.destroyed && p.reconnect(); } catch { } }, 1500); }); }); }
  // ---- opening and joining ----
  async open(me, set, code = '') { // with a code: that place or nothing
    this.phase = 'dial'; this.host = true; this.id = 1; this.next = 2; this.set = this.rules(set);
    for (let k = code ? 4 : 0; ; k++) { this.code = code || newCode(); try { await this.peer(PRE + this.code); break; } catch (e) { this.p?.destroy(); if (e.type === 'unavailable-id' && k < 4) continue; this.phase = 'off'; throw e; } }
    this.who.set(1, this.card(1, me)); this.phase = 'lobby'; this.p.on('connection', c => this.incoming(c)); this.beat = setInterval(() => this.pulse(), 2000); this.on.change?.(); return this.code;
  }
  incoming(c) {
    const link = () => [...this.links.values()].find(l => l.peer === c.peer); if (c.label === 'pos') { this.spare.set(c.peer, c); const l = link(); if (l) l.pos = c; c.on('data', d => { const L = link(); if (L) this.packet(d, L.id); }); c.on('close', () => this.spare.delete(c.peer)); return; }
    if (c.label !== 'ctl') { c.close(); return; }
    let L = null; c.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (!L) { if (m.t !== 'hi') return; const no = m.v !== PROTO ? 'version' : this.who.size >= MOST ? 'full' : link() ? 'twice' : ''; if (no) { c.send({ t: 'no', why: no }); setTimeout(() => c.close(), 800); return; }
        L = { id: this.next++, peer: c.peer, ctl: c, pos: this.spare.get(c.peer) || null, seen: this.now() }; this.links.set(L.id, L); this.who.set(L.id, this.card(L.id, m)); c.send({ t: 'you', id: L.id }); this.roster(); if (this.phase === 'drive' && this.set.mode === 'free') this.late(L); return; }
      L.seen = this.now(); if (m.t === 'car') { this.who.set(L.id, this.card(L.id, m)); this.roster(); }
      else if (m.t === 'ping') c.send({ t: 'pong', a: num(m.a, -1e15, 1e15, 0), b: this.now() });
      else if (m.t === 'ready' && m.n === this.run) { this.ready.add(L.id); this.check(L); }
      else if (m.t === 'fin' && m.n === this.run) this.finish(L.id, num(m.time, 1, 86400, 0));
      else if (m.t === 'bump' && m.n === this.run) this.shove(L.id, m); else if (m.t === 'hit' && m.n === this.run) this.on.hit?.(L.id, m); else if (m.t === 'evict' && m.n === this.run && Array.isArray(m.ids)) this.on.evict?.(L.id, m.ids.slice(0, 40).filter(Number.isInteger));
      else if (m.t === 'bye') this.gone(L.id);
    });
    c.on('close', () => L && this.gone(L.id)); c.on('error', () => L && this.gone(L.id));
  }
  async join(code, me, patience = 20000) {
    this.phase = 'dial'; this.host = false; this.code = cleanCode(code); let p; try { p = await this.peer(); } catch (e) { this.p?.destroy(); this.phase = 'off'; throw e; }
    await new Promise((ok, no) => {
      const fail = e => { clearTimeout(t); if (this.phase !== 'dial') return; this.phase = 'off'; p.destroy(); no(e instanceof Error ? e : new Error(e)); }, t = setTimeout(() => fail('blocked'), patience); p.on('error', e => fail(Object.assign(new Error(e.type), { type: e.type })));
      const c = this.ctl = p.connect(PRE + this.code, { label: 'ctl', reliable: true, serialization: 'json' }), o = this.pos = p.connect(PRE + this.code, { label: 'pos', reliable: false, serialization: 'raw' });
      o.on('data', d => this.packet(d, 1)); c.on('open', () => { const { id, ...x } = this.card(0, me); c.send({ t: 'hi', v: PROTO, ...x }); }); c.on('close', () => { fail('closed'); this.lost(); });
      c.on('data', m => { if (!m || typeof m !== 'object') return; this.heard = this.now(); if (m.t === 'no') { fail(pick(m.why, ['version', 'full', 'twice'], 'closed')); return; } if (m.t === 'you') { this.id = floor(num(m.id, 2, 1e6, 0)); this.phase = 'lobby'; clearTimeout(t); this.beat = setInterval(() => this.pulse(), 2000); for (let k = 0; k < 6; k++) setTimeout(() => this.ping(), 60 + k * 180); ok(); return; } if (this.id) this.told(m); });
    }); this.on.change?.();
  }
  told(m) {
    if (m.t === 'over') { this.lost(); return; } // the host is closing the room
    if (m.t === 'pong') { const n = this.now(), r = n - num(m.a, -1e15, 1e15, n); if (r < 0 || r > 8000) return; this.pings.push([r, num(m.b, -1e15, 1e15, n) - (num(m.a, -1e15, 1e15, n) + n) / 2]); if (this.pings.length > 12) this.pings.shift(); const b = this.pings.reduce((a, q) => q[0] < a[0] ? q : a); this.rtt = b[0]; this.off = b[1]; return; }
    if (m.t === 'room') { const W = new Map(); for (const w of Array.isArray(m.who) ? m.who.slice(0, MOST) : []) if (Number.isInteger(w?.id)) W.set(w.id, this.card(w.id, w)); const left = [...this.who.keys()].filter(k => !W.has(k)); this.who = W; this.set = this.rules(m.set); this.busy = !!m.busy; for (const id of left) this.on.left?.(id); this.on.change?.(); return; }
    if (m.t === 'load') { this.run = floor(num(m.n, 0, 1e9, 0)); this.set = this.rules(m.set); this.order = (Array.isArray(m.order) ? m.order : []).filter(k => this.who.has(k)); this.deck = cleanDeck(m.deck); this.at = typeof m.at === 'number' ? num(m.at, 0, 1e7, 0) : null; this.phase = 'load'; this.goAt = 0; this.fins.clear(); this.last = {}; this.on.load?.(); return; }
    if (m.n !== this.run) return;
    if (m.t === 'bump') { this.on.bump?.(m.from, vec(m.dv, 40), vec(m.dw, 15)); return; } if (m.t === 'go') { this.goAt = num(m.at, 0, 1e15, 0); this.phase = 'drive'; this.on.go?.(); } else if (m.t === 'fin') { this.fins.set(m.id, num(m.time, 1, 86400, 0)); this.on.fin?.(m.id, this.fins.get(m.id)); } else if (m.t === 'end') { this.phase = 'lobby'; this.on.end?.(); this.on.change?.(); }
  }
  // ---- the host's side of a run ----
  roster() { this.all({ t: 'room', set: this.set, who: [...this.who.values()], busy: this.phase !== 'lobby' }); this.on.change?.(); }
  all(m, but) { for (const l of this.links.values()) if (l.id !== but && l.ctl.open) try { l.ctl.send(m); } catch { } }
  settings(s) { if (!this.host) return; const a = JSON.stringify(this.set); this.set = this.rules(s); if (JSON.stringify(this.set) !== a) this.roster(); }
  begin(deck, at = null) { // at: how far along the road to start, when a drive is being carried on
    this.run++; this.phase = 'load'; this.deck = cleanDeck(deck); this.order = [...this.who.keys()].sort((a, b) => ((a * 7 + this.run * 3) % 11) - ((b * 7 + this.run * 3) % 11) || a - b); this.at = at; this.goAt = 0; this.ready.clear(); this.fins.clear(); this.last = {}; this.roster(); this.all({ t: 'load', n: this.run, set: this.set, order: this.order, deck: this.deck, ...(at === null ? {} : { at }) }); const n = this.run; clearTimeout(this.slow); this.slow = setTimeout(() => { if (this.run === n && this.phase === 'load') this.go(); }, 60000); this.on.load?.(); }
  late(L) { L.ctl.send({ t: 'load', n: this.run, set: this.set, order: [...this.who.keys()], deck: this.deck, at: this.whereabouts?.() ?? 0 }); }
  check(L) { if (this.phase === 'drive') { L?.ctl.send({ t: 'go', n: this.run, at: this.goAt }); return; } if (this.phase === 'load' && this.order.every(k => !this.who.has(k) || this.ready.has(k))) this.go(); }
  go() { clearTimeout(this.slow); this.goAt = this.now() + (this.set.mode === 'race' ? 3500 : 300); this.phase = 'drive'; this.all({ t: 'go', n: this.run, at: this.goAt }); this.on.go?.(); if (this.set.mode === 'free') for (const l of this.links.values()) if (!this.order.includes(l.id)) this.late(l); /* came in while the others were loading */ }
  end() { if (!this.host) return; clearTimeout(this.slow); this.phase = 'lobby'; this.all({ t: 'end', n: this.run }); this.on.end?.(); this.roster(); }
  finish(id, time) { if (!time || this.fins.has(id)) return; this.fins.set(id, time); this.all({ t: 'fin', n: this.run, id, time }); if (id !== this.id) this.on.fin?.(id, time); }
  gone(id) { const l = this.links.get(id); if (!l) return; this.links.delete(id); this.who.delete(id); try { l.ctl.close(); l.pos?.close(); } catch { } this.ready.delete(id); this.on.left?.(id); this.roster(); if (this.phase === 'load') this.check(); }
  // ---- both sides ----
  loaded() { if (this.host) { this.ready.add(1); this.check(); } else this.ctl.send({ t: 'ready', n: this.run }); }
  done(time) { if (this.host) this.finish(1, time); else { this.fins.set(this.id, time); this.ctl.send({ t: 'fin', n: this.run, time }); } }
  mine(me) { const was = this.who.get(this.id); if (!was || !this.live) return; const n = this.card(this.id, me), { id, ...c } = n; if (JSON.stringify(n) === JSON.stringify(was)) return; this.who.set(this.id, n); if (this.host) this.roster(); else this.ctl.send({ t: 'car', ...c }); }
  tell(m) { if (!this.host && this.ctl?.open) this.ctl.send({ ...m, n: this.run }); }
  ping() { if (this.ctl?.open) this.ctl.send({ t: 'ping', a: this.now() }); }
  pulse() { if (this.host) { for (const l of [...this.links.values()]) if (this.now() - l.seen > 25000) this.gone(l.id); } else { this.ping(); if (this.now() - this.heard > 25000) this.lost(); } }
  lost() { if (!this.live) return; this.leave(); this.on.closed?.(); }
  leave() { if (this.phase === 'off') return; this.phase = 'off'; clearInterval(this.beat); clearTimeout(this.slow); if (this.host) this.all({ t: 'over' }); else if (this.ctl?.open) try { this.ctl.send({ t: 'bye' }); } catch { } const p = this.p; setTimeout(() => p?.destroy(), 250); this.who.clear(); this.links.clear(); this.on.change?.(); }
  // When two players touch, the one with the lower number works the collision out for both cars and sends the other its share, so no momentum is made or lost on the way.
  bump(to, dv, dw) { const m = { t: 'bump', to, dv, dw }; if (this.host) this.shove(1, m); else this.tell(m); }
  shove(from, m) { if (m.to === 1 && from !== 1) this.on.bump?.(from, vec(m.dv, 40), vec(m.dw, 15)); else { const l = this.links.get(m.to); if (l && l.id !== from) l.ctl.send({ t: 'bump', n: this.run, from, dv: vec(m.dv, 40), dw: vec(m.dw, 15) }); } }
  // ---- positions ----
  sendCar(v, rev) {
    const T = this.time(); if (T - (this.tP || 0) < 48) return; this.tP = T; const a = new Float64Array(NP), W = v.W; a.set([1, this.id, this.run, T, ...v.p, ...v.q, ...v.v, ...v.w, W[0].steer, v.brk, v.we, v.eng.soot, max(W[0].vs, W[1].vs, W[2].vs, W[3].vs), rev ? 1 : 0]); this.shout(a.buffer);
  }
  shout(b, but) { if (this.host) { for (const l of this.links.values()) if (l.id !== but && l.pos?.open) try { l.pos.send(b); } catch { } } else if (this.pos?.open) try { this.pos.send(b); } catch { } }
  packet(d, from) {
    const b = d instanceof ArrayBuffer ? d : ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : null; if (!b || b.byteLength % 8 || b.byteLength < 32 || b.byteLength > 4096) return; const a = new Float64Array(b); for (const x of a) if (!isFinite(x)) return; if (!this.host) this.heard = this.now(); else { const l = this.links.get(from); if (l) l.seen = this.now(); } if (a[2] !== this.run) return;
    if (a[0] === 1 && a.length === NP) { if (this.host) { a[1] = from; this.shout(b, from); } else if (!this.who.has(a[1]) || a[1] === this.id) return; const Q = hypot(a[7], a[8], a[9], a[10]); if (abs(Q - 1) > .05 || hypot(a[11], a[12], a[13]) > 160 || hypot(a[14], a[15], a[16]) > 60 || hypot(a[4], a[6]) > 1e7) return; if (this.last[a[1]]?.[3] >= a[3]) return; if (a[3] > this.time() + 1500) return; this.last[a[1]] = a; this.on.pos?.(a[1], a); }
    else if (a[0] === 2 && !this.host && (a.length - 4) % NT === 0 && !(this.tT > a[3])) { this.tT = a[3]; this.on.traffic?.(a); }
  }
  sendTraffic(C) { const T = this.time(); if (T - (this.tS || 0) < 195 || !this.links.size) return; this.tS = T; const a = new Float64Array(4 + C.length * NT); a.set([2, 0, this.run, T]); C.forEach((t, i) => { const b = t.b, f = (t.dead ? 1 : 0) | (t.eb ? 2 : 0) | (b ? 4 : 0) | (t.brk ? 8 : 0); a.set(b ? [f, b.x, b.z, b.yaw, b.vx, b.vz, b.w, 0] : [f, t.s, t.d, t.v, t.ang, 0, 0, 0], 4 + i * NT); }); this.shout(a.buffer); }
}

// ---- finding an open room ----
// Take the first place if it is free, which makes this player its host; otherwise join whoever has it; if that room is full or out of reach, try the next place.
// make() gives a new Room for every attempt, so nothing left over from a failed one can disturb the next.
export async function meet({ make, me, set = {}, ok = () => true, wait = ms => new Promise(r => setTimeout(r, ms)), patience = 12000, places = PLACES }) {
  const quit = R => { R?.leave(); throw Object.assign(new Error('quit'), { type: 'quit' }); }, claim = async n => { const R = make(); try { await R.open(me, set, placeCode(n)); return R; } catch (e) { if (e.type === 'unavailable-id') return null; throw e; } }; let far = false;
  for (let n = 1; n <= places; n++) for (let k = 0; k < 4; k++) {
    if (!ok()) quit(); const H = await claim(n); if (!ok()) quit(H);
    if (H) { // The first place can empty while people are still in the second. Look there before settling down alone.
      if (n < places) { let N; try { N = await claim(n + 1); } catch { } if (N) N.leave(); else if (N === null) { const J = make(); let got = false; try { await J.join(placeCode(n + 1), me, patience / 2); got = true; } catch { } if (got) { if (!ok()) { H.leave(); quit(J); } if (H.who.size > 1) J.leave(); else { H.leave(); return J; } } } }
      if (!ok()) quit(H); return H;
    }
    const R = make(); try { await R.join(placeCode(n), me, patience); } catch (e) {
      const w = e.type || e.message; if (w === 'peer-unavailable' || w === 'closed') { await wait(300 + Math.random() * 900); continue; } // its host has just left
      if (w === 'blocked') far = true; if (['full', 'version', 'blocked', 'twice'].includes(w)) break; throw e;
    }
    if (!ok()) quit(R); return R;
  }
  throw Object.assign(new Error('none'), { type: far ? 'blocked' : 'crowded' });
}

// ---- carrying another player's car forward between packets ----
export function hear(c, a, now) { // a new packet: note where the car is drawn now, so the difference can be blended away instead of jumping
  const v = c.v, n = c.net ||= {}, first = !n.on, was = [...v.p], late = clamp((now - a[3]) / 1000, 0, .5); n.lat = n.lat === undefined ? late : n.lat + (late - n.lat) * .1; if (n.kicks) n.kicks = n.kicks.filter(k => a[3] < k.t + n.lat * 1000 + 15 && now < k.t + 1500); n.a = a; n.age = late; n.on = true; ahead(n, v); if (first || hypot(was[0] - v.p[0], was[1] - v.p[1], was[2] - v.p[2]) > 12) { n.e = [0, 0, 0]; n.q = null; } else n.e = [was[0] - v.p[0], was[1] - v.p[1], was[2] - v.p[2]]; carry(c, 0);
}
function ahead(n, v) { // dead reckoning: the velocity turns with the car
  const a = n.a, t = min(n.age, .5), R = v.R; const wy = a[15], th = -wy * t / 2, C = Math.cos(th), S = Math.sin(th), vx = a[11] * C - a[13] * S, vz = a[11] * S + a[13] * C; v.p[0] = a[4] + vx * t; v.p[1] = a[5] + a[12] * t; v.p[2] = a[6] + vz * t; const C2 = Math.cos(-wy * t), S2 = Math.sin(-wy * t); v.v[0] = a[11] * C2 - a[13] * S2; v.v[1] = a[12]; v.v[2] = a[11] * S2 + a[13] * C2; v.w[0] = a[14]; v.w[1] = a[15]; v.w[2] = a[16]; if (n.kicks) for (const k of n.kicks) for (let i = 0; i < 3; i++) { v.v[i] += k.dv[i]; v.w[i] += k.dw[i]; v.p[i] += k.dv[i] * k.age; } // knocks already sent that this car's own packets do not show yet
  const [x, y, z, w] = [a[7], a[8], a[9], a[10]], h = t / 2, p = a[14], q = a[15], r = a[16]; const o = n.t ||= [0, 0, 0, 1]; o[0] = x + h * (w * p + y * r - z * q); o[1] = y + h * (w * q + z * p - x * r); o[2] = z + h * (w * r + x * q - y * p); o[3] = w - h * (x * p + y * q + z * r); const k = 1 / hypot(...o); for (let i = 0; i < 4; i++) o[i] *= k;
}
// a knock worked out here for another player's car: move it now, and add it up to be sent
export function knock(c, dv, dw, now) { const n = c.net; n.kicks ||= []; let k = n.kicks[n.kicks.length - 1]; if (!k || k.sent) n.kicks.push(k = { t: now, age: 0, dv: [0, 0, 0], dw: [0, 0, 0] }); for (let i = 0; i < 3; i++) { k.dv[i] += dv[i]; k.dw[i] += dw[i]; } }
export function unsent(c, now) { const n = c.net, k = n?.kicks?.[n.kicks.length - 1]; if (!k || k.sent || now - k.t < 35) return null; k.sent = true; k.t = now; return k; }
export function carry(c, dt) {
  const n = c.net, v = c.v; if (!n?.on) return; n.age += dt; if (n.kicks) for (const k of n.kicks) k.age += dt; ahead(n, v); if (n.age > .5) { const k = max(0, 1 - (n.age - .5) * 2); for (let i = 0; i < 3; i++) { v.v[i] *= k; v.w[i] *= k; } }
  const k = exp(-dt * 7); for (let i = 0; i < 3; i++) { n.e[i] *= k; v.p[i] += n.e[i]; } if (!n.q) n.q = [...n.t]; const s = n.q[0] * n.t[0] + n.q[1] * n.t[1] + n.q[2] * n.t[2] + n.q[3] * n.t[3] < 0 ? -1 : 1, g = 1 - exp(-dt * 16); let L = 0; for (let i = 0; i < 4; i++) { n.q[i] += (n.t[i] * s - n.q[i]) * g; L += n.q[i] ** 2; } L = 1 / sqrt(L); for (let i = 0; i < 4; i++) v.q[i] = n.q[i] *= L;
  v.basis(); const R = v.R, a = n.a; v.vf = -(v.v[0] * R[2] + v.v[1] * R[5] + v.v[2] * R[8]); v.vr = v.v[0] * R[0] + v.v[1] * R[3] + v.v[2] * R[6]; v.brk = a[18]; v.we = a[19]; v.eng.soot = clamp(a[20], 0, 1); for (const w of v.W) { if (w.front) w.steer = clamp(a[17], -.9, .9); w.w = v.vf / v.ty[w.i].Re; w.ang += w.w * dt; w.vs = clamp(a[21], 0, 40); }
}
