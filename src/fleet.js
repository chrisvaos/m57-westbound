// Fetches car models in the background, soonest needed first: the small versions of the cars in the next race, then their detailed ones, then small ones of everything else.
export function fleet({ light, full, state, width = () => 2, later = (f, s) => setTimeout(f, s * 1000) }) { // state(name): 0 nothing here, 1 small version, 2 detailed
  let first = [], rest = [], on = 0; const busy = new Set(), bad = new Map(), open = (n, k) => state(n) < k && !busy.has(n) && (bad.get(n + k) || 0) < 3;
  const next = () => { for (const [L, k] of [[first, 1], [first, 2], [rest, 1]]) { const n = L.find(n => open(n, k)); if (n) return [n, k]; if (k === 1 && L === first && L.some(n => busy.has(n) && !state(n))) return null; /* no big file goes out while a small one is still on its way */ } return null; };
  const pump = () => { for (let j; (j = next()) && on < width(j[1]);) { const [n, k] = j; on++; busy.add(n); (k === 1 ? light : full)([n]).then(() => true, () => false).then(ok => { on--; if (ok) { busy.delete(n); pump(); } else { bad.set(n + k, (bad.get(n + k) || 0) + 1); later(() => { busy.delete(n); pump(); }, 2); pump(); } }); } };
  return { want(a, b) { first = [...new Set(a)]; if (b) rest = [...new Set(b)]; bad.clear(); pump(); }, soon(n) { first = [...new Set([n, ...first])]; pump(); }, pump };
}
