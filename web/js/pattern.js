import { median, mad, PART_LABELS } from "./metrics.js";

function invert(m) {
  const n = m.length;
  const a = m.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-9) return null;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c];
    for (let j = 0; j < 2 * n; j++) a[c][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c];
      if (f) for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map(r => r.slice(n));
}

function erf(x) {
  const s = Math.sign(x);
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return s * y;
}

export function chiSf(x, k) {
  const t = (Math.cbrt(x / k) - (1 - 2 / (9 * k))) / Math.sqrt(2 / (9 * k));
  return 0.5 * (1 - erf(t / Math.SQRT2));
}

export function patternModel(s, prior, minBase = 12) {
  const rows = prior.filter(h => h.parts && !h.practice);
  if (!s.parts || rows.length < minBase) return null;
  const keys = Object.keys(s.parts).filter(k => s.parts[k] != null && rows.filter(h => h.parts[k] != null).length >= 0.7 * rows.length);
  if (keys.length < 3) return null;
  const col = k => rows.map(h => h.parts[k]).filter(v => v != null);
  const med = keys.map(k => median(col(k)));
  const sd = keys.map(k => Math.max(2, 1.4826 * mad(col(k))));
  const Z = rows.map(h => keys.map((k, i) => (h.parts[k] == null ? 0 : (h.parts[k] - med[i]) / sd[i])));
  const n = Z.length;
  const p = keys.length;
  const mu = keys.map((_, i) => Z.reduce((t, r) => t + r[i], 0) / n);
  const cov = keys.map((_, i) => keys.map((__, j) => Z.reduce((t, r) => t + (r[i] - mu[i]) * (r[j] - mu[j]), 0) / (n - 1)));
  const sh = cov.map((r, i) => r.map((v, j) => (i === j ? v + 0.05 : 0.7 * v)));
  const inv = invert(sh);
  if (!inv) return null;
  const d = keys.map((k, i) => (s.parts[k] - med[i]) / sd[i] - mu[i]);
  const w = inv.map(r => r.reduce((t, v, j) => t + v * d[j], 0));
  const d2 = d.reduce((t, v, i) => t + v * w[i], 0);
  const top = keys
    .map((k, i) => ({ key: k, label: PART_LABELS[k] || k, z: d[i], c: w[i] * d[i] }))
    .filter(x => x.z < -0.5 && x.c > 0)
    .sort((x, y) => y.c - x.c)
    .slice(0, 3);
  return { d2, p: chiSf(Math.max(d2, 0), p), k: p, n, top };
}

export function patternText(pm) {
  if (pm.p < 0.05) {
    const why = pm.top.length ? `, mostly ${pm.top.map(t => t.label).join(", ")}` : "";
    return `Pattern model, learned from your last ${pm.n} sessions: this session is unusual for you, with about a ${(pm.p * 100).toFixed(1)}% chance of looking this different under your usual pattern${why}. One unusual session is not a conclusion.`;
  }
  return `Pattern model, learned from your last ${pm.n} sessions: this session fits your usual pattern.`;
}
