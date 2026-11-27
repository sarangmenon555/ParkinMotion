import math

import numpy as np
import pandas as pd

from nq.calibrate import fit_calibration
from nq.features import _asym, _cv, _slope, events_from_frame, summarize_events, zone_of
from nq.reliability import icc21


def frame(rows):
    return pd.DataFrame(rows, columns=["key", "hold", "release", "press"])


def test_cv():
    assert math.isclose(_cv([1, 2, 3]), 0.5)


def test_slope():
    assert math.isclose(_slope([1, 2, 3, 4]), 1.0)


def test_asymmetry_needs_enough_samples():
    assert math.isnan(_asym([1, 2], [1, 2]))


def test_asymmetry_value():
    assert math.isclose(_asym([100] * 5, [120] * 5), 20 / 110 * 100)


def test_zones():
    assert zone_of("a") == "L" and zone_of("p") == "R" and zone_of("space") is None


def test_rapid_correction_detected():
    ev, co = events_from_frame(frame([["a", 0.08, 1.08, 1.0], ["BackSpace", 0.08, 1.4, 1.32]]))
    assert len(ev) == 1 and len(co) == 1 and co[0]["zone"] == "L"


def test_slow_backspace_not_counted():
    ev, co = events_from_frame(frame([["a", 0.08, 1.08, 1.0], ["BackSpace", 0.08, 1.8, 1.72]]))
    assert len(co) == 0


def test_summary_marks_short_sessions_invalid():
    ev = [{"zone": "L", "dwell": 90.0, "flight": 150.0, "trans": "LL", "recoil": None}] * 5
    assert not summarize_events(ev, [])["valid"]


def test_icc_perfect_agreement():
    assert math.isclose(icc21(np.array([[1.0, 1.0, 1.0], [2.0, 2.0, 2.0], [3.0, 3.0, 3.0]])), 1.0)


def test_calibration_direction_and_weights():
    rng = np.random.default_rng(0)
    y = np.array([0] * 30 + [1] * 30)
    df = pd.DataFrame({"gt": y, "cvDwell": np.r_[rng.normal(0.2, 0.02, 30), rng.normal(0.3, 0.02, 30)],
                       "cvFlight": rng.normal(1, 0.1, 60), "asymDwell": rng.normal(10, 2, 60), "asymFlight": rng.normal(10, 2, 60)})
    ref, w = fit_calibration(df)
    assert ref["cvDwell"]["bad"] > ref["cvDwell"]["good"]
    assert w["cvDwell"] > 0


def test_many_pauses_invalidate_session():
    ev = [{"zone": "L" if i % 2 else "R", "dwell": 90.0, "flight": 1800.0, "trans": "LR", "recoil": None} for i in range(40)]
    assert not summarize_events(ev, [])["valid"]


def test_reader_handles_line_endings_bom_trailing_commas_and_milliseconds(tmp_path):
    from nq.features import file_features, read_file

    rows = ["a,0.0800,1.0800,1.0000", "d,0.0900,2.1000,2.0100", "space,0.0850,3.2000,3.1150", "k,0.0900,4.2900,4.2000", "j,0.0800,5.3800,5.3000"] * 8
    variants = {
        "crlf": "\r\n".join(rows) + "\r\n",
        "bom": "\ufeff" + "\n".join(rows) + "\n",
        "trailing": ",\n".join(rows) + ",\n",
        "header": "key,hold,release,press\n" + "\n".join(rows) + "\n",
    }
    for name, text in variants.items():
        p = tmp_path / f"{name}.csv"
        p.write_bytes(text.encode("utf-8"))
        assert len(read_file(p)) == len(rows), name
    ms_rows = []
    for r in rows:
        k, h, rel, pr = r.split(",")
        ms_rows.append(f"{k},{float(h) * 1000},{float(rel) * 1000},{float(pr) * 1000}")
    p = tmp_path / "ms.csv"
    p.write_text("\n".join(ms_rows) + "\n")
    assert abs(read_file(p)["hold"].median() - 0.085) < 1e-6
    base = tmp_path / "base.csv"
    base.write_text("\n".join(rows) + "\n")
    assert file_features(p)["n"] == file_features(base)["n"] > 0


def test_reader_handles_quoted_keys_and_corrupt_first_row(tmp_path):
    from nq.features import events_from_frame, file_features, read_file

    lines = ['"e",1401114972.0134,0.0652,-1401114971.9481']
    t = 1.0
    for i in range(60):
        key = ["a", "k", "space", "s", "j"][i % 5]
        hold = 0.08 + (i % 4) * 0.01
        lines.append(f'"{key}",{hold:.4f},{t + hold:.4f},{t:.4f}')
        t += 0.3
    lines.append('"BackSpace",0.0800,{:.4f},{:.4f}'.format(t + 0.08 - 0.2, t - 0.2))
    p = tmp_path / "real_like.csv"
    p.write_text("\n".join(lines) + "\n")
    df = read_file(p)
    assert len(df) == 61
    assert df["key"].iloc[0] == "a"
    ev, co = events_from_frame(df)
    assert any(e["zone"] == "L" for e in ev) and any(e["zone"] == "R" for e in ev)
    f = file_features(p)
    assert f["n"] >= 40 and 0 < f["cvDwell"] < 1


def test_fast_auc_matches_scikit_learn_including_ties():
    from sklearn.metrics import roc_auc_score

    from nq.stats import fast_auc

    rng = np.random.default_rng(1)
    for _ in range(20):
        y = rng.integers(0, 2, 60)
        s = np.round(rng.normal(size=60) + y * 0.5, 1)
        assert math.isclose(fast_auc(y, s), roc_auc_score(y, s), abs_tol=1e-12)
    assert math.isnan(fast_auc(np.ones(5), np.arange(5)))


def test_calibration_ignores_features_without_signal_or_in_the_wrong_direction():
    rng = np.random.default_rng(2)
    y = np.array([0] * 40 + [1] * 40)
    df = pd.DataFrame({
        "gt": y,
        "cvDwell": np.r_[rng.normal(0.2, 0.03, 40), rng.normal(0.32, 0.03, 40)],
        "cvFlight": np.r_[rng.normal(1.2, 0.1, 40), rng.normal(0.9, 0.1, 40)],
        "asymDwell": rng.normal(10, 3, 80),
        "asymFlight": rng.normal(12, 3, 80),
    })
    ref, w = fit_calibration(df)
    assert set(ref) == {"cvDwell"}
    assert w["cvDwell"] > 0 and w["cvFlight"] == 0 and w["asymDwell"] == 0 and w["asymFlight"] == 0
