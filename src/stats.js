// Play counts, through Umami (umami.is): how many people play, from which country, for how long, and what they drive.
// No cookies, no names, no room codes. Nothing is loaded or sent until SITE.id is filled in, and then only on the public site.
export const SITE = { id: '9e8afda6-0e45-407e-8ae1-da9b11ed2646', host: 'chrisvaos.github.io', src: 'https://cloud.umami.is/script.js' };
const FIRST = 30, BEAT = 120; // seconds of driving before the first "still driving" signal, then between them
export function stats({ off, hostname = location.hostname, nav = navigator }) {
  let ready = null, wait = [], seen = false, held = 0, all = 0, sent = 0, now = null;
  const here = () => !!SITE.id && hostname === SITE.host, asked = nav.doNotTrack === '1' || nav.globalPrivacyControl === true, on = () => here() && !asked && !off();
  // the tracker itself: a small script from Umami, fetched after the game is up so that it never holds the game back
  const load = () => { if (ready !== null || !on()) return; ready = false; const s = document.createElement('script'); s.async = true; s.src = SITE.src; const d = { websiteId: SITE.id, domains: SITE.host, excludeHash: 'true', excludeSearch: 'true', doNotTrack: 'true' }; Object.assign(s.dataset, d); s.onload = () => { ready = true; for (const e of wait.splice(0)) send(...e); }; s.onerror = () => wait.length = 0; document.head.append(s); };
  const send = (name, data) => { if (!on()) return; if (!ready) { if (wait.length < 20) wait.push([name, data]); return; } try { Promise.resolve(window.umami?.track(name, data)).catch(() => { }); } catch { } };
  const min = t => Math.round(t / 6) / 10, beat = () => { if (all - sent < 1 || !now) return; sent = all; send('driving', { minutes: min(all), road: now.road, car: now.car }); };
  return {
    here, asked, on, load,
    ready(s) { if (seen) return; seen = true; send('menu', { seconds: Math.round(s) }); }, // the first loading screen is over
    tap() { send('tap'); }, // Start was pressed; a tap with no drive after it is someone who gave up waiting
    waited(s) { held = Math.round(s); },
    start(d) { now = d; send('drive', { ...d, wait: held }); held = 0; },
    tick(dt) { if (!now) return; const a = all; all += dt; if (a < FIRST ? all >= FIRST : all - sent >= BEAT) beat(); },
    finish(d) { if (now) send('finish', { ...d, road: now.road, car: now.car, mode: now.mode }); },
    leave() { if (all - sent > 10) beat(); } // closing or hiding the page: one last signal, so the time is close to exact
  };
}
