// node test/harvest-test.js — checks the whole reading path (window.__saviorExtract)
// on a small fake page: cleaning, scrolling, joining, file name, diagnose file.
// The fake page has only the few DOM calls extractor.js uses, and a fake clock, so
// the test is fast. All text here is made up. Exit 1 on failure.
let clock = Date.parse("2026-01-01T00:00:00Z");
Date.now = () => clock;
const ticks = []; // functions run each time the fake clock moves
global.setTimeout = (f, ms) => { setImmediate(() => { clock += ms || 0; for (const t of [...ticks]) t(); f(); }); return 0; };

class El {
  constructor(sel, text = "", kids = [], attrs = {}) {
    Object.assign(this, { sel, own: text, kids, attrs, tagName: "DIV", parentElement: null, scrolled: 0 });
    for (const k of kids) k.parentElement = this;
  }
  get innerText() { return [this.own, ...this.kids.map((k) => k.innerText)].filter(Boolean).join("\n\n"); }
  get id() { return this.attrs.id || ""; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  get classList() { return []; }
  all() { return this.kids.flatMap((k) => [k, ...k.all()]); }
  querySelectorAll(list) { const s = list.split(","); return this.all().filter((e) => s.includes(e.sel) || list === "*"); }
  querySelector(list) { return this.querySelectorAll(list)[0] || null; }
  contains(o) { for (let e = o; e; e = e.parentElement) if (e === this) return true; return false; }
  closest(s) { for (let e = this; e; e = e.parentElement) if (e.sel === s) return e; return null; }
  compareDocumentPosition(o) { const a = root.all(); return a.indexOf(o) > a.indexOf(this) ? 4 : 2; }
  getClientRects() { return [1]; }
  scrollIntoView() { box.scrolled++; if (box.onWalk) box.onWalk(box.scrolled); }
}
let root, box;
function page(host, title, kids) {
  box = new El("box", "", kids);
  Object.assign(box, { scrollHeight: 5000, clientHeight: 500, scrollTop: 0 });
  root = new El("root", "", [box]);
  ticks.length = 0;
  global.document = { title, documentElement: root, scrollingElement: root,
    querySelector: (s) => root.querySelector(s), querySelectorAll: (s) => root.querySelectorAll(s) };
  global.location = { hostname: host, href: `https://${host}/c/made-up-chat-id`, origin: `https://${host}` };
}
global.Node = { DOCUMENT_POSITION_FOLLOWING: 4 };
global.getComputedStyle = () => ({ overflowY: "auto", overflowAnchor: "auto" });
global.window = {};
const load = () => { delete require.cache[require.resolve("../extractor.js")]; require("../extractor.js"); return window.__saviorExtract; };
const extract = load();

const U = '[data-message-author-role="user"]', A = '[data-message-author-role="assistant"]';
const gpt = (...kids) => page("chatgpt.com", "Made-up chat", kids);
const turn = (id, p, a) => new El(".conversation-container[id]", "", [new El("user-query", p), new El("model-response", a)], { id });
const parts = (md) => md.split(/^## (?:Prompt|Answer) \d+\n\n/m).slice(1).map((s) => s.trim());

let fail = 0, finished = false;
process.on("exit", (code) => { if (!finished && code === 0) { console.log("FAIL the test stopped before the end"); process.exitCode = 1; } });
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
}

(async () => {
  // 1. The Gemini "preview" clean-up must not touch other sites or answers.
  gpt(new El(U, "no\nno"), new El(A, "yes\nyes"));
  let r = await extract("whole");
  check("ChatGPT: the same line twice is kept twice", parts(r.content), ["no\nno", "yes\nyes"]);
  page("gemini.google.com", "x - Google Gemini", [turn("t1", "You said\nhi\n\nhi", "Gemini said\nyes\nyes")]);
  r = await extract("whole");
  check("Gemini: preview removed from the prompt, answer untouched", parts(r.content), ["hi", "yes\nyes"]);

  // 2. An answer that is still being written while Savior reads.
  const live = new El(A, "one");
  gpt(new El(U, "p1"), new El(A, "a1"), new El(U, "p2"), live);
  box.onWalk = (n) => { if (n <= 3) live.own += " more"; };
  r = await extract("whole");
  check("answer still being written: nothing is saved twice", parts(r.content), ["p1", "a1", "p2", "one more more more"]);
  check("answer still being written: no false gap", r.counts.gaps, 0);
  const late = turn("t2", "p2", "start");
  page("gemini.google.com", "x - Google Gemini", [turn("t1", "p1", "a1"), late]);
  let t = 0;
  box.onWalk = () => { if (!t) { t = clock; ticks.push(() => { late.kids[1].own = "start" + ".".repeat(Math.min(20, Math.floor((clock - t) / 400))); }); } };
  r = await extract("whole");
  check("Gemini: waits for the end of an answer being written", parts(r.content)[3], "start" + ".".repeat(20));

  // 3. The page shows no messages part way: say so, never "0 gaps".
  gpt(new El(U, "p1"), new El(A, "a1"));
  box.onWalk = () => { box.kids = []; };
  r = await extract("whole");
  check("page goes empty part way: warns about a gap", [r.ok, r.counts.gaps > 0], [true, true]);
  gpt(new El(U, "p1"), new El(A, "a1"));
  const kept = [...box.kids, new El(U, "p2")]; let gone = 0; // comes back with one more message
  box.onWalk = () => { if (!gone) { gone = clock; box.kids = []; ticks.push(() => { if (clock - gone > 5000) box.kids = kept; }); } };
  r = await extract("whole");
  check("page empty for 5 s, then back: all read, no gap", [parts(r.content), r.counts.gaps], [["p1", "a1", "p2"], 0]);
  gpt(new El(U, "p0"));
  let n = 0;
  ticks.push(() => { box.kids[0].own = `p${n++}`; }); // the top never stops changing
  box.onWalk = () => { ticks.length = 0; };
  r = await extract("whole");
  check("top of the chat never found: warns about a gap", r.counts.gaps > 0, true);

  // 4. One message made of two text blocks.
  gpt(new El(U, "p1"), new El(A, "", [new El(".markdown", "part one"), new El("x", "a button"), new El(".markdown", "part two")]));
  r = await extract("whole");
  check("an answer with two text blocks keeps both", parts(r.content), ["p1", "part one\n\npart two"]);

  // 5. The popup was closed and opened again: the first run must stop.
  gpt(new El(U, "p1"), new El(A, "a1"));
  const first = extract("whole").then(() => "finished", (e) => e.message);
  const second = load()("whole"); // the popup injects extractor.js again each time
  check("a second save stops the first one", await first, "Stopped: a newer Savior run started on this page.");
  check("the second save still works", (await second).ok, true);

  // 6. File names.
  const name = async (title) => { gpt(new El(U, "p")); document.title = title; return (await extract("prompts")).filename.replace(/--prompts--.*$/, ""); };
  check("accents: Été à Tanger -> ete-a-tanger", await name("Été à Tanger"), "ete-a-tanger");
  check("a cut name does not end in -", await name("a".repeat(79) + " b"), "a".repeat(79));

  // 7. The diagnose file is made to be shared: no chat text, no chat address.
  page("gemini.google.com", "Secret title - Google Gemini", [turn("feedbeef", "SECRETPROMPT", "SECRETANSWER")]);
  box.kids[0].kids[0].attrs = { "aria-label": "SECRETLABEL", class: "query-class" };
  r = await extract("diagnose");
  check("diagnose: no chat text, title, id or address", r.content.match(/secret\w*|feedb\w*|made-up-chat-id/gi), null);
  check("diagnose: still says how the page is built", [/query-class/, /aria-label/, /walked \d+ screens/].map((x) => x.test(r.content)), [true, true, true]);

  finished = true;
  console.log(fail ? `\n${fail} FAILED` : "\nall passed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
