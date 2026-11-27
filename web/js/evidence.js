export const EVIDENCE = [
  { measure: "Key-hold variability (typing)", level: "Tested on public keyboard data", note: "Alone, AUC 0.76 (95% CI 0.65 to 0.85) on 85 people using physical keyboards. Phone typing is not yet tested." },
  { measure: "Between-key rhythm variability", level: "Tested, no clear signal", note: "AUC 0.57 (0.44 to 0.69) on the same data. Not used in the score." },
  { measure: "Left-right zone asymmetry (typing)", level: "Tested, no signal on keyboards", note: "AUC 0.53 to 0.54, intervals include chance. Not used in the score. Kept only for within-person drift." },
  { measure: "Two-hand alternating tapping", level: "Literature-supported", note: "Smartphone tapping tests appear in published studies. Thresholds here are not validated." },
  { measure: "Hold-still tremor band", level: "Literature-supported", note: "Phone motion sensors have been used in studies. Browser sampling rates vary by device." },
  { measure: "Tap-recoil", level: "Exploratory", note: "Novel proxy for tap force. Depends on grip and sensor rate." },
  { measure: "Spiral tracing", level: "Exploratory", note: "Spiral drawing is used clinically. This touchscreen version and its thresholds are unvalidated." },
  { measure: "Left-right concordance rule", level: "Exploratory", note: "Cross-task agreement rule designed to reduce false alarms. Not yet evaluated." },
  { measure: "Personal experiments", level: "Exploratory", note: "Standard statistics on a few sessions. Shows association, not cause." }
];
