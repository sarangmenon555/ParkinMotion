import { LIMITS, REFERENCE, WEIGHTS } from "./config.js";

export const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;

export function median(a) {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function std(a) {
  if (a.length < 2) return NaN;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
}

export const cv = a => std(a) / mean(a);
export const mad = a => median(a.map(v => Math.abs(v - median(a))));

export function olsSlope(y) {
  const n = y.length;
  if (n < 3) return NaN;
  const mx = (n - 1) / 2;
  const my = mean(y);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - mx) * (y[i] - my);
    den += (i - mx) ** 2;
  }
  return num / den;
}

export function asymmetry(l, r) {
  if (l.length < LIMITS.minSide || r.length < LIMITS.minSide) return NaN;
  const a = median(l);
  const b = median(r);
  return Math.abs(a - b) / ((a + b) / 2) * 100;
}

const scoreOf = (value, { good, bad }) => {
  if (!Number.isFinite(value)) return null;
  const t = (value - good) / (bad - good);
  return 100 * (1 - Math.min(1, Math.max(0, t)));
};

export function signedAsym(l, r) {
  if (l.length < LIMITS.minSide || r.length < LIMITS.minSide) return NaN;
  const a = median(l);
  const b = median(r);
  return (a - b) / ((a + b) / 2) * 100;
}

export const METRIC_ROWS = [
  { key: "n", label: "Valid keystrokes", digits: 0, suffix: "" },
  { key: "dwellMedian", label: "Median dwell time", digits: 0, suffix: " ms" },
  { key: "flightMedian", label: "Median flight time", digits: 0, suffix: " ms" },
  { key: "cvDwell", label: "Dwell variability (CV)", digits: 2, suffix: "" },
  { key: "cvFlight", label: "Flight variability (CV)", digits: 2, suffix: "" },
  { key: "asymDwell", label: "Left-right dwell asymmetry", digits: 1, suffix: " %" },
  { key: "asymFlight", label: "Left-right flight asymmetry", digits: 1, suffix: " %" },
  { key: "recoil", label: "Tap-recoil change over session", digits: 2, suffix: "" },
  { key: "corrRate", label: "Rapid adjacent-key corrections", digits: 1, suffix: " per 100 keys" },
  { key: "tremor", label: "4-6 Hz band share", digits: 2, suffix: "" },
  { key: "tapCv", label: "Tapping variability (CV)", digits: 2, suffix: "" },
  { key: "tapSeq", label: "Tapping slowing over 10 s", digits: 2, suffix: "" },
  { key: "tapAsym", label: "Left-right tapping asymmetry", digits: 1, suffix: " %" },
  { key: "spiralErr", label: "Spiral tracing error", digits: 3, suffix: "" },
  { key: "spiralTremor", label: "Spiral 4-6 Hz band share", digits: 2, suffix: "" },
  { key: "spiralCv", label: "Spiral speed variability", digits: 2, suffix: "" },
  { key: "pauseRate", label: "Long pauses", digits: 2, suffix: "" },
  { key: "sampleRate", label: "Sensor sampling rate", digits: 0, suffix: " Hz" }
];

