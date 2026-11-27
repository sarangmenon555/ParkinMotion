import numpy as np
from scipy.stats import rankdata


def fast_auc(y, s):
    y = np.asarray(y).astype(int)
    s = np.asarray(s, float)
    m = np.isfinite(s)
    y = y[m]
    s = s[m]
    n1 = int(y.sum())
    n0 = len(y) - n1
    if n1 == 0 or n0 == 0:
        return float("nan")
    r = rankdata(s)
    return float((r[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def boot_ci(y, s, n=2000, seed=0):
    rng = np.random.default_rng(seed)
    y = np.asarray(y)
    s = np.asarray(s, float)
    out = []
    for _ in range(n):
        b = rng.integers(0, len(y), len(y))
        a = fast_auc(y[b], s[b])
        if np.isfinite(a):
            out.append(a)
    return [float(v) for v in np.percentile(out, [2.5, 97.5])]
