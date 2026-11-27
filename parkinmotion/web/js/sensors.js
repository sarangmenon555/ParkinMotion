import { LIMITS } from "./config.js";
import { mean, median } from "./metrics.js";

export class Motion {
  constructor() {
    this.disabled = false;
    this.buf = [];
    this.active = false;
    this.handler = e => this.push(e);
  }

  async enable() {
    if (typeof DeviceMotionEvent === "undefined") return "unsupported";
    if (typeof DeviceMotionEvent.requestPermission === "function") {
      try {
        const r = await DeviceMotionEvent.requestPermission();
        if (r !== "granted") return "denied";
      } catch {
        return "denied";
      }
    }
    if (!this.active) window.addEventListener("devicemotion", this.handler);
    this.active = true;
    return "granted";
  }

  push(e) {
    const a = e.acceleration && e.acceleration.z != null ? e.acceleration : e.accelerationIncludingGravity;
    if (!a || a.z == null) return;
    const now = performance.now();
    const t = Math.abs(now - e.timeStamp) < 5000 ? e.timeStamp : now;
    this.buf.push({ t, x: a.x || 0, y: a.y || 0, z: a.z });
    if (this.buf.length > 6000) this.buf.splice(0, 1000);
  }

  clear() {
    this.buf.length = 0;
  }

  rate() {
    const s = this.buf.slice(-200);
    if (s.length < 20) return NaN;
    const d = [];
    for (let i = 1; i < s.length; i++) {
      const dt = s[i].t - s[i - 1].t;
      if (dt > 0) d.push(dt);
    }
    return d.length ? 1000 / median(d) : NaN;
  }

  recoilAt(td) {
    if (this.disabled) return null;
    const win = [];
    const base = [];
    for (let i = this.buf.length - 1; i >= 0; i--) {
      const s = this.buf[i];
      if (s.t < td - 250) break;
      if (s.t >= td - LIMITS.recoilPre && s.t <= td + LIMITS.recoilPost) win.push(s.z);
      else if (s.t < td - 50) base.push(s.z);
    }
    if (win.length < 2 || base.length < 2) return null;
    const m = mean(base);
    return Math.max(...win.map(v => Math.abs(v - m)));
  }
}

export function tremorRatio(samples) {
  if (samples.length < 100) return null;
  const t0 = samples[0].t;
  const dur = (samples[samples.length - 1].t - t0) / 1000;
  if (dur < 5) return null;
  const fs = 50;
  const n = Math.floor(dur * fs);
  const mag = samples.map(s => Math.hypot(s.x, s.y, s.z));
  const y = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * 1000 / fs;
    while (j < samples.length - 2 && samples[j + 1].t < t) j++;
    const a = samples[j];
    const b = samples[j + 1];
    const f = b.t === a.t ? 0 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    y[i] = mag[j] + (mag[j + 1] - mag[j]) * f;
  }
  let m = 0;
  for (let i = 0; i < n; i++) m += y[i];
  m /= n;
  for (let i = 0; i < n; i++) y[i] = (y[i] - m) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  let band = 0;
  let total = 0;
  for (let f = 1; f <= 12; f += 0.25) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const ph = 2 * Math.PI * f * i / fs;
      re += y[i] * Math.cos(ph);
      im -= y[i] * Math.sin(ph);
    }
    const p = re * re + im * im;
    total += p;
    if (f >= 4 && f <= 6) band += p;
  }
  return total > 0 ? band / total : null;
}

export function timerResolution() {
  let min = Infinity;
  let last = performance.now();
  for (let i = 0; i < 300000; i++) {
    const n = performance.now();
    if (n > last) {
      min = Math.min(min, n - last);
      last = n;
    }
  }
  return min;
}

export function bandShare(y, fs, lo = 4, hi = 6) {
  const n = y.length;
  if (n < 50) return null;
  let m = 0;
  for (let i = 0; i < n; i++) m += y[i];
  m /= n;
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = (y[i] - m) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  let band = 0;
  let total = 0;
  for (let f = 1; f <= 12; f += 0.25) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const ph = (2 * Math.PI * f * i) / fs;
      re += w[i] * Math.cos(ph);
      im -= w[i] * Math.sin(ph);
    }
    const p = re * re + im * im;
    total += p;
    if (f >= lo && f <= hi) band += p;
  }
  return total > 0 ? band / total : null;
}

export function tremorSpectrum(samples) {
  if (samples.length < 100) return null;
  const t0 = samples[0].t;
  const dur = (samples[samples.length - 1].t - t0) / 1000;
  if (dur < 5) return null;
  const fs = 50;
  const n = Math.floor(dur * fs);
  const mag = samples.map(s => Math.hypot(s.x, s.y, s.z));
  const y = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i * 1000) / fs;
    while (j < samples.length - 2 && samples[j + 1].t < t) j++;
    const a = samples[j];
    const b = samples[j + 1];
    const f = b.t === a.t ? 0 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
    y[i] = mag[j] + (mag[j + 1] - mag[j]) * f;
  }
  let m = 0;
  for (let i = 0; i < n; i++) m += y[i];
  m /= n;
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = (y[i] - m) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  const freqs = [];
  const power = [];
  for (let f = 1; f <= 12; f += 0.25) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const ph = (2 * Math.PI * f * i) / fs;
      re += w[i] * Math.cos(ph);
      im -= w[i] * Math.sin(ph);
    }
    freqs.push(f);
    power.push(re * re + im * im);
  }
  return { freqs, power };
}
