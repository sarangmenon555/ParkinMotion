import { readFileSync } from "node:fs";
import { summarize } from "../../web/js/metrics.js";

const d = JSON.parse(readFileSync(process.argv[2], "utf8"));
const s = summarize(d.events, d.corrections, { tremor: d.tremor, sampleRate: NaN });
delete s.t;
delete s.day;
delete s.parts;
console.log(JSON.stringify(s));
