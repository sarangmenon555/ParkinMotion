import { vaultEnabled, unlocked, encryptObj, decryptObj } from "./vault.js";
import { upgrade } from "./metrics.js";

const DB = "parkinmotion";
const STORE = "sessions";
let mem = null;

const open = () => new Promise((resolve, reject) => {
  if (typeof indexedDB === "undefined") return reject(new Error("no indexedDB"));
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "t" });
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

async function rawAll() {
  if (mem) return [...mem];
  try {
    return (await run("readonly", st => st.getAll())) || [];
  } catch {
    mem = [];
    return [];
  }
}

async function rawPut(rows) {
  if (!mem) {
    try {
      await run("readwrite", st => {
        rows.forEach(r => st.put(r));
        return null;
      });
      return;
    } catch {
      mem = [];
    }
  }
  rows.forEach(r => {
    const i = mem.findIndex(x => x.t === r.t);
    if (i < 0) mem.push(r);
    else mem[i] = r;
  });
}

async function rawDelete(keys) {
  if (mem) {
    mem = mem.filter(r => !keys.includes(r.t));
    return;
  }
  await run("readwrite", st => {
    keys.forEach(k => st.delete(k));
    return null;
  });
}

export const storageMode = () => (mem ? "memory" : "device");

export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch {
    return false;
  }
  return false;
}

export async function saveSession(s) {
  const clean = JSON.parse(JSON.stringify(s));
  await rawPut([vaultEnabled() ? { t: clean.t, enc: await encryptObj(clean) } : clean]);
}

export async function allSessions() {
  const out = [];
  for (const r of await rawAll()) {
    if (r.t === 0) continue;
    if (r.enc) {
      if (!unlocked()) continue;
      try {
        out.push(upgrade(await decryptObj(r.enc)));
      } catch {
        continue;
      }
    } else {
      out.push(upgrade(r));
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

export async function clearSessions() {
  const keys = (await rawAll()).map(r => r.t);
  if (keys.length) await rawDelete(keys);
}

export async function loadMeta() {
  const empty = { experiments: [], active: null };
  const r = (await rawAll()).find(x => x.t === 0);
  if (!r) return empty;
  try {
    const m = r.enc ? (unlocked() ? await decryptObj(r.enc) : null) : r;
    return m ? { experiments: m.experiments || [], active: m.active || null } : empty;
  } catch {
    return empty;
  }
}

export async function saveMeta(m) {
  const clean = { t: 0, experiments: m.experiments, active: m.active };
  await rawPut([vaultEnabled() ? { t: 0, enc: await encryptObj(clean) } : clean]);
}

export async function setEncryption(on) {
  const meta = await loadMeta();
  const all = await allSessions();
  await clearSessions();
  await rawPut(await Promise.all(all.map(async s => (on ? { t: s.t, enc: await encryptObj(s) } : s))));
  const clean = { t: 0, experiments: meta.experiments, active: meta.active };
  await rawPut([on ? { t: 0, enc: await encryptObj(clean) } : clean]);
}

export async function pruneOlderThan(days) {
  const cutoff = Date.now() - days * 86400000;
  const old = (await rawAll()).filter(r => r.t !== 0 && r.t < cutoff).map(r => r.t);
  if (old.length) await rawDelete(old);
  return old.length;
}

export async function exportAll() {
  return JSON.stringify({ app: "parkinmotion", version: 1, sessions: await allSessions() }, null, 2);
}

export async function importAll(text) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : data.sessions || [];
  const rows = list.filter(x => x && Number.isFinite(x.t) && typeof x.mrss === "number" && x.mrss >= 0 && x.mrss <= 100);
  for (const r of rows) await saveSession(r);
  return rows.length;
}
