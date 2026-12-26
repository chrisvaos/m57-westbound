// The check-control gong: one soft struck note, made here rather than sampled. A struck bar has a strong fundamental and a few upper partials that die away sooner.
export function gong(sr) {
  const n = Math.round(sr * 1.5), a = new Float32Array(n), P = [[1, 1, .42], [2, .34, .26], [3.01, .16, .13], [5.4, .05, .05]], f = 660; let pk = 0; // ratio, level, seconds to fall to 1/e
  for (let i = 0; i < n; i++) { const t = i / sr; let y = 0; for (const [r, l, d] of P) y += l * Math.sin(2 * Math.PI * f * r * t) * Math.exp(-t / d); a[i] = y * Math.min(1, t / .004) * Math.min(1, (n - 1 - i) / (sr * .05)); pk = Math.max(pk, Math.abs(a[i])); }
  for (let i = 0; i < n; i++) a[i] /= pk; return a;
}
