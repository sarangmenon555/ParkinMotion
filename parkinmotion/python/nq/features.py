import re

import numpy as np
import pandas as pd

from .config import LEFT, RIGHT, LIMITS, REFERENCE, WEIGHTS

NAN = float("nan")
FEATURE_TO_PART = {
    "cvDwell": "cvDwell",
    "cvFlight": "cvFlight",
    "asymDwell": "asymDwell",
    "asymFlight": "asymFlight",
    "recoil": "recoil",
    "corrRate": "correction",
    "tremor": "tremor",
}
FEATURE_KEYS = ["n", "dwellMedian", "flightMedian", "cvDwell", "cvFlight", "asymDwell", "asymFlight", "corrRate"]


def zone_of(key):
    k = str(key)
    k = k.lower() if len(k) == 1 else ""
    return "L" if k in LEFT else "R" if k in RIGHT else None


def _finite(v):
    return v is not None and bool(np.isfinite(v))


def _median(a):
    return float(np.median(a)) if len(a) else NAN


def _cv(a):
    return float(np.std(a, ddof=1) / np.mean(a)) if len(a) >= 2 else NAN


def _asym(l, r):
    if len(l) < LIMITS["min_side"] or len(r) < LIMITS["min_side"]:
        return NAN
    a, b = np.median(l), np.median(r)
    return float(abs(a - b) / ((a + b) / 2) * 100)


def _slope(y):
    n = len(y)
    if n < 3:
        return NAN
    x = np.arange(n) - (n - 1) / 2
    y = np.asarray(y, float)
    return float((x * (y - y.mean())).sum() / (x ** 2).sum())


def _part(v, ref):
    if not _finite(v):
        return None
    d = ref["bad"] - ref["good"]
    if d == 0:
        return None
    t = (v - ref["good"]) / d
    return float(100 * (1 - min(1.0, max(0.0, t))))


def merged(reference=None, weights=None):
    return {**REFERENCE, **(reference or {})}, {**WEIGHTS, **(weights or {})}


def parts_from_features(f, reference):
    return {p: _part(f.get(k, NAN), reference[p]) for k, p in FEATURE_TO_PART.items()}


def mrss_from_features(f, reference=None, weights=None):
    ref, w = merged(reference, weights)
    total = 0.0
    wsum = 0.0
    for k, v in parts_from_features(f, ref).items():
        if v is not None and w.get(k, 0) > 0:
            total += w[k] * v
            wsum += w[k]
    return total / wsum if wsum else NAN


def summarize_events(events, corrections, tremor=None, reference=None, weights=None):
    keys = [e for e in events if e["zone"] and e["dwell"] is not None and LIMITS["dwell_min"] <= e["dwell"] <= LIMITS["dwell_max"]]
    dw_l = [e["dwell"] for e in keys if e["zone"] == "L"]
    dw_r = [e["dwell"] for e in keys if e["zone"] == "R"]
    fl = [e for e in keys if e["flight"] is not None and 0 <= e["flight"] <= LIMITS["flight_max"]]
    fl_all = [e["flight"] for e in fl]
    fl_l = [e["flight"] for e in fl if e["trans"] == "LL"]
    fl_r = [e["flight"] for e in fl if e["trans"] == "RR"]
    rc = [e["recoil"] for e in keys if e.get("recoil") is not None and np.isfinite(e["recoil"])]
    recoil = NAN
    if len(rc) >= 10 and np.mean(rc) > 0:
        recoil = _slope(rc) * len(rc) / float(np.mean(rc))
    with_flight = [e for e in keys if e["flight"] is not None and e["flight"] >= 0]
    pause = len([e for e in with_flight if e["flight"] > 1500]) / len(with_flight) if with_flight else NAN
    letters = len([e for e in events if e["zone"]])
    s = {
        "n": len(keys),
        "dwellMedian": _median(dw_l + dw_r),
        "flightMedian": _median(fl_all),
        "cvDwell": _cv(dw_l + dw_r),
        "cvFlight": _cv(fl_all),
        "asymDwell": _asym(dw_l, dw_r),
        "asymFlight": _asym(fl_l, fl_r),
        "recoil": recoil,
        "recoilN": len(rc),
        "corrRate": len(corrections) / letters * 100 if letters else NAN,
        "corrL": len([c for c in corrections if c["zone"] == "L"]),
        "corrR": len([c for c in corrections if c["zone"] == "R"]),
        "tremor": NAN if tremor is None else tremor,
        "pauseRate": pause,
    }
    s["mrss"] = mrss_from_features(s, reference, weights)
    s["valid"] = bool(len(keys) >= LIMITS["min_keys"] and not (pause > LIMITS["max_pause_rate"]) and np.isfinite(s["mrss"]))
    return s


def read_file(path):
    rows = []
    with open(path, "r", encoding="utf-8-sig", errors="replace") as fh:
        for line in fh:
            parts = [p for p in re.split(r"[,\s]+", line.strip()) if p]
            if len(parts) < 4:
                continue
            try:
                rows.append((parts[0].strip("\"'"), float(parts[1]), float(parts[2]), float(parts[3])))
            except ValueError:
                continue
    df = pd.DataFrame(rows, columns=["key", "hold", "release", "press"])
    if df.empty:
        return df
    if (df["release"] - df["press"]).median() < 0:
        df[["release", "press"]] = df[["press", "release"]].values
    if df["hold"].median() > 5:
        df[["hold", "release", "press"]] = df[["hold", "release", "press"]] / 1000.0
    df = df[(df["hold"] > 0) & (df["hold"] <= 10) & (df["press"] >= 0)]
    return df.sort_values("press").reset_index(drop=True)


def events_from_frame(df):
    events = []
    corrections = []
    last_release = None
    last_zone = None
    last_key_zone = None
    for key, hold, release, press in df.itertuples(index=False):
        if key == "BackSpace":
            if last_key_zone and last_release is not None and (press - last_release) * 1000 <= LIMITS["correction_ms"]:
                corrections.append({"zone": last_key_zone})
            last_release = None
            last_zone = None
            last_key_zone = None
            continue
        zone = zone_of(key)
        events.append({
            "zone": zone,
            "dwell": hold * 1000,
            "flight": None if last_release is None else (press - last_release) * 1000,
            "trans": (last_zone + zone) if (last_zone and zone) else None,
            "recoil": None,
        })
        last_release = release
        last_zone = zone
        last_key_zone = zone
    return events, corrections


def file_features(path):
    events, corrections = events_from_frame(read_file(path))
    s = summarize_events(events, corrections)
    return {k: s[k] for k in FEATURE_KEYS}
