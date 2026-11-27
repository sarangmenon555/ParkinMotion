const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const PAD = { l: 38, r: 8, t: 16, b: 8 };

function prep(c) {
  const r = c.getBoundingClientRect();
  const d = window.devicePixelRatio || 1;
  c.width = Math.max(1, Math.round(r.width * d));
  c.height = Math.max(1, Math.round(r.height * d));
  const g = c.getContext("2d");
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, r.width, r.height);
  g.font = "11px system-ui, sans-serif";
  return { g, w: r.width, h: r.height };
}

function axes(g, w, h, max, title, min = 0) {
  g.strokeStyle = css("--grid");
  g.fillStyle = css("--muted");
  g.lineWidth = 1;
  g.textAlign = "right";
  for (let i = 0; i <= 4; i++) {
    const y = PAD.t + (h - PAD.t - PAD.b) * i / 4;
    g.beginPath();
    g.moveTo(PAD.l, y);
    g.lineTo(w - PAD.r, y);
    g.stroke();
    g.fillText(String(Math.round(min + (max - min) * (1 - i / 4))), PAD.l - 4, y + 4);
  }
  g.textAlign = "left";
  g.fillText(title, PAD.l, 10);
}

const yOf = (v, h, max) => PAD.t + (h - PAD.t - PAD.b) * (1 - Math.min(v, max) / max);

export function drawScatter(c, pts, title) {
  const { g, w, h } = prep(c);
  const max = Math.max(200, ...pts.map(p => p.y)) * 1.1;
  axes(g, w, h, max, title);
  const n = Math.max(30, pts.length);
  pts.forEach((p, i) => {
    g.fillStyle = css(p.zone === "L" ? "--L" : "--R");
    g.beginPath();
    g.arc(PAD.l + (w - PAD.l - PAD.r) * (i + 0.5) / n, yOf(p.y, h, max), 3.5, 0, Math.PI * 2);
    g.fill();
  });
}

export function drawBars(c, vals, title) {
  const { g, w, h } = prep(c);
  const max = Math.max(1, ...vals.map(v => v || 0)) * 1.1;
  axes(g, w, h, max, title);
  const n = Math.max(30, vals.length);
  const bw = Math.max(2, (w - PAD.l - PAD.r) / n - 2);
  g.fillStyle = css("--accent");
  vals.forEach((v, i) => {
    if (v == null) return;
    const x = PAD.l + (w - PAD.l - PAD.r) * i / n;
    const y = yOf(v, h, max);
    g.fillRect(x, y, bw, h - PAD.b - y);
  });
}

export function drawLine(c, values, title, extra = {}) {
  const { g, w, h } = prep(c);
  const all = [...values, ...(extra.ewma || []), ...(extra.limit != null ? [extra.limit] : [])];
  const lo = all.length ? Math.max(0, Math.floor((Math.min(...all) - 8) / 10) * 10) : 0;
  axes(g, w, h, 100, title, lo);
  const y = v => PAD.t + (h - PAD.t - PAD.b) * (1 - (Math.min(100, Math.max(lo, v)) - lo) / (100 - lo));
  [60, 80].filter(v => v > lo).forEach(v => {
    g.setLineDash([4, 4]);
    g.strokeStyle = css("--muted");
    g.beginPath();
    g.moveTo(PAD.l, y(v));
    g.lineTo(w - PAD.r, y(v));
    g.stroke();
    g.setLineDash([]);
  });
  if (!values.length) return;
  const x = i => (values.length === 1 ? (PAD.l + w - PAD.r) / 2 : PAD.l + ((w - PAD.l - PAD.r) * i) / (values.length - 1));
  g.beginPath();
  g.moveTo(x(0), h - PAD.b);
  values.forEach((v, i) => g.lineTo(x(i), y(v)));
  g.lineTo(x(values.length - 1), h - PAD.b);
  g.closePath();
  g.globalAlpha = 0.13;
  g.fillStyle = css("--accent");
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = css("--accent");
  g.lineWidth = 2.5;
  g.lineJoin = "round";
  g.beginPath();
  values.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))));
  g.stroke();
  g.fillStyle = css("--accent");
  values.forEach((v, i) => {
    g.beginPath();
    g.arc(x(i), y(v), 3, 0, Math.PI * 2);
    g.fill();
  });
  if (extra.ewma && extra.ewma.length) {
    g.strokeStyle = css("--R");
    g.lineWidth = 2.5;
    g.beginPath();
    extra.ewma.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))));
    g.stroke();
  }
  if (extra.limit != null) {
    g.setLineDash([2, 3]);
    g.strokeStyle = css("--R");
    g.beginPath();
    g.moveTo(PAD.l, y(extra.limit));
    g.lineTo(w - PAD.r, y(extra.limit));
    g.stroke();
    g.setLineDash([]);
  }
}

