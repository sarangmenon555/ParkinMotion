import { WEIGHTS } from "./config.js";

export function demoSessions(opts = {}) {
  const { left = 1, noise = 30, tremor = 0, weeks = 8, seed = 7 } = opts;
  const days = weeks * 7;
  const day = 86400000;
  const start = Date.now() - days * day;
  let state = Math.max(1, Math.floor(seed)) % 2147483647 || 7;
  const rnd = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const clamp = v => Math.min(100, Math.max(5, v));
  const amp = 4 + noise * 0.24;
  const out = [];
  for (let d = 0; d < days; d++) {
    if (rnd() < 0.25) continue;
    const late = d > days - 14 ? (d - (days - 14)) / 14 : 0;
    const tired = rnd() < 0.15 + noise * 0.002;
    const pen = tired ? 8 : 0;
    const j = () => (rnd() - 0.5) * amp;
    const sj = () => (rnd() - 0.5) * (3 + noise * 0.12);
    const parts = {
      cvDwell: clamp(86 - pen + j()),
      cvFlight: clamp(84 - pen + j()),
      asymDwell: clamp(88 - late * 30 * left - pen * 0.5 + j()),
      asymFlight: clamp(86 - late * 22 * left - pen * 0.5 + j()),
      tapCv: clamp(85 - late * 14 * left - pen + j()),
      tapAsym: clamp(87 - late * 28 * left + j()),
      spiralErr: clamp(84 - late * 8 * left - late * 20 * tremor + j()),
      tremor: clamp(88 - late * 45 * tremor + j()),
      correction: clamp(85 - pen + j())
    };
    let sum = 0;
    let w = 0;
    Object.keys(parts).forEach(k => {
      sum += WEIGHTS[k] * parts[k];
      w += WEIGHTS[k];
    });
    const t = start + d * day + Math.floor(rnd() * 3600000);
    out.push({
      t,
      day: new Date(t).toISOString().slice(0, 10),
      valid: true,
      n: 60,
      v: 2,
      mrss: sum / w,
      parts,
      sAsymDwell: 2 + sj() + late * 12 * left,
      sAsymFlight: 1 + sj() + late * 10 * left,
      sAsymTap: sj() + late * 13 * left,
      ctx: { state: tired ? "tired" : "rested", grip: "thumb" },
      demo: true
    });
  }
  return out;
}
