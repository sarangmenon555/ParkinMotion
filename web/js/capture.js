import { LEFT, RIGHT, LIMITS } from "./config.js";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const OFFSET = [0, 0.25, 0.75];
const POS = {};
ROWS.forEach((r, y) => [...r].forEach((k, x) => { POS[k] = { x: x + OFFSET[y], y }; }));

const zoneOf = k => LEFT.has(k) ? "L" : RIGHT.has(k) ? "R" : null;
const adjacent = (a, b) => a !== b && POS[a] && POS[b] && Math.hypot(POS[a].x - POS[b].x, POS[a].y - POS[b].y) <= 1.6;

export class Keyboard {
  constructor(root, motion, cb) {
    this.root = root;
    this.motion = motion;
    this.cb = cb;
    this.active = new Map();
    this.build();
    root.addEventListener("pointerdown", e => this.down(e));
    root.addEventListener("pointerup", e => this.up(e));
    root.addEventListener("pointercancel", e => this.up(e));
    root.addEventListener("contextmenu", e => e.preventDefault());
    this.reset("");
  }

  build() {
    const mk = (k, label, cls) => {
      const b = document.createElement("button");
      b.type = "button";
      b.tabIndex = -1;
      b.dataset.k = k;
      const z = zoneOf(k);
      if (z) b.dataset.z = z;
      b.className = "key " + (cls || "");
      b.textContent = label;
      return b;
    };
    ROWS.forEach((r, i) => {
      const row = document.createElement("div");
      row.className = "kr";
      [...r].forEach(k => row.appendChild(mk(k, k)));
      if (i === 2) row.appendChild(mk("back", "Del", "wide"));
      this.root.appendChild(row);
    });
    const last = document.createElement("div");
    last.className = "kr";
    last.appendChild(mk(" ", "Space", "space"));
    this.root.appendChild(last);
  }

  reset(prompt) {
    this.prompt = prompt;
    this.events = [];
    this.corrections = [];
    this.ok = [];
    this.pos = 0;
    this.lastUp = null;
    this.lastZone = null;
    this.lastLetter = null;
    this.pendingDone = false;
    this.finished = false;
    this.active.clear();
    this.root.querySelectorAll(".down").forEach(el => el.classList.remove("down"));
  }

  state() {
    return { pos: this.pos, ok: this.ok };
  }

  down(e) {
    const el = e.target.closest("[data-k]");
    if (!el || this.finished || !this.prompt) return;
    e.preventDefault();
    const k = el.dataset.k;
    const t = e.timeStamp;
    el.classList.add("down");
    if (navigator.vibrate) navigator.vibrate(10);

    if (k === "back") {
      const l = this.lastLetter;
      if (l && l.slip && this.lastUp != null && t - this.lastUp <= LIMITS.correctionMs) this.corrections.push({ zone: l.zone });
      this.lastLetter = null;
      if (this.pos > 0) {
        this.pos--;
        this.ok.pop();
      }
      this.active.set(e.pointerId, { el });
      this.cb.onProgress(this.state());
      return;
    }

    if (this.pos >= this.prompt.length) return;
    const zone = zoneOf(k);
    const ev = {
      i: this.events.length,
      zone,
      dwell: null,
      flight: this.lastUp == null ? null : t - this.lastUp,
      trans: this.lastZone && zone ? this.lastZone + zone : null,
      recoil: null
    };
    this.events.push(ev);
    this.active.set(e.pointerId, { el, ev, t });
    if (this.motion.active && zone) setTimeout(() => { ev.recoil = this.motion.recoilAt(t); }, LIMITS.recoilPost + 30);
    const expected = this.prompt[this.pos];
    const good = k === expected;
    this.ok[this.pos] = good;
    this.lastLetter = { zone, slip: !good && adjacent(k, expected) };
    this.lastZone = zone;
    this.pos++;
    if (this.pos >= this.prompt.length) this.pendingDone = true;
    this.cb.onProgress(this.state());
  }

  up(e) {
    const a = this.active.get(e.pointerId);
    if (!a) return;
    this.active.delete(e.pointerId);
    a.el.classList.remove("down");
    if (a.ev) {
      a.ev.dwell = e.timeStamp - a.t;
      this.lastUp = e.timeStamp;
      this.cb.onEvent();
      if (this.pendingDone) {
        this.pendingDone = false;
        this.finished = true;
        this.cb.onDone();
      }
    } else {
      this.lastUp = null;
      this.lastZone = null;
    }
  }
}
