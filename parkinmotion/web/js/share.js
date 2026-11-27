function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function wrap(g, text, x, y, maxW, lh) {
  const words = text.split(" ");
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y);
      line = w;
      y += lh;
    } else {
      line = test;
    }
  }
  g.fillText(line, x, y);
  return y + lh;
}

export function shareCard({ score, label, lines, next }) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0f766e");
  bg.addColorStop(1, "#1e3a8a");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#ffffff";
  rr(g, 60, 60, W - 120, H - 120, 48);
  g.fill();
  g.textAlign = "center";
  g.fillStyle = "#0f766e";
  g.font = "700 44px system-ui, sans-serif";
  g.fillText("ParkinMotion", W / 2, 170);
  g.fillStyle = "#5b6b69";
  g.font = "400 30px system-ui, sans-serif";
  g.fillText(new Date().toISOString().slice(0, 10), W / 2, 218);
  const cx = W / 2;
  const cy = 480;
  g.lineWidth = 34;
  g.lineCap = "round";
  g.strokeStyle = "#e2ecea";
  g.beginPath();
  g.arc(cx, cy, 170, 0, Math.PI * 2);
  g.stroke();
  const ring = g.createLinearGradient(cx - 170, cy, cx + 170, cy);
  ring.addColorStop(0, "#0e9aa7");
  ring.addColorStop(1, "#0f766e");
  g.strokeStyle = ring;
  g.beginPath();
  g.arc(cx, cy, 170, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(1, score)) / 100);
  g.stroke();
  g.fillStyle = "#10201e";
  g.font = "700 130px system-ui, sans-serif";
  g.fillText(String(score), cx, cy + 44);
  g.font = "600 44px system-ui, sans-serif";
  g.fillText(label, cx, 760);
  g.fillStyle = "#3a4f4c";
  g.font = "400 36px system-ui, sans-serif";
  let y = 840;
  lines.slice(0, 4).forEach(l => {
    y = wrap(g, l, cx, y, 800, 48);
  });
  g.fillStyle = "#0f766e";
  g.font = "600 32px system-ui, sans-serif";
  wrap(g, next, cx, y + 20, 800, 44);
  g.fillStyle = "#5b6b69";
  g.font = "400 26px system-ui, sans-serif";
  g.fillText("Not a medical device. Made on my phone, nothing uploaded.", cx, H - 110);
  return new Promise(res => c.toBlob(res, "image/png"));
}
