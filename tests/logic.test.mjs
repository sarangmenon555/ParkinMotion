import test from "node:test";
import assert from "node:assert/strict";
import { concordance, compareArms, explain, fingerprint, summarize, assess } from "../web/js/metrics.js";
import { demoSessions } from "../web/js/demo.js";
import { combineTaps } from "../web/js/tapping.js";

test("demo history triggers a left-sided concordance pattern", () => {
  const c = concordance(demoSessions());
  assert.equal(c.ready, true);
  assert.equal(c.side, "left");
});

test("concordance stays quiet on a stable history", () => {
  const stable = demoSessions().map(s => ({ ...s, sAsymDwell: 2, sAsymFlight: 1, sAsymTap: 0 }));
  assert.equal(concordance(stable).side, null);
});

test("concordance needs enough sessions", () => {
  assert.equal(concordance(demoSessions().slice(0, 4)).ready, false);
});

test("compareArms reports a clear difference and refuses tiny groups", () => {
  const r = compareArms([70, 72, 71, 69, 73], [80, 82, 81, 79, 83]);
  assert.ok(r.diff > 9 && r.diff < 11 && r.lo > 0);
  assert.equal(compareArms([1, 2, 3], [4, 5, 6, 7]), null);
});

test("compareArms interval includes zero for identical groups", () => {
  const r = compareArms([70, 75, 72, 68, 74], [71, 74, 72, 69, 75]);
  assert.ok(r.lo < 0 && r.hi > 0);
});

test("explain names the measures that moved the score", () => {
  const d = demoSessions();
  const last = d[d.length - 1];
  const ex = explain(last, d.slice(0, -1));
  assert.equal(ex.length, 3);
  assert.ok(ex[0].delta < 0);
});

test("fingerprint returns six axes with a baseline band", () => {
  const d = demoSessions();
  const f = fingerprint(d[d.length - 1], d.slice(0, -1));
  assert.equal(f.length, 6);
  assert.ok(f[1].lo != null && f[1].hi >= f[1].lo);
});

test("signed tapping asymmetry is positive when the left hand is slower", () => {
  const c = combineTaps([{ hand: "left", rate: 4, cv: 0.1, seq: 0 }, { hand: "right", rate: 5, cv: 0.1, seq: 0 }]);
  assert.ok(c.sasym > 0);
});

test("session summaries carry signed asymmetry and schema version", () => {
  const ev = Array.from({ length: 60 }, (_, i) => ({ i, zone: i % 2 ? "L" : "R", dwell: i % 2 ? 110 : 90, flight: 150, trans: i % 2 ? "RL" : "LR", recoil: null }));
  const s = summarize(ev, [], { tremor: null, sampleRate: NaN });
  assert.equal(s.v, 2);
  assert.ok(Number.isFinite(s.sAsymDwell) && s.sAsymDwell > 0);
  assert.equal(assess(s, []).prior.length, 0);
});

import { noiseFloor, scoreRange, plainSummary, nextStep } from "../web/js/metrics.js";

test("simulated scenarios: concordance fires on drift and stays quiet when healthy but noisy", () => {
  let drift = 0;
  let noisy = 0;
  for (let seed = 1; seed <= 40; seed++) {
    if (concordance(demoSessions({ left: 1, noise: 30, seed })).side === "left") drift++;
    if (concordance(demoSessions({ left: 0, noise: 100, seed })).side !== null) noisy++;
  }
  console.log(`drift detected ${drift}/40, noisy healthy flagged ${noisy}/40`);
  assert.ok(drift >= 30);
  assert.ok(noisy <= 6);
});

test("noise floor needs 5 sessions and scales with spread", () => {
  assert.equal(noiseFloor([80, 82, 79]), null);
  const a = noiseFloor([80, 82, 79, 81, 80, 83]);
  const b = noiseFloor([70, 90, 60, 95, 75, 85]);
  assert.ok(b.mdc > a.mdc && a.mdc > 0);
});

