import argparse
import json
import time
import warnings
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_curve
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .calibrate import fit_calibration, write_calibration
from .config import CAL_FEATURES
from .data import load_all
from .stats import boot_ci, fast_auc as auc_of
from .features import mrss_from_features

warnings.filterwarnings("ignore")
ALL_TIMING = ["cvDwell", "cvFlight", "asymDwell", "asymFlight", "dwellMedian", "flightMedian", "corrRate"]


def logistic(feats):
    def fp(tr, te):
        pipe = make_pipeline(SimpleImputer(strategy="median", keep_empty_features=True), StandardScaler(), LogisticRegression(C=0.5, class_weight="balanced", max_iter=1000))
        pipe.fit(tr[feats], tr["gt"])
        return pipe.predict_proba(te[feats])[:, 1]
    return fp


def single(col):
    def fp(tr, te):
        x = tr[col].astype(float)
        med = x.median()
        sign = 1 if auc_of(tr["gt"].values, x.fillna(med).values) >= 0.5 else -1
        return sign * te[col].astype(float).fillna(med).values
    return fp


def composite():
    def fp(tr, te):
        ref, w = fit_calibration(tr)
        out = []
        for _, r in te.iterrows():
            m = mrss_from_features(r.to_dict(), ref, w)
            out.append(100 - m if np.isfinite(m) else 50.0)
        return np.array(out)
    return fp


def cv_oof(df, fp, repeats=10, folds=5, seed=0):
    y = df["gt"].values
    preds = np.zeros((repeats, len(df)))
    aucs = []
    for r in range(repeats):
        for tr, te in StratifiedKFold(folds, shuffle=True, random_state=seed + r).split(df, y):
            preds[r, te] = fp(df.iloc[tr], df.iloc[te])
        aucs.append(auc_of(y, preds[r]))
    return preds.mean(0), float(np.mean(aucs)), float(np.std(aucs))


def perm_p(df, fp, obs, B=100):
    rng = np.random.default_rng(1)
    hits = 0
    for b in range(B):
        d = df.copy()
        d["gt"] = rng.permutation(d["gt"].values)
        hits += cv_oof(d, fp, repeats=1, seed=b)[1] >= obs
    return (1 + hits) / (1 + B)


def cross(df, fp):
    out = {}
    for a, b in (("CS1PD", "CS2PD"), ("CS2PD", "CS1PD")):
        tr, te = df[df.cohort == a], df[df.cohort == b]
        s, y = fp(tr, te), te["gt"].values
        fpr, tpr, thr = roc_curve(tr["gt"].values, fp(tr, tr))
        t = thr[int(np.argmax(tpr - fpr))]
        pred = s >= t
        lo, hi = boot_ci(y, s)
        out[f"{a}->{b}"] = {
            "auc": auc_of(y, s), "ci": [lo, hi],
            "sensitivity": float(pred[y == 1].mean()), "specificity": float((~pred)[y == 0].mean()),
            "n_train": int(len(tr)), "n_test": int(len(te)),
        }
    return out


