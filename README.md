# ParkinMotion

A non-diagnostic, privacy-first smartphone tool that looks for subtle changes in typing rhythm, plus the Python pipeline that tests the keystroke-timing part of it on public clinical data.

Typed characters are never recorded, stored or transmitted. Only timing vectors and daily summary scores stay on the device.

## Layout

- `web/` installable web app (PWA), static files, no backend
- `python/` PhysioNet benchmark, calibration, reliability analysis, JS parity test
- `docs/claims.md` wording that the evidence supports
- `.github/workflows/pages.yml` deploys `web/` to GitHub Pages

## Run the web app locally (PowerShell)

```powershell
cd web
python -m http.server 8000
```

Open http://localhost:8000 on the computer. Motion sensors on a phone require HTTPS, so test sensors on a deployed copy.

## Deploy for free

GitHub Pages: push the repository, then Settings, Pages, Source: GitHub Actions. The workflow in `.github/workflows/pages.yml` publishes the `web` folder.

Vercel or Cloudflare Pages: set the root directory to `web`, framework preset none, no build command.

## Validate on PhysioNet (PowerShell)

```powershell
cd python
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m nq.fetch --out data
python -m nq.benchmark --data data --out results --write-calibration ..\web\calibration.json
```

Outputs in `python/results/`: `ablation.md` (which features matter), `report.md` (table for your slides), `roc.png`, `summary.json`, `features.csv`. The command also writes `web/calibration.json`, which the app loads to replace placeholder scoring thresholds and weights with values fitted on the data.

If the download step fails, get the dataset from https://physionet.org/content/nqmitcsxpd/1.0.0/ and unzip it into `python/data`.

The benchmark prints progress for each model and normally finishes in about a minute. Press Ctrl+C only if nothing prints for several minutes.

Without data, test the pipeline on synthetic files. Synthetic effects are exaggerated, so results from this are plumbing checks only.

```powershell
python -m nq.synth --out data_synth
python -m nq.benchmark --data data_synth --out results_synth
```

## Reliability study with volunteers

Each volunteer uses the app on several days and taps Export. Save each export as a separate file named by participant code in `python/exports/`, for example `P01.json`. Then:

```powershell
python -m nq.reliability --exports exports --out results
```

This reports ICC(2,1) with bootstrap confidence intervals, and within-person versus between-person spread, which is the evidence for the personal-baseline design. Obtain informed consent, use participant codes rather than names, and state that the tool is not diagnostic.

## Keep the JS and Python metrics identical

Requires Node.js.

```powershell
python tests\parity.py
```

## What the benchmark can and cannot show

PhysioNet data come from physical laptop keyboards. The benchmark can test dwell, flight, variability and left-right matched asymmetry. It cannot test touchscreen behaviour, tap-recoil, tremor or the correction metric as implemented in the app. The calibration therefore fits only four scale-free timing features and leaves recoil, tremor and correction weights as labelled placeholders.

With 85 subjects, report confidence intervals, and prefer the cross-cohort columns (train on one cohort, test on the other) over pooled cross-validation.

## Added in rounds 2 and 3

Two-hand tapping task, context tags (state and typing style) with separate baselines and an EWMA drift tracker, session-quality line, demo history, and a privacy proof panel. Planned next: spiral and writing task, free-typing mode, clinician summary page, dual-task mode.

Round 9: personal pattern model (multivariate, learned on-device), practice first check-in excluded from the baseline, new-phone guard, encrypted backups, model card, live tap counter, and fixes to calendar shape, date wrapping and radar labels. Browser tests: tests/e2e.cjs and tests/e2e-flows.cjs (need Playwright).

Round 8: Quick and Full check-in lengths, sticky header and single-line tabs, adaptive trend chart scale, cleaner result with expandable details and a completeness nudge, typing progress bar, install-to-home-screen prompt, optional read-aloud (English), friendlier empty states, and a real-browser end-to-end test (tests/e2e.cjs, needs Playwright).

Round 7: visual refresh (gradients, animated hero, count-up score ring, calendar heatmap), Hear your rhythm audio replay with left-right stereo, hold-still frequency spectrum with the 4-6 Hz band, and a savable share card.

Round 6: plain-language How it works page shown on first run, In plain words result summary with next step, score range from keystroke resampling, personal normal-wobble estimate, and an interactive Judge demo with adjustable simulated scenarios.

Round 5: lateral concordance across typing and tapping, rhythm fingerprint radar with plain-language score explanations, personal N-of-1 experiments, evidence ladder, and a live privacy self-test.

Round 4: spiral tracing task (touchscreen tremor and accuracy), clinician summary page, pause-based session validity, schema versioning, low-sensor-rate safeguard, backup reminder.

Round 3: guided five-step check-in with bottom navigation, new design system with dark mode and accessibility work, optional on-device AES-GCM encryption with a passphrase, auto-delete retention, raw touch and motion data discarded after each check-in, strict Content-Security-Policy (meta tag plus `web/_headers` and `web/vercel.json`), storage fallback and error toasts, Python unit tests, and a CI workflow.

## After regenerating calibration.json

The service worker caches files. Change the cache name in `web/sw.js` (for example from `parkinmotion-v12` to `parkinmotion-v13`) before redeploying, so installed copies pick up the new calibration.

## If the benchmark stops with "Timing features could not be computed"

Run the inspector and send the full output. It prints the raw first lines of real data files, how they were parsed, and the features computed from them.

```powershell
cd .\python
.\.venv\Scripts\Activate.ps1
python -m nq.inspect --data data
```
