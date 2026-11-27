import { PROMPTS, LIMITS, REFERENCE, WEIGHTS } from "./config.js";
import { Keyboard } from "./capture.js";
import { Motion, tremorRatio, tremorSpectrum, timerResolution } from "./sensors.js";
import { buildReplay, playReplay } from "./replay.js";
import { startHero } from "./hero.js";
import { shareCard } from "./share.js";
import { summarize, assess, METRIC_ROWS, controlSeries, median, fingerprint, explain, concordance, compareArms, noiseFloor, scoreRange, plainSummary, nextStep } from "./metrics.js";
import { EVIDENCE } from "./evidence.js";
import { startSpiral } from "./drawing.js";
import { startTap, combineTaps } from "./tapping.js";
import { demoSessions } from "./demo.js";
import { saveSession, allSessions, clearSessions, exportAll, importAll, requestPersistence, setEncryption, pruneOlderThan, storageMode, loadMeta, saveMeta } from "./storage.js";
import { vaultEnabled, unlocked, createVault, unlock, removeVault, sealText, openText } from "./vault.js";
import { patternModel, patternText } from "./pattern.js";
import { getSettings, setSetting } from "./settings.js";
import { drawScatter, drawBars, drawLine, drawRadar, drawRibbon, drawSpectrum, drawCalendar } from "./charts.js";

const $ = id => document.getElementById(id);
const NAMES = ["Setup", "Typing", "Tapping", "Spiral", "Hold still", "Result"];
const OPTIONAL = new Set([3, 4, 5]);
const VIEWS = ["checkin", "trends", "experiments", "report", "privacy", "learn", "judge"];
const fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : "n/a");

const motion = new Motion();
const tapRes = {};
let tremor = null;
let tapCombined = null;
let spiralRes = null;
let calibrated = false;
let replayTaps = [];
let lastResult = null;
let lastFp = [];
let deferredInstall = null;
let meta = { experiments: [], active: null };
let calNote = "All scoring thresholds are currently placeholders.";
let typingDone = false;
let promptText = "";
let step = 1;
let demo = false;
let toastTimer;

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 4000);
}

window.addEventListener("error", () => toast("Something went wrong. Your data is not affected."));
window.addEventListener("unhandledrejection", () => toast("Something went wrong. Your data is not affected."));

const ctx = () => {
  const h = new Date().getHours();
  return { state: $("c-state").value, hands: $("c-hands").value, grip: $("c-grip").value, dev: `${screen.width}x${screen.height}@${window.devicePixelRatio || 1}`, tod: h < 12 ? "morning" : h < 18 ? "afternoon" : "evening" };
};

function renderPrompt(state) {
  const p = $("prompt");
  p.textContent = "";
  [...promptText].forEach((ch, i) => {
    const s = document.createElement("span");
    s.textContent = ch;
    s.className = i < state.pos ? (state.ok[i] ? "ok" : "bad") : i === state.pos ? "cur" : "";
    p.appendChild(s);
  });
  $("type-bar").style.setProperty("--w", String(promptText ? (state.pos / promptText.length) * 100 : 0));
  $("progress").textContent = promptText ? `${state.pos} of ${promptText.length}` : "";
}

function drawLive() {
  const ev = keyboard.events.filter(e => e.dwell != null && e.zone);
  drawScatter($("c-dwell"), ev.map(e => ({ y: e.dwell, zone: e.zone })), "Dwell time (ms), blue left, amber right");
  drawBars($("c-recoil"), keyboard.events.filter(e => e.zone).map(e => e.recoil), "Tap-recoil impulse (m/s2)");
}

const keyboard = new Keyboard($("kb"), motion, {
  onProgress: renderPrompt,
  onEvent: drawLive,
  onDone: () => {
    typingDone = true;
    if (step === 2) $("next").disabled = false;
  }
});

function startSession() {
  promptText = PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
  keyboard.reset(promptText);
  motion.clear();
  typingDone = false;
  renderPrompt(keyboard.state());
  drawLive();
  if (step === 2) $("next").disabled = true;
}

const activeSteps = () => (document.querySelector('input[name="mode"]:checked')?.value === "quick" ? [1, 2, 3, 6] : [1, 2, 3, 4, 5, 6]);
const nextOf = n => {
  const l = activeSteps();
  return l[Math.min(l.length - 1, l.indexOf(n) + 1)];
};
const prevOf = n => {
  const l = activeSteps();
  return l[Math.max(0, l.indexOf(n) - 1)];
};

