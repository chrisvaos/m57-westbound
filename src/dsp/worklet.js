import { M57 } from './m57.js';
registerProcessor('m57', class extends AudioWorkletProcessor { constructor() { super(); this.m = new M57(sampleRate); this.port.onmessage = e => this.m.set(e.data); } process(i, o) { this.m.run(o[0][0], o[0][1], o[0][0].length); return true; } });