test("score range brackets the point estimate and refuses tiny samples", () => {
  const ev = Array.from({ length: 80 }, (_, i) => ({ i, zone: i % 2 ? "L" : "R", dwell: 90 + (i % 7) * 4, flight: 140 + (i % 5) * 20, trans: i % 2 ? "RL" : "LR", recoil: null }));
  const extra = { tremor: null, sampleRate: NaN };
  const s = summarize(ev, [], extra);
  const r = scoreRange(ev, [], extra);
  assert.ok(r[0] <= r[1] && r[0] <= s.mrss + 15 && r[1] >= s.mrss - 15);
  assert.equal(scoreRange(ev.slice(0, 10), [], extra), null);
});

test("plain summary and next step read sensibly", () => {
  const d = demoSessions();
  const last = d[d.length - 1];
  const a = assess(last, d.slice(0, -1));
  const lines = plainSummary(last, concordance(d));
  assert.ok(lines.length >= 3 && lines.some(l => l.includes("left side")));
  assert.match(nextStep(last, a), /^Next step:/);
});

import { buildReplay } from "../web/js/replay.js";
import { tremorSpectrum } from "../web/js/sensors.js";

test("replay timeline keeps the keystroke order, spacing and side", () => {
  const taps = buildReplay([
    { zone: "L", dwell: 90, flight: null },
    { zone: "R", dwell: 100, flight: 200 },
    { zone: null, dwell: 80, flight: 50 },
    { zone: "L", dwell: 95, flight: 300 }
  ]);
  assert.equal(taps.length, 3);
  assert.deepEqual(taps.map(t => t.zone), ["L", "R", "L"]);
  assert.ok(taps[1].t - taps[0].t === 90 + 200);
});

test("tremor spectrum peaks at the injected frequency", () => {
  const samples = Array.from({ length: 600 }, (_, i) => ({ t: i * (1000 / 60), x: 0, y: 0, z: 9.8 + Math.sin(2 * Math.PI * 5 * (i / 60)) }));
  const sp = tremorSpectrum(samples);
  const peak = sp.freqs[sp.power.indexOf(Math.max(...sp.power))];
  assert.ok(peak >= 4.75 && peak <= 5.25);
});

import { patternModel, chiSf } from "../web/js/pattern.js";
import { sealText, openText } from "../web/js/vault.js";

test("chi-square tail is sensible", () => {
  assert.ok(Math.abs(chiSf(3.84, 1) - 0.05) < 0.01);
  assert.ok(Math.abs(chiSf(9.49, 4) - 0.05) < 0.01);
});

test("pattern model: reports detection and false-alarm rates on simulated people", () => {
  let driftHit = 0;
  let stableHit = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const d = demoSessions({ left: 1, noise: 30, seed });
    const s = demoSessions({ left: 0, noise: 30, seed });
    const pd = patternModel(d[d.length - 1], d.slice(0, -1));
    const ps = patternModel(s[s.length - 1], s.slice(0, -1));
    if (pd && pd.p < 0.05) driftHit++;
    if (ps && ps.p < 0.05) stableHit++;
  }
  console.log(`pattern model flagged drift ${driftHit}/40, stable ${stableHit}/40`);
  assert.ok(driftHit >= 20);
  assert.ok(stableHit <= 8);
});

test("pattern model waits for enough history", () => {
  const d = demoSessions();
  assert.equal(patternModel(d[d.length - 1], d.slice(0, 5)), null);
});

test("practice sessions do not count toward the baseline", () => {
  const d = demoSessions();
  const withPractice = [{ ...d[0], practice: true, mrss: 5 }, ...d.slice(1, -1)];
  const a = assess(d[d.length - 1], withPractice);
  assert.ok(!a.prior.some(h => h.practice));
});

test("device change is noticed", () => {
  const d = demoSessions().map(s => ({ ...s, ctx: { ...s.ctx, dev: "390x844@3" } }));
  const cur = { ...d[d.length - 1], ctx: { ...d[d.length - 1].ctx, dev: "412x915@2.6" } };
  assert.equal(assess(cur, d.slice(0, -1)).deviceNote, true);
  assert.equal(assess(d[d.length - 1], d.slice(0, -1)).deviceNote, false);
});

test("encrypted backup round-trips and rejects a wrong passphrase", async () => {
  const sealed = await sealText('{"sessions":[1,2,3]}', "correct horse battery");
  assert.ok(!sealed.includes("sessions"));
  assert.equal(await openText(sealed, "correct horse battery"), '{"sessions":[1,2,3]}');
  await assert.rejects(() => openText(sealed, "wrong passphrase!!"));
});
