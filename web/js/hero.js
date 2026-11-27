export function startHero(canvas) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const waves = [{ c: "--L", p: 0 }, { c: "--accent", p: 1.4 }, { c: "--R", p: 2.8 }];
  const draw = time => {
    const r = canvas.getBoundingClientRect();
    if (r.width > 0) {
      const d = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(r.width * d)) {
        canvas.width = Math.round(r.width * d);
        canvas.height = Math.round(r.height * d);
      }
      const g = canvas.getContext("2d");
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, r.width, r.height);
      const t = reduce ? 0 : time / 1000;
      g.lineWidth = 2.5;
      g.lineCap = "round";
      waves.forEach((w, i) => {
        g.beginPath();
        g.globalAlpha = 0.85 - i * 0.2;
        g.strokeStyle = css(w.c);
        for (let x = 0; x <= r.width; x += 3) {
          const u = x / r.width;
          const amp = (14 + 10 * Math.sin(t * 0.8 + i)) * Math.sin(Math.PI * u);
          const y = r.height / 2 + (i - 1) * 6 + amp * Math.sin(u * 10 + t * (1.4 + i * 0.35) + w.p);
          if (x) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      });
      g.globalAlpha = 1;
    }
    if (!reduce || r.width === 0) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
