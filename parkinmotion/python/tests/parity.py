import json
import math
import random
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from nq.features import summarize_events

KEYS = ["n", "dwellMedian", "flightMedian", "cvDwell", "cvFlight", "asymDwell", "asymFlight", "recoil", "recoilN", "corrRate", "corrL", "corrR", "mrss", "valid", "pauseRate"]


def synth(seed):
    rnd = random.Random(seed)
    events = []
    last = None
    for i in range(120):
        zone = rnd.choice(["L", "R", None])
        events.append({
            "zone": zone,
            "dwell": rnd.uniform(10, 1100),
            "flight": None if i == 0 else rnd.uniform(-50, 2300),
            "trans": None if (i == 0 or not zone or not last) else last + zone,
            "recoil": rnd.uniform(0.5, 3.0) - i * 0.005 if zone and rnd.random() < 0.8 else None,
        })
        last = zone
    corrections = [{"zone": rnd.choice(["L", "R"])} for _ in range(rnd.randint(0, 8))]
    return {"events": events, "corrections": corrections, "tremor": rnd.choice([None, 0.2])}


def same(a, b):
    if a is None or (isinstance(a, float) and math.isnan(a)):
        return b is None or (isinstance(b, float) and math.isnan(b))
    if isinstance(a, bool) or isinstance(b, bool):
        return a == b
    return b is not None and math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)


def main():
    script = str(Path(__file__).with_name("parity.mjs"))
    bad = 0
    for seed in range(20):
        case = synth(seed)
        py = summarize_events(case["events"], case["corrections"], case["tremor"])
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
            json.dump(case, fh)
        js = json.loads(subprocess.run(["node", script, fh.name], capture_output=True, text=True, check=True).stdout)
        for k in KEYS:
            if not same(py[k], js[k]):
                bad += 1
                print(f"seed {seed} mismatch {k}: python={py[k]} js={js[k]}")
    print("PARITY OK" if not bad else f"{bad} mismatches")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
