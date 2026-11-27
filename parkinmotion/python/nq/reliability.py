import argparse
import json
from pathlib import Path

import numpy as np

METRICS = ["mrss", "cvDwell", "cvFlight", "asymDwell", "asymFlight", "dwellMedian"]


def icc21(m):
    n, k = m.shape
    gm = m.mean()
    ssr = k * ((m.mean(1) - gm) ** 2).sum()
    ssc = n * ((m.mean(0) - gm) ** 2).sum()
    sse = ((m - gm) ** 2).sum() - ssr - ssc
    msr, msc, mse = ssr / (n - 1), ssc / (k - 1), sse / ((n - 1) * (k - 1))
    return float((msr - mse) / (msr + (k - 1) * mse + k * (msc - mse) / n))


def load(folder):
    people = {}
    for p in sorted(Path(folder).glob("*.json")):
        d = json.loads(p.read_text())
        rows = d["sessions"] if isinstance(d, dict) else d
        people[p.stem] = sorted([r for r in rows if r.get("valid")], key=lambda r: r["t"])
    return people


def analyse(people, k_cap=7, boots=1000):
    k = min(k_cap, min(len(v) for v in people.values()))
    if k < 2 or len(people) < 3:
        raise SystemExit("Need at least 3 people with 2 or more valid sessions each.")
    rng = np.random.default_rng(0)
    out = {}
    for m in METRICS:
        mat = np.array([[r.get(m) if r.get(m) is not None else np.nan for r in v[:k]] for v in people.values()], float)
        if np.isnan(mat).any():
            continue
        vals = [icc21(mat[rng.integers(0, len(mat), len(mat))]) for _ in range(boots)]
        vals = [v for v in vals if np.isfinite(v)]
        within = float(np.mean(np.std(mat, axis=1, ddof=1)))
        between = float(np.std(mat.mean(1), ddof=1))
        out[m] = {"icc": icc21(mat), "ci": [float(x) for x in np.percentile(vals, [2.5, 97.5])], "within_sd": within, "between_sd": between}
    return k, out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--exports", required=True)
    ap.add_argument("--out", default="results")
    a = ap.parse_args()
    k, res = analyse(load(a.exports))
    Path(a.out).mkdir(parents=True, exist_ok=True)
    lines = [f"Sessions per person used: {k}", "", "| Metric | ICC(2,1) (95% CI) | Within-person SD | Between-person SD |", "|---|---|---|---|"]
    for m, r in res.items():
        lines.append(f"| {m} | {r['icc']:.2f} ({r['ci'][0]:.2f}-{r['ci'][1]:.2f}) | {r['within_sd']:.2f} | {r['between_sd']:.2f} |")
    (Path(a.out) / "reliability.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))
