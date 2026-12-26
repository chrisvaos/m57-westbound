// ISA troposphere with a temperature offset. h in metres, T sea-level in C.
export function atmosphere(h, T0 = 15) {
  const lapse = 0.0065, p = 101325 * Math.pow(1 - 2.25577e-5 * h, 5.25588), T = T0 + 273.15 - lapse * h;
  return { p, T, rho: p / (287.05 * T) };
}
