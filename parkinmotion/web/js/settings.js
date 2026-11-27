const KEY = "settings";
const DEFAULTS = { senior: false, retention: 0, lastExport: 0, tourSeen: false, voice: false };

export function getSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setSetting(k, v) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...getSettings(), [k]: v }));
  } catch {
    return;
  }
}
