import io
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

from .features import FEATURE_KEYS, file_features

ZIP_URL = "https://physionet.org/content/nqmitcsxpd/get-zip/1.0.0/"
COHORTS = ["CS1PD", "CS2PD"]


def fetch(out):
    import requests
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    r = requests.get(ZIP_URL, timeout=300)
    r.raise_for_status()
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        z.extractall(out)
    return out


def _norm(c):
    return str(c).strip().lower().replace(" ", "_")


def load_cohort(root, name):
    gts = list(Path(root).rglob(f"GT_DataPD_MIT-{name}.csv"))
    if not gts:
        raise FileNotFoundError(f"GT_DataPD_MIT-{name}.csv not found under {root}")
    folder = gts[0].parent
    df = pd.read_csv(gts[0])
    df.columns = [_norm(c) for c in df.columns]
    if "pid" not in df or "gt" not in df:
        raise ValueError(f"Unexpected ground-truth columns: {list(df.columns)}")
    files = {p.name: p for p in folder.rglob("*.csv") if not p.name.startswith("GT_")}
    fcols = [c for c in df.columns if c.startswith("file")]
    speed_col = next((c for c in df.columns if "typing" in c), None)
    rows = []
    for _, r in df.iterrows():
        feats = []
        for c in fcols:
            if pd.isna(r[c]):
                continue
            fn = str(r[c]).strip()
            fn = fn if fn.endswith(".csv") else fn + ".csv"
            if fn in files:
                feats.append(file_features(files[fn]))
        if not feats:
            continue
        row = {
            "pid": f"{name}-{r['pid']}",
            "cohort": name,
            "gt": int(str(r["gt"]).strip().lower() in ("true", "1", "1.0")),
            "nqscore": pd.to_numeric(r.get("nqscore"), errors="coerce"),
            "typing_speed": pd.to_numeric(r[speed_col], errors="coerce") if speed_col else np.nan,
        }
        for k in FEATURE_KEYS:
            vals = np.array([f[k] for f in feats], float)
            if k == "n":
                row[k] = float(np.nansum(vals))
            else:
                row[k] = float(np.nanmean(vals)) if np.isfinite(vals).any() else np.nan
        rows.append(row)
    return pd.DataFrame(rows)


def load_all(root):
    return pd.concat([load_cohort(root, c) for c in COHORTS], ignore_index=True)