export function summarize(events, corrections, extra) {
  const keys = events.filter(e => e.zone && e.dwell >= LIMITS.dwellMin && e.dwell <= LIMITS.dwellMax);
  const dwL = keys.filter(e => e.zone === "L").map(e => e.dwell);
  const dwR = keys.filter(e => e.zone === "R").map(e => e.dwell);
  const flights = keys.filter(e => e.flight != null && e.flight >= 0 && e.flight <= LIMITS.flightMax);
  const flAll = flights.map(e => e.flight);
  const flL = flights.filter(e => e.trans === "LL").map(e => e.flight);
  const flR = flights.filter(e => e.trans === "RR").map(e => e.flight);
  const rc = keys.map(e => e.recoil).filter(v => v != null && Number.isFinite(v));
  const tap = extra.tap || {};
  const sp = extra.spiral || {};
  const withFlight = keys.filter(e => e.flight != null && e.flight >= 0);
  const pauseRate = withFlight.length ? withFlight.filter(e => e.flight > 1500).length / withFlight.length : NaN;
  const slope = olsSlope(rc);
  const recoil = rc.length >= 10 && mean(rc) > 0 ? slope * rc.length / mean(rc) : NaN;
  const letters = events.filter(e => e.zone).length;
  const corrRate = letters ? corrections.length / letters * 100 : NaN;

  const s = {
    t: Date.now(),
    day: new Date().toISOString().slice(0, 10),
    v: 2,
    pauseRate,
    valid: keys.length >= LIMITS.minKeys && !(pauseRate > LIMITS.maxPauseRate),
    n: keys.length,
    dwellMedian: median([...dwL, ...dwR]),
    flightMedian: median(flAll),
    cvDwell: cv([...dwL, ...dwR]),
    cvFlight: cv(flAll),
    asymDwell: asymmetry(dwL, dwR),
    asymFlight: asymmetry(flL, flR),
    recoil,
    recoilN: rc.length,
    corrRate,
    corrL: corrections.filter(c => c.zone === "L").length,
    corrR: corrections.filter(c => c.zone === "R").length,
    tremor: extra.tremor,
    sampleRate: extra.sampleRate,
    tapCv: tap.cv ?? NaN,
    tapSeq: tap.seq ?? NaN,
    tapAsym: tap.asym ?? NaN,
    spiralErr: sp.err ?? NaN,
    spiralTremor: sp.tremor ?? NaN,
    spiralCv: sp.cv ?? NaN,
    sAsymDwell: signedAsym(dwL, dwR),
    sAsymFlight: signedAsym(flL, flR),
    sAsymTap: tap.sasym ?? NaN
  };

  const parts = {
    cvDwell: scoreOf(s.cvDwell, REFERENCE.cvDwell),
    cvFlight: scoreOf(s.cvFlight, REFERENCE.cvFlight),
    asymDwell: scoreOf(s.asymDwell, REFERENCE.asymDwell),
    asymFlight: scoreOf(s.asymFlight, REFERENCE.asymFlight),
    recoil: scoreOf(s.recoil, REFERENCE.recoil),
    correction: scoreOf(s.corrRate, REFERENCE.correction),
    tremor: scoreOf(s.tremor, REFERENCE.tremor),
    tapCv: scoreOf(s.tapCv, REFERENCE.tapCv),
    tapSeq: scoreOf(s.tapSeq, REFERENCE.tapSeq),
    tapAsym: scoreOf(s.tapAsym, REFERENCE.tapAsym),
    spiralErr: scoreOf(s.spiralErr, REFERENCE.spiralErr),
    spiralTremor: scoreOf(s.spiralTremor, REFERENCE.spiralTremor),
    spiralCv: scoreOf(s.spiralCv, REFERENCE.spiralCv)
  };
  let sum = 0;
  let wsum = 0;
  for (const k of Object.keys(parts)) {
    if (parts[k] != null) {
      sum += WEIGHTS[k] * parts[k];
      wsum += WEIGHTS[k];
    }
  }
  s.mrss = wsum ? sum / wsum : NaN;
  s.parts = parts;
  s.ctx = extra.ctx || null;
  s.exp = extra.exp || null;
  if (!Number.isFinite(s.mrss)) s.valid = false;
  return s;
}

export const upgrade = s => ({ ...s, v: 2, ctx: s.ctx || null });

const ctxKey = c => (c ? `${c.state}|${c.grip}|${c.dev || ""}` : "");

export function controlSeries(values) {
  if (values.length < 3) return { ewma: [], limit: null };
  const base = values.slice(0, Math.min(5, values.length));
  const m = median(base);
  const sd = 1.4826 * mad(base) + 3;
  const l = LIMITS.ewmaLambda;
  let e = m;
  const ewma = values.map(v => (e = l * v + (1 - l) * e));
  return { ewma, limit: m - 2.5 * sd * Math.sqrt(l / (2 - l)) };
}

