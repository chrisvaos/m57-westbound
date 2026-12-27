// What a phone needs around the game: the whole screen held sideways, a Back button that pauses, a screen that stays awake, vibration, and a pinch zoom that is undone before a drive.
// Full screen, Back and vibration are for Android. On an iPhone the browser allows none of the three.
import { where } from './tips.js';
export const droid = (ua = navigator.userAgent, touch = navigator.maxTouchPoints) => where(ua, touch).droid && touch > 0;
// What the Back button does. over: a card is open. net: a drive with others, which nobody can pause.
export const backTo = ({ state, over, net }) => state === 'menu' || state === 'load' ? '' : over ? net && state !== 'done' ? 'close' : 'leave' : state === 'done' ? '' : 'pause';
// Closing the page's own history entry, or a close watcher where the browser has one. Apps with a built-in browser only know the history.
export function backKey(act, { win = window, app = '' } = {}) {
  let on = false, skip = 0, cw = null; const watch = win.CloseWatcher && !app, arm = () => { if (watch) { cw = new win.CloseWatcher(); cw.onclose = hit; } else win.history.pushState({ drive: 1 }, ''); };
  const hit = () => { if (!on) return; cw = null; act(); if (on) arm(); }; if (!watch) { try { win.history.scrollRestoration = 'manual'; } catch { } /* or going back brings an old pinch zoom with it */ win.addEventListener('popstate', () => { if (skip) { skip--; return; } hit(); }); }
  return { on() { if (on) return; on = true; arm(); }, off() { if (!on) return; on = false; if (watch) { cw?.destroy(); cw = null; } else if (win.history.state?.drive) { skip++; win.history.back(); } } };
}
export function phone({ S, G, q, pause, ua = navigator.userAgent, touch = navigator.maxTouchPoints }) {
  const A = droid(ua, touch), D = document, root = D.documentElement, vp = q('meta[name=viewport]'), plain = vp.content, can = A && !!root.requestFullscreen, buzzes = A && !!navigator.vibrate; let last = 0, mine = false, due = false, going = false, refused = false, awake = null, asking = false, wait = 0, bt = 0;
  const racing = () => G.state === 'race' || G.state === 'count', side = () => S.screen === 'side' && screen.orientation?.lock?.('landscape').catch(() => { }); // tablets and some browsers refuse: then it stays as held
  const full = () => { due = false; if (!can || going || S.screen === 'off') return; if (D.fullscreenElement) { side(); return; } going = true; root.requestFullscreen({ navigationUI: 'hide' }).then(() => { refused = false; side(); }, () => { refused = true; }).finally(() => going = false); };
  const act = () => { const t = performance.now(); if (t - last < 700) return; last = t; const o = q('#over'), k = backTo({ state: G.state, over: !o.hidden, net: !!G.net }); if (k === 'pause') pause(); else if (k === 'close') o.hidden = true; else if (k === 'leave') (o.querySelector('.acts .ghost') || [...o.querySelectorAll('.acts button')].pop())?.click(); };
  const back = A ? backKey(act, { app: where(ua, touch).app }) : null;
  if (can) { D.addEventListener('fullscreenchange', () => { if (D.fullscreenElement || mine) { mine = false; return; } last = performance.now(); if (racing() && !G.paused && q('#over').hidden) pause(); }); addEventListener('pointerup', () => { if (due) full(); }, true); }
  const P = {
    A, can, buzzes, full,
    drive() { if (A || (visualViewport?.scale || 1) > 1.01) vp.content = plain + ', maximum-scale=1'; if (can && !D.fullscreenElement && !refused && S.screen !== 'off') due = !navigator.userActivation?.isActive; back?.on(); }, // a drive that began without a touch (a friend started it) fills the screen at the next one
    menu() { vp.content = plain; due = false; back?.off(); },
    set(v) { S.screen = v; if (v === 'off') { screen.orientation?.unlock?.(); if (D.fullscreenElement) { mine = true; D.exitFullscreen().catch(() => { }); } } else { if (v === 'full') screen.orientation?.unlock?.(); full(); } },
    buzz(ms) { if (buzzes && S.buzz !== false) navigator.vibrate(ms); },
    bang(c) { P.buzz(Math.round(Math.min(140, 18 + c * 9))); },
    tick(dt) { // once a frame: hold the screen on while driving, and shake along with the rumble strip
      const on = racing() && !G.paused && !D.hidden; wait -= dt; if (on && !awake && !asking && wait <= 0 && navigator.wakeLock && touch > 0) { asking = true; navigator.wakeLock.request('screen').then(l => { awake = l; l.onrelease = () => { if (awake === l) awake = null; }; }, () => { wait = 30; }).finally(() => asking = false); } else if (!on && awake) { awake.release().catch(() => { }); awake = null; }
      bt -= dt; if (on && buzzes && bt <= 0 && S.buzz !== false) { const v = G.me.v; if (Math.abs(v.vf) > 4 && v.W.some(w => w.road.rough > .006 && !w.road.loose && w.road.kind !== 1 && w.Fz > 100)) { bt = .12; navigator.vibrate([22, 18, 22, 18, 22]); } } }
  };
  return P;
}
