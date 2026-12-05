// node test/clean-test.js  — checks the Gemini prompt cleanup on shapes seen in
// real exports on 2026-11-05. Exit code 1 if any case fails.
global.window = {};
require("../extractor.js");
const clean = window.__saviorClean;
const LABEL = /^\s*You said\s*/;

const cases = [
  ["short prompt: preview equals full text",
   "You said\nPlease make the table easier to read\n\nPlease make the table easier to read",
   "Please make the table easier to read"],
  ["short prompt, label on the same line",
   "You said is this the full list ?\n\nis this the full list ?",
   "is this the full list ?"],
  ["long prompt: preview cut with …",
   "You said thanks, that is close, but one part is missing. I want it as a small app. and i want the option to exp…\n\nthanks, that is close, but one part is missing. I want it as a small app. and i want the option to export 1 item only 2 the whole list.",
   "thanks, that is close, but one part is missing. I want it as a small app. and i want the option to export 1 item only 2 the whole list."],
  ["no preview at all (inner .query-text used)",
   "add two more examples",
   "add two more examples"],
  ["two paragraphs that differ are both kept",
   "first line\n\nsecond line",
   "first line\n\nsecond line"],
];

let fail = 0;
for (const [name, input, want] of cases) {
  const got = clean(input, LABEL);
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`}`);
}
console.log(`${cases.length - fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
