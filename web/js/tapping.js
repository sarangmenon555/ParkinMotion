import { LIMITS } from "./config.js";
import { mean, olsSlope, cv } from "./metrics.js";

export function analyseTaps(taps, hand) {
  const iv = [];
  let errors = 0;
  for (let k = 1; k < taps.length; k++) {
    if (taps[k].i === taps[k - 1].i) {
      errors++;
      continue;
    }
    const d = taps[k].t - taps[k - 1].t;
    if (d >= 80 && d <= 1500) iv.push(d);
  }
  const ok = iv.length >= 10;
  const m = mean(iv);
  return {
    hand,
    n: taps.length,
    errors,
    rate: ok ? 1000 / m : NaN,
    cv: ok ? cv(iv) : NaN,
    seq: ok ? olsSlope(iv) * iv.length / m : NaN,
    offset: mean(taps.map(x => x.off))
  };
}

export function combineTaps(results) {
  const ok = results.filter(r => Number.isFinite(r.cv));
  if (!ok.length) return null;
  const L = results.find(r => r.hand === "left");
  const R = results.find(r => r.hand === "right");
  const both = L && R && Number.isFinite(L.rate) && Number.isFinite(R.rate);
  return {
    cv: mean(ok.map(r => r.cv)),
    seq: mean(ok.map(r => r.seq)),
    asym: both ? Math.abs(L.rate - R.rate) / ((L.rate + R.rate) / 2) * 100 : NaN,
    sasym: both ? (R.rate - L.rate) / ((L.rate + R.rate) / 2) * 100 : NaN
  };
}

export function startTap(root, hand, done, onTick) {
  root.textContent = "";
  const taps = [];
  let t0 = null;
  let timer = null;
  const limit = LIMITS.tapSeconds * 1000;
  [0, 1].forEach(i => {
    const b = document.createElement("div");
    b.className = "tap-target";
    b.dataset.i = String(i);
    root.appendChild(b);
  });
  const finish = () => {
    clearInterval(timer);
    root.removeEventListener("pointerdown", handler);
    done(analyseTaps(taps, hand));
  };
  const handler = e => {
    const el = e.target.closest(".tap-target");
    if (!el) return;
    e.preventDefault();
    const t = e.timeStamp;
    if (t0 == null) {
      t0 = t;
      const began = performance.now();
      timer = setInterval(() => onTick && onTick(taps.length, Math.max(0, limit - (performance.now() - began))), 200);
      setTimeout(finish, limit);
    }
    if (t - t0 > limit) return;
    const r = el.getBoundingClientRect();
    const off = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) / (r.width / 2);
    taps.push({ t, i: Number(el.dataset.i), off });
    el.classList.add("hit");
    setTimeout(() => el.classList.remove("hit"), 80);
  };
  root.addEventListener("pointerdown", handler);
}