export function assess(s, history) {
  const quality = (prior, inputs) => {
    const score = inputs.length + (prior.length >= LIMITS.minBaseline ? 1 : 0) + (s.n >= 60 ? 1 : 0);
    return { level: score >= 5 ? "Good" : score >= 3 ? "Moderate" : "Limited", inputs };
  };
  if (!s.valid) {
    return { label: "Not enough data", text: s.pauseRate > LIMITS.maxPauseRate ? "Too many long pauses, so this session was not counted. Try again without interruptions." : `At least ${LIMITS.minKeys} clean keystrokes are needed. Try the session again.`, z: null, sustained: false, alert: false, baselineN: 0, contextual: false, prior: [], quality: { level: "Limited", inputs: [] } };
  }
  const valid = history.filter(h => h.valid && Number.isFinite(h.mrss) && !h.practice);
  const same = valid.filter(h => ctxKey(h.ctx) === ctxKey(s.ctx));
  const contextual = same.length >= LIMITS.minBaseline;
  const prior = (contextual ? same : valid).slice(-30);
  let z = null;
  let alert = false;
  if (prior.length >= LIMITS.minBaseline) {
    const m = prior.map(h => h.mrss);
    const med = median(m);
    const sd = 1.4826 * mad(m) + 3;
    z = (s.mrss - med) / sd;
    const l = LIMITS.ewmaLambda;
    let e = med;
    for (const v of [...m.slice(-6), s.mrss]) e = l * v + (1 - l) * e;
    alert = e < med - 2.5 * sd * Math.sqrt(l / (2 - l));
  }
  const lastThree = [...prior.slice(-2).map(h => h.mrss), s.mrss];
  const sustained = lastThree.length === 3 && lastThree.every(v => v < 60);
  let label;
  let text;
  if (alert) {
    label = "Drift from your own baseline";
    text = "Recent sessions trend below your usual range for this context. Repeat on other days, and consider sharing the exported summary with a clinician. This is not a diagnosis.";
  } else if (sustained) {
    label = "Persistent variance across sessions";
    text = "Consider sharing the exported summary with a clinician. This is not a diagnosis.";
  } else if (s.mrss >= 80) {
    label = "No drift detected in this session";
    text = "A single session cannot rule anything in or out.";
  } else if (s.mrss >= 60) {
    label = "Mild variance";
    text = "Repeat over 7 to 14 days. Tiredness, cold hands and stress also affect typing.";
  } else {
    label = "Variance noted in this session";
    text = "Repeat on other days before drawing any conclusion.";
  }
  const dev = s.ctx && s.ctx.dev;
  const deviceNote = Boolean(dev) && valid.length >= 3 && valid.some(h => h.ctx && h.ctx.dev && h.ctx.dev !== dev) && valid.filter(h => h.ctx && h.ctx.dev === dev).length < LIMITS.minBaseline;
  const inputs = ["typing"];
  if (Number.isFinite(s.recoil)) inputs.push("tap-recoil");
  if (Number.isFinite(s.tapCv)) inputs.push("tapping task");
  if (Number.isFinite(s.spiralErr)) inputs.push("spiral");
  if (Number.isFinite(s.tremor)) inputs.push("tremor check");
  return { label, text, z, sustained, alert, baselineN: prior.length, contextual, prior, deviceNote, quality: quality(prior, inputs) };
}

export const AXES = [
  { label: "Timing", parts: ["cvDwell", "cvFlight"] },
  { label: "Symmetry", parts: ["asymDwell", "asymFlight", "tapAsym"] },
  { label: "Tapping", parts: ["tapCv", "tapSeq"] },
  { label: "Tracing", parts: ["spiralErr", "spiralCv", "spiralTremor"] },
  { label: "Stillness", parts: ["tremor"] },
  { label: "Control", parts: ["correction", "recoil"] }
];

export const axisValue = (parts, a) => {
  const v = a.parts.map(k => parts && parts[k]).filter(x => x != null && Number.isFinite(x));
  return v.length ? mean(v) : null;
};

export function fingerprint(s, prior) {
  return AXES.map(a => {
    const hist = prior.map(h => axisValue(h.parts, a)).filter(x => x != null);
    let lo = null;
    let hi = null;
    if (hist.length >= LIMITS.minBaseline) {
      const m = median(hist);
      const d = 1.4826 * mad(hist) + 3;
      lo = Math.max(0, m - d);
      hi = Math.min(100, m + d);
    }
    return { label: a.label, value: axisValue(s.parts, a), lo, hi };
  });
}

export const PART_LABELS = {
  cvDwell: "key-hold variability", cvFlight: "typing-rhythm variability", asymDwell: "left-right hold-time asymmetry",
  asymFlight: "left-right rhythm asymmetry", recoil: "tap-recoil fading", correction: "rapid corrections", tremor: "hold-still tremor band",
  tapCv: "tapping variability", tapSeq: "slowing while tapping", tapAsym: "left-right tapping asymmetry",
  spiralErr: "spiral tracing accuracy", spiralTremor: "spiral tremor band", spiralCv: "spiral speed variability"
};

export function explain(s, prior) {
  if (!s.parts || prior.length < LIMITS.minBaseline) return [];
  const keys = Object.keys(s.parts).filter(k => s.parts[k] != null);
  const wsum = keys.reduce((t, k) => t + (WEIGHTS[k] || 0), 0);
  if (!wsum) return [];
  return keys.map(k => {
    const h = prior.map(p => p.parts && p.parts[k]).filter(x => x != null);
    if (h.length < 3) return null;
    return { key: k, label: PART_LABELS[k] || k, delta: (WEIGHTS[k] || 0) * (s.parts[k] - median(h)) / wsum };
  }).filter(Boolean).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3);
}

const SIDES = [
  { key: "sAsymDwell", label: "Typing hold" },
  { key: "sAsymFlight", label: "Typing rhythm" },
  { key: "sAsymTap", label: "Tapping" }
];

