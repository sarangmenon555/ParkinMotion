const enc = new TextEncoder();
const dec = new TextDecoder();
let key = null;

const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function derive(pass, salt) {
  const m = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, m, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export const vaultEnabled = () => {
  try {
    return localStorage.getItem("vault") !== null;
  } catch {
    return false;
  }
};

export const unlocked = () => key !== null;

export async function encryptObj(o) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(o)));
  return { iv: b64(iv), ct: b64(ct) };
}

export async function decryptObj(r) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(r.iv) }, key, unb64(r.ct));
  return JSON.parse(dec.decode(pt));
}

export async function createVault(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(pass, salt);
  const check = await encryptObj({ ok: 1 });
  localStorage.setItem("vault", JSON.stringify({ salt: b64(salt), check }));
}

export async function unlock(pass) {
  try {
    const v = JSON.parse(localStorage.getItem("vault"));
    key = await derive(pass, unb64(v.salt));
    await decryptObj(v.check);
    return true;
  } catch {
    key = null;
    return false;
  }
}

export async function sealText(text, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await derive(pass, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(text));
  return JSON.stringify({ app: "parkinmotion", encrypted: true, v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
}

export async function openText(json, pass) {
  const o = JSON.parse(json);
  const k = await derive(pass, unb64(o.salt));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv) }, k, unb64(o.ct));
  return dec.decode(pt);
}

export function removeVault() {
  key = null;
  try {
    localStorage.removeItem("vault");
  } catch {
    return;
  }
}
