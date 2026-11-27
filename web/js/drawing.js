import { mean, std } from "./metrics.js";
import { bandShare } from "./sensors.js";

const TURNS = 3;
let ctl = null;

export function spiralGuide(size) {
  const c = size / 2;
  const rmax = size * 0.46;
  const pts = [];
  for (let i = 0; i <= 360; i++) {
    const r = rmax * (i / 360);
    const th = (i / 360) * TURNS * 2 * Math.PI;
    pts.push({ x: c + r * Math.cos(th), y: c + r * Math.sin(th), r });
  }
  return { c, rmax, pts };
}

function resample(ts, ys, fs) {
  const t0 = ts[0];
  const n = Math.floor(((ts[ts.length - 1] - t0) * fs) / 1000);
  const out = new Float64Array(Math.max(0, n));
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i * 1000) / fs;
    while (j < ts.length - 2 && ts[j + 1] < t) j++;
    const dt = ts[j + 1] - ts[j];
    const f = dt > 0 ? Math.min(1, Math.max(0, (t - ts[j]) / dt)) : 0;
    out[i] = ys[j] + (ys[j + 1] - ys[j]) * f;
  }
  return out;
}

export function analyseSpiral(pts, gd) {
  if (pts.length < 60) return null;
  const err = [];
  const resid = [];
  const ts = [];
  for (const p of pts) {
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i < gd.pts.length; i++) {
      const dx = p.x - gd.pts[i].x;
      const dy = p.y - gd.pts[i].y;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    err.push(Math.sqrt(best) / gd.rmax);
    resid.push(Math.hypot(p.x - gd.c, p.y - gd.c) - gd.pts[bi].r);
    ts.push(p.t);
  }
  const dur = (ts[ts.length - 1] - ts[0]) / 1000;
  if (dur < 3) return null;
  const sp = [];
  for (let i = 1; i < pts.length; i++) {
    const dt = ts[i] - ts[i - 1];
    if (dt > 0) sp.push(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) / dt);
  }
  return { err: mean(err), tremor: bandShare(resample(ts, resid, 50), 50), cv: std(sp) / mean(sp), n: pts.length, dur };
}

export function startSpiral(canvas, done) {
  if (ctl) ctl.abort();
  ctl = new AbortController();
  const opt = { signal: ctl.signal };
  const size = canvas.getBoundingClientRect().width;
  const d = window.devicePixelRatio || 1;
  canvas.width = canvas.height = Math.round(size * d);
  const g = canvas.getContext("2d");
  g.setTransform(d, 0, 0, d, 0, 0);
  const gd = spiralGuide(size);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  g.clearRect(0, 0, size, size);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = css("--grid");
  g.lineWidth = 14;
  g.beginPath();
  gd.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.stroke();
  g.fillStyle = css("--accent");
  g.beginPath();
  g.arc(gd.c, gd.c, 7, 0, 2 * Math.PI);
  g.fill();

  let pts = [];
  let active = false;
  const at = ev => {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top, t: ev.timeStamp };
  };
  canvas.addEventListener("pointerdown", e => {
    const p = at(e);
    if (Math.hypot(p.x - gd.c, p.y - gd.c) > 40) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    active = true;
    pts = [p];
  }, opt);
  canvas.addEventListener("pointermove", e => {
    if (!active) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (list.length ? list : [e]).forEach(ev => {
      const p = at(ev);
      const q = pts[pts.length - 1];
      g.strokeStyle = css("--accent");
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(q.x, q.y);
      g.lineTo(p.x, p.y);
      g.stroke();
      pts.push(p);
    });
  }, opt);
  const end = () => {
    if (!active) return;
    active = false;
    done(analyseSpiral(pts, gd));
  };
  canvas.addEventListener("pointerup", end, opt);
  canvas.addEventListener("pointercancel", end, opt);
}
