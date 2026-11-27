let audio = null;

export function buildReplay(events) {
  const taps = [];
  let t = 0;
  events.forEach(e => {
    if (!e.zone || e.dwell == null) return;
    t += e.flight != null && e.flight >= 0 && e.flight <= 1500 ? e.flight : 150;
    taps.push({ t, zone: e.zone, dwell: e.dwell });
    t += e.dwell;
  });
  return taps.slice(0, 40);
}

export function playReplay(taps, onFrame) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!taps.length || !AC) return 0;
  audio = audio || new AC();
  audio.resume();
  const t0 = audio.currentTime + 0.1;
  taps.forEach(tp => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.value = tp.zone === "L" ? 520 : 700;
    const at = t0 + tp.t / 1000;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.18, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    osc.connect(gain);
    if (audio.createStereoPanner) {
      const pan = audio.createStereoPanner();
      pan.pan.value = tp.zone === "L" ? -0.8 : 0.8;
      gain.connect(pan);
      pan.connect(audio.destination);
    } else {
      gain.connect(audio.destination);
    }
    osc.start(at);
    osc.stop(at + 0.12);
  });
  const total = taps[taps.length - 1].t + 200;
  const start = performance.now();
  const step = () => {
    const el = performance.now() - start - 100;
    if (el < total) {
      onFrame(Math.max(0, el));
      requestAnimationFrame(step);
    } else {
      onFrame(-1);
    }
  };
  requestAnimationFrame(step);
  return total / 1000;
}
