# ParkinMotion

A non-diagnostic, privacy-first smartphone tool that looks for subtle changes in typing and tapping rhythm over time, together with a Python pipeline that tests the keystroke-timing component on public clinical data.

Typed characters are never recorded, stored or transmitted. Only timing vectors and daily summary scores stay on the device.

## Overview

ParkinMotion is an installable web app (PWA) that runs entirely in the browser with no backend. A short guided check-in captures keystroke dwell and flight times, two-hand tapping, touchscreen spiral tracing and hold-still motion-sensor readings. The app converts these into scale-free timing features and compares each check-in against the user's own baseline, so the signal is change within a person rather than a comparison against a population.

A companion Python pipeline evaluates the keystroke-timing features on the PhysioNet typing dataset, fits scoring calibration from that data, and measures test-retest reliability on volunteer exports.

ParkinMotion is not a medical device and does not diagnose, screen for or treat any condition.

## Key Features

### Privacy and security

- No typed content is recorded. Only timing vectors and daily summary scores are kept.
- Fully on-device storage with no backend and no transmission of personal data.
- Optional on-device AES-GCM encryption with a passphrase, and encrypted backups.
- Raw touch and motion data are discarded after each check-in.
- Configurable auto-delete retention.
- Strict Content-Security-Policy.
- Live privacy self-test and privacy proof panel.

### Check-in tasks

- Guided five-step check-in with Quick and Full lengths.
- Typing task measuring dwell, flight, variability and left-right matched asymmetry.
- Two-hand tapping task with tap-recoil measurement.
- Spiral tracing task for touchscreen tremor and accuracy.
- Hold-still task with frequency spectrum analysis, including the 4-6 Hz band.
- Lateral concordance across typing and tapping.
- Session-quality and pause-based session validity checks.
- Practice first check-in excluded from the baseline.

### Personal baseline and trend tracking

- Per-user baseline with context tags (state and typing style), each with its own baseline.
- EWMA drift tracker for detecting sustained change.
- Multivariate personal pattern model learned on-device.
- Score range from keystroke resampling and a personal normal-wobble estimate.
- Personal N-of-1 experiments.
- Adaptive trend chart, calendar heatmap and rhythm fingerprint radar with plain-language score explanations.

### Results and reporting

- Plain-language result summary with a suggested next step.
- Expandable result details and a completeness nudge.
- Clinician summary page.
- Savable share card.
- Hear-your-rhythm audio replay with left-right stereo.
- Model card and evidence ladder describing what the data supports.
- Data export and backup, with a backup reminder.

### Usability and accessibility

- Installable PWA with install-to-home-screen prompt and offline support.
- Dark mode and accessibility-focused design system.
- Optional read-aloud (English).
- First-run How it works page, friendly empty states and an interactive demo with adjustable simulated scenarios.
- New-phone guard, storage fallback, error toasts and a low-sensor-rate safeguard.

### Validation pipeline

- Downloads and parses the PhysioNet keystroke dataset.
- Feature ablation showing which features matter.
- ROC analysis, summary report and cross-cohort evaluation.
- Generates the calibration file the app uses to replace placeholder thresholds and weights with fitted values.
- Test-retest reliability analysis using ICC(2,1) with bootstrap confidence intervals, plus within-person versus between-person variance.
- Parity test that keeps JavaScript and Python metric implementations identical.
- Unit tests, Playwright end-to-end tests and a CI workflow.