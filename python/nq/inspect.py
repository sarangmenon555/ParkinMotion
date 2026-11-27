import argparse
from pathlib import Path

import pandas as pd

from .data import COHORTS
from .features import events_from_frame, read_file, summarize_events


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data")
    ap.add_argument("--features")
    a = ap.parse_args()
    root = Path(a.data)
    for name in COHORTS:
        gts = list(root.rglob(f"GT_DataPD_MIT-{name}.csv"))
        print(f"\n{name}: ground-truth files found: {[str(g) for g in gts]}")
        if not gts:
            continue
        gt = pd.read_csv(gts[0])
        print("  ground-truth columns:", list(gt.columns))
        print(gt.head(2).to_string())
        folder = gts[0].parent
        files = sorted(p for p in folder.rglob("*.csv") if not p.name.startswith("GT_"))
        print(f"  data files found: {len(files)}")
        for p in files[:3]:
            with open(p, "r", encoding="utf-8-sig", errors="replace") as fh:
                raw = [fh.readline() for _ in range(3)]
            df = read_file(p)
            events, corrections = events_from_frame(df)
            s = summarize_events(events, corrections)
            print(f"  file {p.name}")
            print("    first raw lines:", raw)
            print("    parsed rows:", len(df), "median hold (s):", None if df.empty else round(float(df['hold'].median()), 4))
            print("    events:", len(events), "valid keys:", s["n"], "cvDwell:", s["cvDwell"], "cvFlight:", s["cvFlight"], "asymDwell:", s["asymDwell"], "asymFlight:", s["asymFlight"])
    if a.features and Path(a.features).exists():
        f = pd.read_csv(a.features)
        print("\nFeature table:", f.shape)
        print(f.describe(include="all").T[["count", "mean"]].to_string())


if __name__ == "__main__":
    main()