def ablation(df, repeats):
    y = df["gt"].values
    _, base, _ = cv_oof(df, logistic(CAL_FEATURES), repeats)
    lines = ["| Feature | Single-feature AUC (95% CI) | Higher in | CV AUC of scale-free model without it |", "|---|---|---|---|"]
    for f in ALL_TIMING:
        x = df[f].fillna(df[f].median()).values
        auc = auc_of(y, x)
        sign = 1 if auc >= 0.5 else -1
        lo, hi = boot_ci(y, sign * x)
        without = "n/a"
        if f in CAL_FEATURES:
            without = f"{cv_oof(df, logistic([g for g in CAL_FEATURES if g != f]), repeats)[1]:.2f}"
        lines.append(f"| {f} | {max(auc, 1 - auc):.2f} ({lo:.2f}-{hi:.2f}) | {'Parkinson' if sign > 0 else 'controls'} | {without} |")
    lines.append("")
    lines.append(f"Full scale-free model CV AUC: {base:.2f}. Single-feature AUCs are orientation-free and in-sample.")
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--out", default="results")
    ap.add_argument("--repeats", type=int, default=10)
    ap.add_argument("--perms", type=int, default=100)
    ap.add_argument("--write-calibration")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    df = load_all(a.data)
    df.to_csv(out / "features.csv", index=False)
    y = df["gt"].values
    coverage = {f: int(df[f].notna().sum()) for f in ALL_TIMING}
    print("Subjects with each feature:", coverage)
    if max(coverage[f] for f in CAL_FEATURES) < 0.5 * len(df):
        raise SystemExit("Timing features could not be computed for most subjects. Run: python -m nq.inspect --data " + a.data)
    print(f"{len(df)} subjects, {int(y.sum())} with Parkinson's, {int((1 - y).sum())} controls")

    print("Running the benchmark. This can take a few minutes, please do not interrupt.", flush=True)
    models = {
        "Typing speed (reported)": single("typing_speed"),
        "neuroQWERTY index (reported)": single("nqscore"),
        "Scale-free timing (logistic)": logistic(CAL_FEATURES),
        "All timing features (logistic)": logistic(ALL_TIMING),
        "Calibrated composite (MRSS-style)": composite(),
    }
    results = {}
    fig, ax = plt.subplots(figsize=(5.5, 5.2))
    for name, fp in models.items():
        if name.startswith("Typing") and df["typing_speed"].isna().all():
            continue
        print(f"Running: {name} ...", flush=True)
        t_model = time.time()
        oof, mean_auc, sd = cv_oof(df, fp, a.repeats)
        lo, hi = boot_ci(y, oof)
        p = perm_p(df, fp, mean_auc, a.perms) if "logistic" in name or "composite" in name else None
        results[name] = {"cv_auc": mean_auc, "cv_sd": sd, "ci": [lo, hi], "perm_p": p, "cross_cohort": cross(df, fp)}
        fpr, tpr, _ = roc_curve(y, oof)
        ax.plot(fpr, tpr, label=f"{name} ({mean_auc:.2f})")
        print(f"{name}: CV AUC {mean_auc:.3f} (95% CI {lo:.2f}-{hi:.2f}) [{time.time() - t_model:.0f} s]", flush=True)
    ax.plot([0, 1], [0, 1], "k--", lw=0.8)
    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.legend(fontsize=7, loc="lower right")
    fig.tight_layout()
    fig.savefig(out / "roc.png", dpi=160)

    with open(out / "summary.json", "w") as fh:
        json.dump({"n_subjects": len(df), "n_pd": int(y.sum()), "models": results}, fh, indent=2)

    lines = ["| Model | CV AUC (95% CI) | Permutation p | CS1PD to CS2PD | CS2PD to CS1PD |", "|---|---|---|---|---|"]
    for name, r in results.items():
        c = r["cross_cohort"]
        cell = lambda k: f"{c[k]['auc']:.2f} ({c[k]['ci'][0]:.2f}-{c[k]['ci'][1]:.2f})"
        p = "n/a" if r["perm_p"] is None else f"{r['perm_p']:.3f}"
        lines.append(f"| {name} | {r['cv_auc']:.2f} ({r['ci'][0]:.2f}-{r['ci'][1]:.2f}) | {p} | {cell('CS1PD->CS2PD')} | {cell('CS2PD->CS1PD')} |")
    (out / "report.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))

    print("\nRunning ablation ...", flush=True)
    abl = ablation(df, a.repeats)
    (out / "ablation.md").write_text(abl)
    print(abl)

    if a.write_calibration:
        ref, w = fit_calibration(df)
        note = ""
        comp = results.get("Calibrated composite (MRSS-style)")
        if comp:
            note = f"Composite cross-validated AUC {comp['cv_auc']:.2f}."
        write_calibration(ref, w, a.write_calibration, len(df), note)
        print("Calibration written to", a.write_calibration)


if __name__ == "__main__":
    main()