export function concordance(history) {
  const rows = history.filter(h => h.valid && !h.practice);
  if (rows.length < LIMITS.minConcordance) return { ready: false, need: LIMITS.minConcordance - rows.length, table: [], labels: SIDES.map(m => m.label) };
  const ref = {};
  SIDES.forEach(m => {
    const v = rows.map(h => h[m.key]).filter(Number.isFinite);
    ref[m.key] = v.length >= 5 ? median(v) : null;
  });
  const table = rows.filter(h => !(h.ctx && h.ctx.state === "tired")).slice(-5).map(h => {
    const votes = SIDES.map(m => {
      const v = h[m.key];
      if (ref[m.key] == null || !Number.isFinite(v)) return null;
      const d = v - ref[m.key];
      return d > LIMITS.sideThreshold ? "left" : d < -LIMITS.sideThreshold ? "right" : null;
    });
    const l = votes.filter(x => x === "left").length;
    const r = votes.filter(x => x === "right").length;
    return { t: h.t, votes, side: l >= 2 && r === 0 ? "left" : r >= 2 && l === 0 ? "right" : null };
  });
  const left = table.filter(r => r.side === "left").length;
  const right = table.filter(r => r.side === "right").length;
  const side = left >= 3 ? "left" : right >= 3 ? "right" : null;
  return { ready: true, table, side, count: side === "left" ? left : right, of: table.length, labels: SIDES.map(m => m.label) };
}

const T975 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];

export function compareArms(a, b) {
  if (a.length < 4 || b.length < 4) return null;
  const va = std(a) ** 2;
  const vb = std(b) ** 2;
  const se = Math.sqrt(va / a.length + vb / b.length);
  const diff = mean(b) - mean(a);
  const df = se > 0 ? (va / a.length + vb / b.length) ** 2 / ((va / a.length) ** 2 / (a.length - 1) + (vb / b.length) ** 2 / (b.length - 1)) : a.length + b.length - 2;
  const tc = df >= 30 ? 1.96 : T975[Math.max(0, Math.floor(df) - 1)];
  const sp = Math.sqrt(((a.length - 1) * va + (b.length - 1) * vb) / (a.length + b.length - 2));
  return { nA: a.length, nB: b.length, diff, lo: diff - tc * se, hi: diff + tc * se, d: sp > 0 ? diff / sp : NaN };
}

export function noiseFloor(values) {
  if (values.length < LIMITS.minBaseline) return null;
  const sd = 1.4826 * mad(values);
  return { sd, mdc: 1.96 * Math.SQRT2 * sd };
}

export function scoreRange(events, corrections, extra, boots = 100) {
  const n = events.length;
  if (n < LIMITS.minKeys) return null;
  let state = 12345;
  const rnd = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const vals = [];
  for (let b = 0; b < boots; b++) {
    const ev = [];
    for (let i = 0; i < n; i++) ev.push(events[Math.floor(rnd() * n)]);
    const r = summarize(ev, corrections, extra);
    if (Number.isFinite(r.mrss)) vals.push(r.mrss);
  }
  if (vals.length < boots / 2) return null;
  vals.sort((x, y) => x - y);
  return [vals[Math.floor(0.05 * vals.length)], vals[Math.min(vals.length - 1, Math.floor(0.95 * vals.length))]];
}

export function plainSummary(s, conc) {
  const out = [];
  const v = name => {
    const ax = AXES.find(x => x.label === name);
    return ax ? axisValue(s.parts, ax) : null;
  };
  const timing = v("Timing");
  const sym = v("Symmetry");
  const tap = v("Tapping");
  const tr = v("Tracing");
  const still = v("Stillness");
  if (timing != null) out.push(timing >= 75 ? "Your typing rhythm was steady." : "Your typing rhythm was less even than usual.");
  if (conc && conc.ready && conc.side) out.push(`Across recent sessions your ${conc.side} side has been slower than your own usual.`);
  else if (sym != null) out.push(sym >= 75 ? "Your left and right sides looked balanced." : "Your two sides differed a little in this session.");
  if (tap != null) out.push(tap >= 75 ? "Tapping was even." : "Tapping was a little uneven.");
  if (tr != null) out.push(tr >= 75 ? "Spiral tracing was smooth." : "Spiral tracing was a little wobbly.");
  if (still != null) out.push(still >= 75 ? "Your hand was steady at rest." : "There was more small movement at rest than usual.");
  if (!out.length) out.push("Not enough data was collected to describe this session.");
  return out;
}

export function nextStep(s, a) {
  if (!s.valid) return "Next step: try the typing task again without pauses.";
  if (a.alert || a.sustained) return "Next step: repeat on two or three other days. If the pattern stays, show the clinician summary to a doctor.";
  if (s.mrss < 80) return "Next step: check in again in a few days, rested and with warm hands.";
  return "Next step: nothing needed. Keep checking in now and then.";
}