function speak(text) {
  if (!getSettings().voice || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

function speakStep() {
  const el = document.querySelector(".step:not([hidden])");
  if (!el || step === 6) return;
  const lead = el.querySelector(".lead");
  speak(`${el.querySelector("h1").textContent}. ${lead ? lead.textContent : ""}`);
}

function redrawResult() {
  const filled = lastFp.filter(a => a.value != null).length;
  $("c-radar").hidden = filled < 3;
  $("radar-note").hidden = filled >= 3;
  if (filled >= 3) drawRadar($("c-radar"), lastFp);
  drawRibbon($("c-ribbon"), replayTaps, -1);
}

function goStep(n) {
  step = Math.max(1, Math.min(NAMES.length, n));
  document.querySelectorAll(".step").forEach(el => {
    el.hidden = Number(el.dataset.step) !== step;
  });
  $("step-label").textContent = `Step ${activeSteps().indexOf(step) + 1} of ${activeSteps().length}: ${NAMES[step - 1]}`;
  $("bar").style.setProperty("--w", String(((activeSteps().indexOf(step) + 1) / activeSteps().length) * 100));
  $("stepper").setAttribute("aria-valuenow", String(step));
  $("back").hidden = step === 1 || step === 6;
  $("skip").hidden = !OPTIONAL.has(step);
  $("next").textContent = step === 6 ? "New check-in" : nextOf(step) === 6 ? "See result" : "Next";
  $("next").disabled = step === 2 && !typingDone;
  if (step === 2) {
    if (!promptText) startSession();
    drawLive();
  }
  if (step === 4) initSpiral();
  if (step === 6) finish();
  speakStep();
  window.scrollTo(0, 0);
}

async function finish() {
  const extra = {
    tremor: tremor ? tremor.ratio : null,
    sampleRate: motion.active ? motion.rate() : NaN,
    tap: tapCombined,
    spiral: spiralRes,
    exp: activeExp(),
    ctx: ctx()
  };
  const s = summarize(keyboard.events, keyboard.corrections, extra);
  s.range = scoreRange(keyboard.events, keyboard.corrections, extra);
  replayTaps = buildReplay(keyboard.events);
  const hist = await allSessions();
  s.practice = s.valid && hist.filter(h => h.valid).length === 0;
  const a = assess(s, hist);
  if (s.valid) await saveSession(s);
  showResult(s, a, hist);
  keyboard.reset("");
  promptText = "";
  motion.clear();
  tremor = null;
  tapCombined = null;
  spiralRes = null;
  Object.keys(tapRes).forEach(k => delete tapRes[k]);
}

function showResult(s, a, hist) {
  if (s.valid) animateScore(Math.round(s.mrss));
  else {
    $("ring").style.setProperty("--p", "0");
    $("mrss").textContent = "-";
  }
  const pill = $("label");
  pill.textContent = a.label;
  pill.className = "pill " + (a.alert || a.sustained ? "watch" : s.valid && s.mrss >= 80 ? "ok" : "mild");
  $("text").textContent = a.text;
  $("quality").textContent = `Session quality: ${a.quality.level}. Inputs: ${a.quality.inputs.join(", ") || "none"}. Baseline: ${a.baselineN} sessions${a.contextual ? " in this context" : " across all contexts"}.`;
  const conc = concordance(s.valid ? [...hist, s] : hist);
  $("r-conc").textContent = !conc.ready ? `Left-right concordance needs ${conc.need} more sessions.` : conc.side ? `Left-right concordance: slower on the ${conc.side} across measures in ${conc.count} of the last ${conc.of} rested sessions.` : "Left-right concordance: no consistent one-sided pattern.";
  const plain = $("r-plain");
  plain.textContent = "";
  (s.valid ? plainSummary(s, conc) : []).forEach(line => {
    const li = document.createElement("li");
    li.textContent = line;
    plain.appendChild(li);
  });
  $("r-next").textContent = nextStep(s, a);
  $("r-range").textContent = s.range ? `Likely range for this score: ${Math.round(s.range[0])} to ${Math.round(s.range[1])}. A narrower range means your keystrokes were more consistent within the session.` : "";
  const fl = noiseFloor(a.prior.map(h => h.mrss));
  $("r-floor").textContent = fl ? `Your normal day-to-day wobble is about ${fl.sd.toFixed(0)} points. Changes smaller than ${fl.mdc.toFixed(0)} points are usually just noise.` : "After 5 sessions, this will show your normal day-to-day wobble.";
  const ul = $("why");
  ul.textContent = "";
  const why = s.valid ? explain(s, a.prior) : [];
  if (!why.length) {
    const li = document.createElement("li");
    li.textContent = "After 5 earlier sessions, this will show which measures moved your score.";
    ul.appendChild(li);
  }
  why.forEach(e => {
    const li = document.createElement("li");
    li.textContent = `${e.label}: ${e.delta >= 0 ? "raised" : "lowered"} your score by ${Math.abs(e.delta).toFixed(1)} points compared with your usual.`;
    ul.appendChild(li);
  });
  lastFp = fingerprint(s, a.prior);
  redrawResult();
  const missing = [];
  if (!Number.isFinite(s.tapCv)) missing.push("tapping");
  if (!Number.isFinite(s.spiralErr)) missing.push("spiral");
  if (!Number.isFinite(s.tremor)) missing.push("hold still");
  const notes = [];
  if (s.practice) notes.push("This first check-in is a practice run. It is saved but does not count toward your baseline, because people often type differently the first time.");
  if (a.deviceNote) notes.push("This looks like a different phone or screen from your earlier check-ins, so comparisons may be less reliable.");
  if (s.valid && missing.length) notes.push(`Not included this time: ${missing.join(", ")}. Adding them gives a fuller picture.`);
  $("r-complete").textContent = notes.join(" ");
  const pm = s.valid ? patternModel(s, a.prior) : null;
  $("r-pattern").textContent = pm ? patternText(pm) : "The personal pattern model starts after 12 earlier sessions.";
  speak(`${a.label}. ${(s.valid ? plainSummary(s, conc) : []).join(" ")} ${nextStep(s, a)}`);
  lastResult = { s, a, lines: s.valid ? plainSummary(s, conc) : [], next: nextStep(s, a) };
  const t = $("metrics");
  t.textContent = "";
  METRIC_ROWS.forEach(r => {
    const tr = document.createElement("tr");
    const k = document.createElement("td");
    const v = document.createElement("td");
    k.textContent = r.label;
    v.textContent = Number.isFinite(s[r.key]) ? fmt(s[r.key], r.digits) + r.suffix : "n/a";
    tr.append(k, v);
    t.appendChild(tr);
  });
}

async function renderHistory() {
  const all = demo ? demoSessions() : await allSessions();
  const counted = all.filter(s => s.valid && Number.isFinite(s.mrss));
  const rows = counted.filter(s => !s.practice);
  const values = rows.map(s => s.mrss);
  let text = counted.length ? `${counted.length} sessions stored on this device.` : "No sessions yet. Complete a check-in to start your baseline.";
  if (demo && rows.length > 1) {
    const a = assess(rows[rows.length - 1], rows.slice(0, -1));
    text = `Simulated 8-week history, not a real person. Latest session: ${a.label}.`;
  }
  const fl = noiseFloor(values);
  if (fl) text += ` Your normal wobble is about ${fl.sd.toFixed(0)} points.`;
  const le = getSettings().lastExport;
  if (!demo && rows.length >= 5 && (!le || Date.now() - le > 30 * 86400000)) text += " Tip: export a backup copy below.";
  $("baseline").textContent = `${text} A personal baseline needs at least ${LIMITS.minBaseline} sessions in the same context.`;
  $("empty-cta").hidden = rows.length > 0 || demo;
  drawLine($("c-history"), values, "Score per session, amber EWMA drift tracker", controlSeries(values));
  const fpT = rows.length ? fingerprint(rows[rows.length - 1], rows.slice(0, -1)) : [];
  $("c-radar2").hidden = fpT.filter(a => a.value != null).length < 3;
  if (!$("c-radar2").hidden) drawRadar($("c-radar2"), fpT);
  renderConcordance(rows);
  drawCalendar($("c-calendar"), rows);
}

async function renderPrivacy() {
  const rows = await allSessions();
  const external = performance.getEntriesByType("resource").filter(e => {
    try {
      return new URL(e.name).origin !== location.origin;
    } catch {
      return false;
    }
  }).length;
  $("p-sessions").textContent = String(rows.length);
  $("p-external").textContent = String(external);
  $("p-storage").textContent = storageMode() === "memory" ? "Memory only, this browser blocked storage" : "Browser storage on this device";
  $("p-enc").textContent = vaultEnabled() ? "On (AES-GCM, passphrase never stored)" : "Off";
  $("vault-on-box").hidden = vaultEnabled();
  $("vault-off-box").hidden = !vaultEnabled();
  $("s-retention").value = String(getSettings().retention);
  $("senior").checked = getSettings().senior;
  $("s-voice").checked = getSettings().voice;
  const last = rows[rows.length - 1];
  const clean = last ? Object.fromEntries(Object.entries(last).filter(([k]) => k !== "parts")) : null;
  $("p-sample").textContent = clean ? JSON.stringify(clean, (k, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v), 2) : "No sessions yet.";
}

function route() {
  const h = location.hash.slice(1);
  const v = VIEWS.includes(h) ? h : "checkin";
  VIEWS.forEach(n => {
    $(`view-${n}`).hidden = n !== v;
  });
  document.querySelectorAll(".tabs a").forEach(a => {
    if (a.getAttribute("href") === "#" + (v === "report" ? "trends" : v)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  $("stepper").hidden = v !== "checkin";
  if (v === "trends") renderHistory();
  if (v === "report") renderReport();
  if (v === "experiments") renderExperiments();
  if (v === "judge") renderJudge();
  if (v === "privacy") {
    renderPrivacy();
    renderEvidence();
  }
  if (v === "checkin" && step === 2) drawLive();
}

async function loadCalibration() {
  try {
    const r = await fetch("calibration.json", { cache: "no-cache" });
    if (!r.ok) throw new Error("missing");
    const c = await r.json();
    Object.assign(REFERENCE, c.reference || {});
    Object.assign(WEIGHTS, c.weights || {});
    $("d-cal").textContent = c.n_subjects ? `${c.source} (n=${c.n_subjects})` : "built-in placeholder values";
    calibrated = Boolean(c.n_subjects);
    if (c.n_subjects) calNote = `Scale-free timing thresholds were calibrated on the public ${c.source} dataset (n=${c.n_subjects}, physical keyboards). All other thresholds are placeholders.`;
  } catch {
    $("d-cal").textContent = "built-in placeholder values";
  }
}

async function enableSensors() {
  const r = await motion.enable();
  $("d-perm").textContent = r === "granted" ? "granted" : r === "denied" ? "denied, keystroke-only mode" : "no motion sensor, keystroke-only mode";
  if (r !== "granted") toast("Motion sensors unavailable. Typing and tapping still work.");
  else {
    $("d-rate").textContent = "measuring";
    setTimeout(() => {
      const hz = motion.rate();
      $("d-rate").textContent = Number.isFinite(hz) ? `${hz.toFixed(0)} Hz` : "no data received";
      if (!Number.isFinite(hz) || hz < 40) {
        motion.disabled = true;
        toast("Sensor rate is too low for tap-recoil, so it will be left out.");
      }
    }, 2000);
  }
}

function runTapTask(hand) {
  $("tap-out").textContent = `${hand} hand: the timer starts on your first tap.`;
  startTap($("tap-area"), hand, r => {
    tapRes[hand] = r;
    tapCombined = combineTaps(Object.values(tapRes));
    $("tap-area").textContent = "";
    $("tap-out").textContent = Number.isFinite(r.rate) ? `${hand} hand done: ${r.rate.toFixed(1)} taps per second, variability ${r.cv.toFixed(2)}.` : "Not enough valid taps. Try again.";
  }, (n, ms) => {
    $("tap-out").textContent = `${hand} hand: ${n} taps, ${Math.ceil(ms / 1000)} s left`;
  });
}

function animateScore(target) {
  const ring = $("ring");
  const num = $("mrss");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    ring.style.setProperty("--p", String(target));
    num.textContent = String(target);
    return;
  }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 900);
    const v = Math.round(target * (1 - Math.pow(1 - k, 3)));
    ring.style.setProperty("--p", String(v));
    num.textContent = String(v);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function saveBlob(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function renderJudge() {
  const o = { left: Number($("j-left").value) / 100, noise: Number($("j-noise").value), tremor: Number($("j-trem").value) / 100, weeks: Number($("j-weeks").value), seed: 11 };
  $("j-left-o").textContent = `${$("j-left").value} percent`;
  $("j-noise-o").textContent = `${$("j-noise").value} percent`;
  $("j-trem-o").textContent = `${$("j-trem").value} percent`;
  $("j-weeks-o").textContent = `${$("j-weeks").value} weeks`;
  const rows = demoSessions(o);
  const values = rows.map(r => r.mrss);
  const last = rows[rows.length - 1];
  const prior = rows.slice(0, -1);
  const a = assess(last, prior);
  const pill = $("j-status");
  pill.textContent = a.label;
  pill.className = "pill " + (a.alert || a.sustained ? "watch" : last.mrss >= 80 ? "ok" : "mild");
  $("j-text").textContent = a.text;
  drawLine($("j-trend"), values, "Simulated score per session, amber drift tracker", controlSeries(values));
  drawRadar($("j-radar"), fingerprint(last, prior));
  const c = concordance(rows);
  $("j-conc").textContent = !c.ready ? `Concordance needs ${c.need} more sessions.` : c.side ? `Left-right concordance: slower on the ${c.side} across measures in ${c.count} of the last ${c.of} rested sessions.` : "Left-right concordance: no consistent one-sided pattern.";
  const fl = noiseFloor(values);
  const pmj = patternModel(last, prior);
  $("j-pattern").textContent = pmj ? patternText(pmj) : "";
  $("j-floor").textContent = fl ? `Normal day-to-day wobble for this simulated person: about ${fl.sd.toFixed(0)} points. Changes under ${fl.mdc.toFixed(0)} points are treated as noise.` : "";
}

function populateExp() {
  const sel = $("c-exp");
  sel.textContent = "";
  const none = document.createElement("option");
  none.value = "";
  none.textContent = "None";
  sel.appendChild(none);
  meta.experiments.forEach(x => {
    const o = document.createElement("option");
    o.value = x.id;
    o.textContent = x.name;
    sel.appendChild(o);
  });
  sel.value = meta.active ? meta.active.id : "";
  $("c-arm").value = meta.active ? meta.active.arm : "B";
  $("arm-label").hidden = !sel.value;
}

const activeExp = () => ($("c-exp").value ? { id: $("c-exp").value, arm: $("c-arm").value } : null);

async function saveActive() {
  meta.active = activeExp();
  $("arm-label").hidden = !meta.active;
  await saveMeta(meta);
}

function renderConcordance(rows) {
  const c = concordance(rows);
  const t = $("concord-table");
  t.textContent = "";
  if (!c.ready) {
    $("concord").textContent = `Needs ${c.need} more sessions before left-right patterns can be assessed.`;
    return;
  }
  $("concord").textContent = c.side
    ? `Pattern: slower on the ${c.side} in ${c.count} of the last ${c.of} rested sessions, agreeing across at least two of three measures. This compares with your own usual and is not a diagnosis. Repeat on other days, and share the summary with a clinician if it persists.`
    : "No consistent one-sided pattern across measures. Tired sessions are not counted.";
  const head = document.createElement("tr");
  ["Date", ...c.labels, "Agreed"].forEach(h => {
    const th = document.createElement("th");
    th.textContent = h;
    head.appendChild(th);
  });
  t.appendChild(head);
  c.table.forEach(r => {
    const tr = document.createElement("tr");
    [new Date(r.t).toISOString().slice(5, 10), ...r.votes.map(v => v || "-"), r.side || "-"].forEach(v => {
      const td = document.createElement("td");
      td.textContent = v;
      tr.appendChild(td);
    });
    t.appendChild(tr);
  });
}

function armSentence(r) {
  const dir = r.diff >= 0 ? "higher" : "lower";
  const zero = r.lo <= 0 && r.hi >= 0;
  return `With the change (${r.nB} sessions) the average score was ${Math.abs(r.diff).toFixed(1)} points ${dir} than without it (${r.nA} sessions), 95% interval ${r.lo.toFixed(1)} to ${r.hi.toFixed(1)}. ${zero ? "The interval includes zero, so there is no clear difference yet." : "The interval excludes zero, but this is an association from few sessions, not proof of cause."}`;
}

async function renderExperiments() {
  const list = $("x-list");
  list.textContent = "";
  if (!meta.experiments.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "No experiments yet.";
    list.appendChild(p);
    return;
  }
  const rows = (await allSessions()).filter(s => s.valid && Number.isFinite(s.mrss));
  meta.experiments.forEach(x => {
    const pick = arm => rows.filter(s => s.exp && s.exp.id === x.id && s.exp.arm === arm).map(s => s.mrss);
    const A = pick("A");
    const B = pick("B");
    const r = compareArms(A, B);
    const box = document.createElement("div");
    box.className = "exp";
    const h = document.createElement("h2");
    h.textContent = x.name;
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = r ? armSentence(r) : `Without the change: ${A.length} sessions. With it: ${B.length}. At least 4 in each group are needed.`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "danger";
    del.textContent = "Delete experiment";
    del.addEventListener("click", async () => {
      meta.experiments = meta.experiments.filter(e => e.id !== x.id);
      if (meta.active && meta.active.id === x.id) meta.active = null;
      await saveMeta(meta);
      populateExp();
      renderExperiments();
    });
    box.append(h, p, del);
    list.appendChild(box);
  });
}

function renderEvidence() {
  const t = $("ev-table");
  t.textContent = "";
  EVIDENCE.forEach(e => {
    const tr = document.createElement("tr");
    const level = e.tested && calibrated ? "Tested on public keyboard data" : e.level;
    [e.measure, level, e.note].forEach((v, i) => {
      const td = document.createElement("td");
      td.textContent = v;
      if (i === 1) td.className = "strong";
      tr.appendChild(td);
    });
    t.appendChild(tr);
  });
}

async function selfTest() {
  const out = $("selftest-out");
  out.textContent = "";
  const add = text => {
    const li = document.createElement("li");
    li.textContent = text;
    out.appendChild(li);
  };
  let violated = false;
  const onViolation = () => {
    violated = true;
  };
  document.addEventListener("securitypolicyviolation", onViolation);
  try {
    await fetch("https://privacy-test.invalid/ping", { mode: "no-cors" });
    add("Outside request was NOT blocked. Do not use this build for sensitive data.");
  } catch {
    await new Promise(r => setTimeout(r, 80));
    add(violated ? "Outside connection attempt: blocked by the browser's security policy." : "Outside connection attempt: failed, but no policy report was received.");
  }
  document.removeEventListener("securitypolicyviolation", onViolation);
  add(document.cookie ? "Cookies: some are present." : "Cookies: none.");
  let keys = [];
  try {
    keys = Object.keys(localStorage);
  } catch {
    keys = [];
  }
  add(`Settings storage keys: ${keys.length ? keys.join(", ") : "none"}.`);
  try {
    const names = await caches.keys();
    let all = true;
    for (const n of names) {
      const reqs = await (await caches.open(n)).keys();
      if (!reqs.every(r => new URL(r.url).origin === location.origin)) all = false;
    }
    add(all ? "Offline cache: only this app's own files." : "Offline cache: contains files from other sites.");
  } catch {
    add("Offline cache: not available.");
  }
  const external = performance.getEntriesByType("resource").filter(e => new URL(e.name).origin !== location.origin).length;
  add(`Requests to other websites since this page loaded: ${external}.`);
  add("Typed characters stored: 0. Raw touch and motion data kept after a check-in: none.");
}

function initSpiral() {
  $("spiral-out").textContent = "";
  startSpiral($("spiral-canvas"), r => {
    spiralRes = r;
    $("spiral-out").textContent = r ? `Done. Tracing error ${(r.err * 100).toFixed(1)} percent of the radius.` : "That trace was too short. Press Try again and trace the whole spiral.";
  });
}

async function renderReport() {
  const rows = (await allSessions()).filter(s => s.valid && Number.isFinite(s.mrss));
  const t = $("r-table");
  t.textContent = "";
  $("r-method").textContent = `Measures: key hold and flight timing with left-right matched comparison, alternating tapping, spiral tracing, and tap-recoil and hold-still motion where available. Scores are compared with the person's own baseline using an exponentially weighted drift tracker. ${calNote} The app stores timing numbers only, never typed text.`;
  if (!rows.length) {
    $("r-meta").textContent = "No sessions recorded yet.";
    $("r-status").textContent = "";
    return;
  }
  const values = rows.map(s => s.mrss);
  const day = ms => new Date(ms).toISOString().slice(0, 10);
  $("r-meta").textContent = `Prepared on this device on ${day(Date.now())}. ${rows.length} sessions from ${day(rows[0].t)} to ${day(rows[rows.length - 1].t)}. Median score ${Math.round(median(values))}, range ${Math.round(Math.min(...values))} to ${Math.round(Math.max(...values))}. Contains no typed text.`;
  const a = assess(rows[rows.length - 1], rows.slice(0, -1));
  $("r-status").textContent = `Latest session: ${a.label}. ${a.text}`;
  const head = document.createElement("tr");
  ["Date", "Score", "Context", "Dwell asym %", "Tap CV", "Spiral error"].forEach(h => {
    const th = document.createElement("th");
    th.textContent = h;
    head.appendChild(th);
  });
  t.appendChild(head);
  rows.slice(-8).reverse().forEach(s => {
    const tr = document.createElement("tr");
    [day(s.t), Math.round(s.mrss), s.ctx ? `${s.ctx.state}, ${s.ctx.grip}` : "n/a", fmt(s.asymDwell, 1), fmt(s.tapCv, 2), fmt(s.spiralErr, 3)].forEach(v => {
      const td = document.createElement("td");
      td.textContent = String(v);
      tr.appendChild(td);
    });
    t.appendChild(tr);
  });
  drawLine($("c-report"), values, "Score per session, amber EWMA drift tracker", controlSeries(values));
}

async function runTremor() {
  if (!motion.active) {
    toast("Enable motion sensors on the first step.");
    return;
  }
  $("tremor").disabled = true;
  motion.clear();
  for (let i = LIMITS.tremorSeconds; i > 0; i--) {
    $("tremor-out").textContent = `Hold still, ${i} s`;
    await new Promise(r => setTimeout(r, 1000));
  }
  const samples = motion.buf.slice();
  const ratio = tremorRatio(samples);
  const sp = tremorSpectrum(samples);
  motion.clear();
  $("c-spectrum").hidden = !sp;
  $("spectrum-note").hidden = !sp;
  if (sp) drawSpectrum($("c-spectrum"), sp.freqs, sp.power);
  tremor = ratio == null ? null : { ratio };
  $("tremor-out").textContent = ratio == null ? "Not enough sensor data. You can skip this step." : `Done. 4-6 Hz band share ${ratio.toFixed(2)}.`;
  $("tremor").disabled = false;
}

function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function boot() {
  if (vaultEnabled() && !unlocked()) {
    $("lock").hidden = false;
    $("app").hidden = true;
    return;
  }
  $("lock").hidden = true;
  $("app").hidden = false;
  document.body.classList.toggle("senior", getSettings().senior);
  const days = getSettings().retention;
  if (days > 0) await pruneOlderThan(days);
  meta = await loadMeta();
  populateExp();
  goStep(1);
  if (!getSettings().tourSeen && !location.hash) location.hash = "#learn";
  route();
}

async function tryUnlock() {
  const ok = await unlock($("lock-pass").value);
  $("lock-pass").value = "";
  if (ok) {
    $("lock-err").textContent = "";
    boot();
  } else {
    $("lock-err").textContent = "That passphrase did not work.";
  }
}

async function eraseAll() {
  await clearSessions();
  removeVault();
  try {
    localStorage.clear();
  } catch {
    return;
  }
  location.reload();
}

$("next").addEventListener("click", () => {
  if (step === 6) {
    replayTaps = [];
    typingDone = false;
    goStep(1);
  } else goStep(nextOf(step));
});
$("back").addEventListener("click", () => goStep(prevOf(step)));
$("skip").addEventListener("click", () => goStep(nextOf(step)));
$("start").addEventListener("click", startSession);
$("enable").addEventListener("click", enableSensors);
$("tap-left").addEventListener("click", () => runTapTask("left"));
$("tap-right").addEventListener("click", () => runTapTask("right"));
$("tremor").addEventListener("click", runTremor);
$("print").addEventListener("click", () => window.print());
$("r-print").addEventListener("click", () => window.print());
$("c-exp").addEventListener("change", saveActive);
$("c-arm").addEventListener("change", saveActive);
$("selftest").addEventListener("click", selfTest);
$("replay").addEventListener("click", () => {
  const total = playReplay(replayTaps, ms => drawRibbon($("c-ribbon"), replayTaps, ms));
  if (!total) toast("Sound is not available on this device.");
});
$("share").addEventListener("click", async () => {
  if (!lastResult || !lastResult.s.valid) {
    toast("Complete a valid check-in first.");
    return;
  }
  const blob = await shareCard({ score: Math.round(lastResult.s.mrss), label: lastResult.a.label, lines: lastResult.lines, next: lastResult.next });
  if (blob) saveBlob("rhythm-check-in.png", blob);
});
["j-left", "j-noise", "j-trem", "j-weeks"].forEach(id => $(id).addEventListener("input", renderJudge));
document.querySelectorAll(".j-preset").forEach(b => b.addEventListener("click", () => {
  $("j-left").value = b.dataset.left;
  $("j-noise").value = b.dataset.noise;
  $("j-trem").value = b.dataset.trem;
  renderJudge();
}));
$("tour-start").addEventListener("click", () => {
  setSetting("tourSeen", true);
  location.hash = "#checkin";
});
$("x-start").addEventListener("click", async () => {
  const name = ($("x-name").value.trim() || $("x-preset").value).slice(0, 40);
  if (!name) {
    toast("Choose or type a change to test.");
    return;
  }
  const x = { id: Date.now().toString(36), name };
  meta.experiments.push(x);
  meta.active = { id: x.id, arm: "A" };
  await saveMeta(meta);
  $("x-name").value = "";
  populateExp();
  renderExperiments();
  toast("Started. Do a few check-ins without the change first, then switch to With the change on the first step.");
});
$("spiral-reset").addEventListener("click", initSpiral);
$("demo").addEventListener("click", () => {
  demo = !demo;
  $("demo").textContent = demo ? "Exit demo" : "Show demo history";
  renderHistory();
});
$("export").addEventListener("click", async () => (setSetting("lastExport", Date.now()), download(`parkinmotion-${new Date().toISOString().slice(0, 10)}.json`, await exportAll())));
$("b-export").addEventListener("click", async () => {
  const pass = $("b-pass").value;
  if (pass.length < 8) {
    toast("Use at least 8 characters.");
    return;
  }
  const sealed = await sealText(await exportAll(), pass);
  setSetting("lastExport", Date.now());
  saveBlob(`parkinmotion-backup-${new Date().toISOString().slice(0, 10)}.json`, new Blob([sealed], { type: "application/json" }));
  $("b-pass").value = "";
  toast("Encrypted backup saved.");
});
$("import").addEventListener("change", async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    let text = await f.text();
    if (JSON.parse(text).encrypted) {
      const pass = window.prompt("Passphrase for this backup");
      if (pass === null) {
        e.target.value = "";
        return;
      }
      text = await openText(text, pass);
    }
    toast(`Imported ${await importAll(text)} sessions.`);
  } catch {
    toast("That file could not be imported. Check the passphrase.");
  }
  e.target.value = "";
  renderHistory();
});
$("senior").addEventListener("change", e => {
  setSetting("senior", e.target.checked);
  document.body.classList.toggle("senior", e.target.checked);
});
$("s-retention").addEventListener("change", async e => {
  setSetting("retention", Number(e.target.value));
  if (Number(e.target.value) > 0) {
    const n = await pruneOlderThan(Number(e.target.value));
    toast(n ? `Deleted ${n} older sessions.` : "Setting saved.");
    renderPrivacy();
  }
});
$("vault-on").addEventListener("click", async () => {
  const p = $("vault-pass").value;
  if (p.length < 8) {
    toast("Use at least 8 characters.");
    return;
  }
  await createVault(p);
  await setEncryption(true);
  $("vault-pass").value = "";
  renderPrivacy();
  toast("Encryption is on.");
});
$("vault-off").addEventListener("click", async () => {
  await setEncryption(false);
  removeVault();
  renderPrivacy();
  toast("Encryption is off.");
});
$("delete-all").addEventListener("click", () => {
  if (confirm("Delete all sessions and settings from this device?")) eraseAll();
});
$("unlock").addEventListener("click", tryUnlock);
$("lock-pass").addEventListener("keydown", e => {
  if (e.key === "Enter") tryUnlock();
});
$("lock-reset").addEventListener("click", () => {
  if (confirm("This permanently erases all stored sessions. Continue?")) eraseAll();
});
$("s-voice").addEventListener("change", e => {
  setSetting("voice", e.target.checked);
  if (!e.target.checked && "speechSynthesis" in window) speechSynthesis.cancel();
});
document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener("change", () => goStep(1)));
document.querySelectorAll("#view-checkin details").forEach(d => d.addEventListener("toggle", () => {
  if (d.open) {
    drawLive();
    redrawResult();
  }
}));
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstall = e;
  $("install-box").hidden = false;
});
$("install").addEventListener("click", async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  $("install-box").hidden = true;
});
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) {
  $("install-box").hidden = false;
  $("install").hidden = true;
  $("install-hint").textContent = "To install: tap the Share button in Safari, then Add to Home Screen.";
}
window.addEventListener("hashchange", route);
window.addEventListener("resize", () => {
  drawLive();
  if (!$("view-trends").hidden) renderHistory();
});

$("d-timer").textContent = `${timerResolution().toFixed(3)} ms (touch events are typically coarser)`;
requestPersistence();
loadCalibration();
boot();
startHero($("c-hero"));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
