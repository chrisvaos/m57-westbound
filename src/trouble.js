// What the car would warn its driver about, worst first. The dashboard shows the first line; the gong sounds once for each new one.
const { max } = Math;
export const troubles = v => { const L = []; if (v.damage > .15) L.push(['engine', 'Engine damage: ease off the torque']); if (v.slipping) L.push(['clutch', 'Gearbox clutches slipping']); if (max(v.W[0].Tdisc, v.W[1].Tdisc) > v.s.brake.fade + 60) L.push(['brakes', 'Brakes fading: use engine braking']); if (v.eng.Tcool > 390) L.push(['coolant', 'Coolant hot: power reduced']); if (v.eng.egtProt < .93) L.push(['exhaust', 'Exhaust too hot: power reduced']); if (v.gbHeat > 145) L.push(['gearbox', 'Gearbox too hot: ease off']); return L; };
// Limits come and go as the car nurses itself, so a warning must last a moment before the gong sounds, and stay away a while before it may sound for the same thing again.
export class Watch {
  constructor() { this.on = {}; this.gap = 0; }
  step(L, dt) {
    this.gap -= dt; const now = new Set(L.map(x => x[0]));
    for (const k in this.on) if (!now.has(k)) { const o = this.on[k]; if (!o.rung) delete this.on[k]; else if ((o.off += dt) > 20) delete this.on[k]; }
    let ring = ''; for (const k of now) { const o = this.on[k] ||= { t: 0, off: 0, rung: false }; o.t += dt; o.off = 0; if (!o.rung && o.t > .35 && this.gap <= 0) { o.rung = true; ring = k; this.gap = 1.6; } } return ring;
  }
}
