import json

import numpy as np

from .config import CAL_FEATURES, WEIGHTS
from .stats import fast_auc


def fit_calibration(df, features=CAL_FEATURES, min_strength=0.05):
    y = df["gt"].values
    reference = {}
    strength = {}
    for f in features:
        x = df[f].values.astype(float)
        m = np.isfinite(x)
        if m.sum() < 10 or len(set(y[m])) < 2:
            continue
        auc = fast_auc(y[m], x[m])
        ctrl = x[m][y[m] == 0]
        pdv = x[m][y[m] == 1]
        direction = 1 if np.median(pdv) >= np.median(ctrl) else -1
        good = float(np.median(ctrl))
        bad = float(np.percentile(pdv, 75 if direction > 0 else 25))
        if abs(bad - good) < 1e-9 or abs(auc - 0.5) < min_strength:
            continue
        reference[f] = {"good": good, "bad": bad}
        strength[f] = abs(auc - 0.5)
    weights = {f: 0.0 for f in features}
    if strength:
        budget = sum(WEIGHTS[f] for f in features)
        total = sum(strength.values())
        for f, s in strength.items():
            weights[f] = budget * s / total
    return reference, weights


def write_calibration(reference, weights, path, n_subjects, auc_note=""):
    payload = {
        "source": "PhysioNet neuroQWERTY MIT-CSXPD",
        "n_subjects": int(n_subjects),
        "note": "Scale-free timing features only, fitted on physical-keyboard typing. Recoil, tremor and correction weights remain placeholders. " + auc_note,
        "reference": reference,
        "weights": weights,
    }
    with open(path, "w") as fh:
        json.dump(payload, fh, indent=2)
