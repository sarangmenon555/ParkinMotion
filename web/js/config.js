export const LEFT = new Set("qwertasdfgzxcvb");
export const RIGHT = new Set("yuiophjklnm");

export const PROMPTS = [
  "the quick brown fox jumps over the lazy dog near the quiet river bank",
  "pack my box with five dozen liquor jugs while the lazy cat sleeps nearby"
];

export const LIMITS = {
  dwellMin: 20,
  dwellMax: 1000,
  flightMax: 2000,
  correctionMs: 400,
  recoilPre: 15,
  recoilPost: 35,
  minKeys: 25,
  minSide: 5,
  maxPauseRate: 0.4,
  minConcordance: 8,
  sideThreshold: 6,
  minBaseline: 5,
  tremorSeconds: 10,
  tapSeconds: 10,
  ewmaLambda: 0.3
};

export const REFERENCE = {
  cvDwell: { good: 0.2, bad: 0.6 },
  cvFlight: { good: 0.4, bad: 1.2 },
  asymDwell: { good: 5, bad: 35 },
  asymFlight: { good: 8, bad: 50 },
  recoil: { good: 0, bad: -0.6 },
  correction: { good: 2, bad: 15 },
  tremor: { good: 0.12, bad: 0.45 },
  tapCv: { good: 0.1, bad: 0.4 },
  tapSeq: { good: 0, bad: 0.5 },
  tapAsym: { good: 5, bad: 40 },
  spiralErr: { good: 0.03, bad: 0.12 },
  spiralTremor: { good: 0.12, bad: 0.45 },
  spiralCv: { good: 0.4, bad: 1.2 }
};

export const WEIGHTS = {
  cvDwell: 0.2,
  cvFlight: 0.15,
  asymDwell: 0.15,
  asymFlight: 0.1,
  recoil: 0.15,
  correction: 0.1,
  tremor: 0.15,
  tapCv: 0.12,
  tapSeq: 0.1,
  tapAsym: 0.1,
  spiralErr: 0.08,
  spiralTremor: 0.06,
  spiralCv: 0.06
};
