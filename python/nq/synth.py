import argparse
from pathlib import Path

import numpy as np

from .config import LEFT


def make_file(path, is_pd, rng):
    n = int(rng.integers(500, 900))
    base = 0.085 + (0.008 if is_pd else 0.0)
    cv = 0.16 + (0.05 if is_pd else 0.0)
    t = 0.5
    rows = []
    alphabet = list("abcdefghijklmnopqrstuvwxyz")
    for _ in range(n):
        r = rng.random()
        key = "space" if r < 0.17 else "BackSpace" if r < 0.2 else str(rng.choice(alphabet))
        hold = max(0.03, rng.normal(base, base * cv))
        if is_pd and key in LEFT:
            hold += 0.012
        t += float(rng.lognormal(-1.4, 0.7))
        rows.append(f'"{key}",{hold:.4f},{t + hold:.4f},{t:.4f}')
    rows.insert(0, '"e",1401114972.0134,0.0652,-1401114971.9481')
    path.write_text("\n".join(rows) + "\n")


def make(out, seed=0):
    rng = np.random.default_rng(seed)
    for name, n_sub, visits in (("CS1PD", 31, 2), ("CS2PD", 54, 1)):
        root = Path(out) / f"MIT-{name}"
        data = root / f"data_MIT-{name}"
        data.mkdir(parents=True, exist_ok=True)
        lines = ["pID,gt,updrs108,afTap,sTap,nqScore,typingSpeed," + ",".join(f"file_{i + 1}" for i in range(visits))]
        for i in range(n_sub):
            is_pd = rng.random() < 0.5
            files = []
            for v in range(visits):
                fn = f"{1400000000 + i * 10 + v}.{i:03d}_00{v + 1}_014.csv"
                make_file(data / fn, is_pd, rng)
                files.append(fn)
            lines.append(f"{i:03d},{is_pd},0,0,0,{rng.normal(0.4 + 0.1 * is_pd, 0.2):.3f},{rng.normal(250, 40):.1f}," + ",".join(files))
        (root / f"GT_DataPD_MIT-{name}.csv").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data_synth")
    make(ap.parse_args().out)
