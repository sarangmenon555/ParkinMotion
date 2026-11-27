# PhysioNet benchmark results

Data: neuroQWERTY MIT-CSXPD, 85 people (42 with early Parkinson's, 43 controls), physical laptop keyboards. Cohorts: CS1PD (31 people) and CS2PD (54 people).
Method: subject-level cross-validation (5 folds, 10 repeats), bootstrap 95% intervals, 1000-shuffle permutation test, and training on one cohort with testing on the other.

| Model | CV AUC (95% CI) | Permutation p | CS1PD to CS2PD | CS2PD to CS1PD |
|---|---|---|---|---|
| Typing speed (reported) | 0.54 (0.43-0.68) | n/a | 0.55 (0.39-0.70) | 0.58 (0.37-0.77) |
| neuroQWERTY index (reported) | 0.81 (0.71-0.90) | n/a | 0.77 (0.63-0.88) | 0.92 (0.81-0.99) |
| Scale-free timing (logistic) | 0.76 (0.67-0.86) | 0.001 | 0.78 (0.64-0.90) | 0.75 (0.55-0.91) |
| All timing features (logistic) | 0.80 (0.71-0.90) | 0.001 | 0.78 (0.64-0.89) | 0.88 (0.74-0.97) |
| Calibrated composite, first version | 0.71 (0.60-0.81) | 0.005 | 0.72 (0.57-0.85) | 0.67 (0.46-0.85) |

## Ablation

| Feature | Single-feature AUC (95% CI) | Higher in | CV AUC of scale-free model without it |
|---|---|---|---|
| Key-hold variability | 0.76 (0.65-0.85) | Parkinson | 0.49 |
| Between-key variability | 0.57 (0.44-0.69) | controls | 0.75 |
| Left-right hold asymmetry | 0.53 (0.41-0.66) | Parkinson | 0.73 |
| Left-right flight asymmetry | 0.54 (0.41-0.66) | Parkinson | 0.78 |
| Median hold time | 0.67 (0.56-0.78) | Parkinson | n/a |
| Median flight time | 0.58 (0.45-0.70) | Parkinson | n/a |
| Rapid corrections | 0.51 (0.43-0.60) | controls | n/a |

## What this supports

- Key-hold variability separates early Parkinson's from controls on keyboards (AUC 0.76) and carries nearly all of the scale-free model's performance. Without it the model falls to 0.49.
- Typing speed alone is close to chance (0.54), so the signal is rhythm variability, not speed.
- Performance is comparable to the published neuroQWERTY index (0.81), not better.
- The result held when trained on one cohort and tested on the other.

## What it does not support

- Left-right zone asymmetry showed no group-level signal on keyboards. It is not used in the score.
- Between-key variability showed no clear signal and its direction was opposite to expectation.
- Nothing here validates touchscreen typing, tapping, spiral tracing, tap-recoil or tremor.
- The data compare diagnosed early-stage patients with controls. They say nothing about detection before diagnosis.
- An AUC near 0.76 is not screening-grade. At 1 percent prevalence, 80 percent sensitivity and 80 percent specificity would make about 4 percent of positive results true.
