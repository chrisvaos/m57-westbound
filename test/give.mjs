import { giveDue as g } from '../src/give.js'; let bad = 0; const ok = (a, b, m) => { if (a !== b) bad++; console.log(a === b ? 'ok  ' : 'BAD ', m); };
ok(g(1199, 1199, null, 'd1'), false, 'not before twenty minutes'); ok(g(1200, 1200, null, 'd1'), true, 'asks at twenty minutes'); ok(g(1200, 5, null, 'd2'), true, 'twenty minutes may add up over visits');
ok(g(5000, 4000, 'd1', 'd1'), false, 'never twice on one day'); ok(g(5000, 30, 'd1', 'd2'), false, 'next day, not straight away'); ok(g(5000, 121, 'd1', 'd2'), true, 'next day, once driving'); process.exit(bad ? 1 : 0);
