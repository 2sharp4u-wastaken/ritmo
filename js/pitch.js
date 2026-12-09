// Pitch detection for wind instruments: McLeod's normalised square difference (NSDF) on the microphone.
// A recorder gives an almost pure tone, so a clear peak in the NSDF means one note is sounding.
import { audio } from './audio.js';

export class PitchTracker {
  constructor(minHz = 380, maxHz = 2700) {
    const ctx = audio.ctx;
    this.an = ctx.createAnalyser(); this.an.fftSize = 2048;
    this.buf = new Float32Array(this.an.fftSize);
    this.sr = ctx.sampleRate;
    this.minTau = Math.floor(this.sr / maxHz); this.maxTau = Math.ceil(this.sr / minHz);
    this.nsdf = new Float32Array(this.maxTau + 2);
    this.src = null; this.test = null;
  }
  // Listens to the microphone (or, in tests, to a synthetic tone set with testTone()).
  async start() {
    const r = await audio.startMic();
    if (!r.ok) return r;
    if (!this.test) { this.src = audio.micSrc; this.src.connect(this.an); }
    return { ok: true };
  }
  stop() { try { if (this.src) this.src.disconnect(this.an); } catch (e) {} this.src = null; this.testTone(null); }
  testTone(freq) {
    if (this.test) { try { this.test.o.stop(); this.test.o.disconnect(); } catch (e) {} this.test = null; }
    if (freq == null) return;
    try { if (this.src) this.src.disconnect(this.an); } catch (e) {} this.src = null;
    const o = audio.ctx.createOscillator(), g = audio.ctx.createGain(); g.gain.value = 0.3;
    o.frequency.value = freq; o.connect(g).connect(this.an); o.start();
    this.test = { o, g };
  }
  // -> { f: Hz or 0, clarity 0..1, rms }
  read() {
    const x = this.buf; this.an.getFloatTimeDomainData(x);
    const W = 1024;
    let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i];
    const rms = Math.sqrt(e / x.length);
    if (rms < 0.004) return { f: 0, clarity: 0, rms };
    const n = this.nsdf;
    for (let tau = this.minTau; tau <= this.maxTau; tau++) {
      let acf = 0, m = 0;
      for (let i = 0; i < W; i++) { const a = x[i], b = x[i + tau]; acf += a * b; m += a * a + b * b; }
      n[tau] = m > 0 ? 2 * acf / m : 0;
    }
    // key maxima: highest point between successive positive-going zero crossings
    const peaks = []; let pos = false, best = -1;
    for (let tau = this.minTau + 1; tau < this.maxTau; tau++) {
      if (!pos && n[tau] > 0 && n[tau - 1] <= 0) { pos = true; best = tau; }
      else if (pos && n[tau] <= 0) { pos = false; peaks.push(best); best = -1; }
      if (pos && n[tau] > n[best]) best = tau;
    }
    if (pos && best > 0) peaks.push(best);
    if (!peaks.length) return { f: 0, clarity: 0, rms };
    const top = Math.max(...peaks.map(t => n[t]));
    const tau = peaks.find(t => n[t] >= 0.9 * top);
    const a = n[tau - 1], b = n[tau], c = n[tau + 1], d = a - 2 * b + c;
    const shift = d ? 0.5 * (a - c) / d : 0;
    return { f: this.sr / (tau + shift), clarity: b, rms };
  }
}

export const cents = (f, ref) => 1200 * Math.log2(f / ref);
