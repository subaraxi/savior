// node test/stitch-test.js — checks how snapshots are joined. Exit 1 on any failure.
global.window = {};
require("../extractor.js");
const stitch = window.__saviorStitch;
const u = (t) => ({ role: "user", text: t }), a = (t) => ({ role: "assistant", text: t });

const cases = [
  ["overlap of 2", [u(1), a(1), u(2), a(2)], [u(2), a(2), u(3), a(3)], [1, 1, 2, 2, 3, 3], 0],
  ["no new part (page did not move)", [u(1), a(1), u(2)], [a(1), u(2)], [1, 1, 2], 0],
  ["same prompt twice, different answers", [u("ok"), a("x")], [a("x"), u("ok"), a("y")], ["ok", "x", "ok", "y"], 0],
  ["jump with no overlap = 1 gap", [u(1), a(1)], [u(5), a(5)], [1, 1, 5, 5], 1],
  ["first snapshot into empty list", [], [u(1), a(1)], [1, 1], 0],
];

let fail = 0;
for (const [name, M, S, want, wantGaps] of cases) {
  const gaps = stitch(M, S);
  const got = M.map((m) => String(m.text));
  const ok = JSON.stringify(got) === JSON.stringify(want.map(String)) && gaps === wantGaps;
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  got ${JSON.stringify(got)} gaps=${gaps}`}`);
}
console.log(`${cases.length - fail} passed, ${fail} failed`);
if (fail) process.exit(1);

// ---- joining by turn id (Gemini) ----
const U = (id, t) => ({ role: "user", text: t, id: id + ":user" });
const idCases = [
  // Real shape from 2026-11-05: the first look lacked the "Layer 3" turn (L),
  // the next look had it between C and D. By text this made a gap and a double copy.
  ["turn missing from first look lands in place", [U("a", "A"), U("b", "B"), U("c", "C"), U("d", "D")],
   [U("b", "B"), U("c", "C"), U("l", "L"), U("d", "D"), U("e", "E")], ["A", "B", "C", "L", "D", "E"], 0],
  ["new turns before the first shared one", [U("c", "C"), U("d", "D")], [U("a", "A"), U("b", "B"), U("c", "C")], ["A", "B", "C", "D"], 0],
  ["text drawn longer later is kept", [U("a", "par")], [U("a", "partly drawn")], ["partly drawn"], 0],
  ["same text, different turns, both kept", [U("a", "ok")], [U("a", "ok"), U("b", "ok")], ["ok", "ok"], 0],
  ["no shared id = 1 gap", [U("a", "A")], [U("x", "X")], ["A", "X"], 1],
];
let idFail = 0;
for (const [name, M, S, want, wantGaps] of idCases) {
  const gaps = stitch(M, S);
  const got = M.map((m) => m.text);
  const ok = JSON.stringify(got) === JSON.stringify(want) && gaps === wantGaps;
  if (!ok) idFail++;
  console.log(`${ok ? "PASS" : "FAIL"}  [id] ${name}${ok ? "" : `  got ${JSON.stringify(got)} gaps=${gaps}`}`);
}
console.log(`${idCases.length - idFail} passed, ${idFail} failed (id)`);
if (idFail) process.exit(1);