export function drawRadar(c, axes) {
  const { g, w, h } = prep(c);
  const n = axes.length;
  const cx = w / 2;
  const cy = h / 2 + 4;
  const R = Math.min(w, h) / 2 - 46;
  const pt = (i, v) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const r = (R * Math.max(0, Math.min(100, v))) / 100;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  g.strokeStyle = css("--grid");
  g.fillStyle = css("--muted");
  g.lineWidth = 1;
  g.textAlign = "center";
  [25, 50, 75, 100].forEach(l => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const [x, y] = pt(i, l);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    g.stroke();
  });
  axes.forEach((a, i) => {
    const [x, y] = pt(i, 100);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(x, y);
    g.stroke();
    const [lx, ly] = pt(i, 108);
    const cs = Math.cos(-Math.PI / 2 + (2 * Math.PI * i) / n);
    g.textAlign = cs > 0.3 ? "left" : cs < -0.3 ? "right" : "center";
    g.fillText(a.label, lx + (cs > 0.3 ? 4 : cs < -0.3 ? -4 : 0), ly + 4);
  });
  if (axes.every(a => a.lo != null)) {
    g.beginPath();
    axes.forEach((a, i) => {
      const [x, y] = pt(i, a.hi);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
    axes.forEach((a, i) => {
      const [x, y] = pt(i, a.lo);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
    g.fillStyle = css("--grid");
    g.fill("evenodd");
  }
  const own = axes.map((a, i) => (a.value == null ? null : pt(i, a.value))).filter(Boolean);
  if (own.length < 2) return;
  g.beginPath();
  own.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (own.length > 2) g.closePath();
  g.strokeStyle = css("--accent");
  g.lineWidth = 2.5;
  g.stroke();
  if (own.length > 2) {
    g.globalAlpha = 0.18;
    g.fillStyle = css("--accent");
    g.fill();
    g.globalAlpha = 1;
  }
  g.fillStyle = css("--accent");
  own.forEach(([x, y]) => {
    g.beginPath();
    g.arc(x, y, 3.5, 0, Math.PI * 2);
    g.fill();
  });
}

function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function bar(g, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + rad);
  g.arcTo(x, y, x + rad, y, rad);
  g.arcTo(x + w, y, x + w, y + rad, rad);
  g.lineTo(x + w, y + h);
  g.closePath();
}

export function drawRibbon(c, taps, playMs) {
  const { g, w, h } = prep(c);
  if (!taps.length) return;
  const left = 10;
  const total = taps[taps.length - 1].t + 150;
  const maxD = Math.max(...taps.map(t => t.dwell), 120);
  const base = h - 10;
  taps.forEach(tp => {
    const x = left + ((w - left - 10) * tp.t) / total;
    const bh = (base - 14) * Math.min(1, tp.dwell / maxD) * 0.9;
    g.globalAlpha = playMs >= 0 && playMs >= tp.t && playMs < tp.t + 160 ? 1 : 0.6;
    g.fillStyle = css(tp.zone === "L" ? "--L" : "--R");
    bar(g, x, base - bh, 6, bh, 3);
    g.fill();
  });
  g.globalAlpha = 1;
  if (playMs >= 0) {
    const x = left + ((w - left - 10) * playMs) / total;
    g.strokeStyle = css("--text");
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x, 6);
    g.lineTo(x, base);
    g.stroke();
  }
}

export function drawSpectrum(c, freqs, power, lo = 4, hi = 6) {
  const { g, w, h } = prep(c);
  const max = Math.max(...power, 1e-12);
  const left = 10;
  const base = h - 22;
  const bw = (w - left - 10) / freqs.length;
  freqs.forEach((f, i) => {
    const bh = (base - 10) * (power[i] / max);
    g.globalAlpha = 0.85;
    g.fillStyle = css(f >= lo && f <= hi ? "--R" : "--accent");
    bar(g, left + i * bw + 1, base - bh, Math.max(2, bw - 2), bh, 3);
    g.fill();
  });
  g.globalAlpha = 1;
  g.fillStyle = css("--muted");
  g.textAlign = "center";
  [2, 4, 6, 8, 10, 12].forEach(f => {
    const i = freqs.findIndex(v => v >= f);
    g.fillText(`${f} Hz`, left + i * bw + bw / 2, h - 6);
  });
}

export function drawCalendar(c, rows) {
  const { g, w, h } = prep(c);
  const weeks = 12;
  const gap = 4;
  const cell = Math.max(8, Math.min((h - 8) / 7 - gap, (w - 8) / weeks - gap, 26));
  const byDay = new Map();
  rows.forEach(r => {
    const k = Math.floor(r.t / 86400000);
    byDay.set(k, [...(byDay.get(k) || []), r.mrss]);
  });
  const today = Math.floor(Date.now() / 86400000);
  const dow = new Date().getUTCDay();
  const x0 = (w - weeks * (cell + gap)) / 2;
  for (let col = 0; col < weeks; col++) {
    for (let row = 0; row < 7; row++) {
      const day = today - ((weeks - 1 - col) * 7 + (dow - row));
      if (day > today) continue;
      const v = byDay.get(day);
      let color = css("--grid");
      let alpha = 0.7;
      if (v) {
        const m = v.reduce((a, b) => a + b, 0) / v.length;
        if (m >= 80) {
          color = css("--ok");
          alpha = 0.4 + 0.6 * Math.min(1, (m - 80) / 20);
        } else if (m >= 60) {
          color = css("--mild");
          alpha = 0.8;
        } else {
          color = css("--watch");
          alpha = 0.85;
        }
      }
      g.globalAlpha = alpha;
      g.fillStyle = color;
      rrect(g, x0 + col * (cell + gap), 4 + row * (cell + gap), cell, cell, 5);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}
