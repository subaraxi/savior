// node test/saver-test.js — checks the store save path (saver.js): the chat is
// saved as one .md with chrome.downloads under Savior/<platform>/, with the same
// name rules as the old bridge, never overwriting. chrome.downloads is a fake
// that acts like Chrome: paths are relative to the Downloads folder, a name
// clash gets " (1)", a download ends later with onChanged. All data here is
// made up. Exit 1 on failure.
global.window = {};
require("../saver.js");
const S = window.__saviorSaver;
const path = require("path").posix;

let fail = 0, finished = false;
// A promise that never ends lets node stop early with exit code 0: count that as a failure.
process.on("exit", (code) => {
  if (!finished && code === 0) { console.log("\nFAIL the test stopped before the end (a save never finished?)"); process.exitCode = 1; }
});
function check(name, ok, detail) {
  if (!ok) fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : "\n     " + detail}`);
}

const DL = "/fake/Downloads";

// A fake browser: chrome.downloads + blob URLs + a fake disk (path -> Buffer).
function fakeBrowser(opts = {}) {
  const disk = new Map(Object.entries(opts.disk || {}).map(([k, v]) => [k, Buffer.from(v)]));
  const blobs = new Map(), revoked = new Set(), calls = [], items = new Map(), listeners = new Set(), namers = new Set();
  let nextUrl = 1, nextId = 1;
  const fire = (delta) => { for (const f of [...listeners]) f(delta); };
  const downloads = {
    async download(o) {
      calls.push(o);
      if (opts.throwOn && opts.throwOn(o)) throw new Error("Invalid filename");
      const blob = blobs.get(o.url);
      if (!blob || revoked.has(o.url)) throw new Error("bad url");
      if (typeof o.filename !== "string" || o.filename.startsWith("/") || o.filename.split("/").includes(".."))
        throw new Error("Invalid filename");
      let rel = opts.moveTo ? opts.moveTo(o.filename) : o.filename;
      // Like Chrome with another extension's onDeterminingFilename listener that
      // calls suggest() with no name: the name asked for is lost and a blob
      // download gets a random id as its name, unless a listener suggests one.
      if (opts.otherNamer) {
        let suggested = null;
        for (const f of [...namers]) f({ id: nextId, url: o.url, filename: `${DL}/00000000-guid.md`, byExtensionId: "savior-id" },
                                      (sug) => { if (sug && sug.filename) suggested = sug; });
        rel = suggested ? suggested.filename : "00000000-guid.md";
      }
      if (disk.has(rel) && o.conflictAction === "uniquify") {
        const ext = path.extname(rel), stem = rel.slice(0, rel.length - ext.length);
        let i = 1;
        while (disk.has(`${stem} (${i})${ext}`)) i++;
        rel = `${stem} (${i})${ext}`;
      }
      const id = nextId++;
      const item = { id, filename: `${DL}/${rel}`, state: "in_progress" };
      items.set(id, item);
      const bytes = Buffer.from(await blob.arrayBuffer());
      const finish = () => {
        if (opts.interruptOn && opts.interruptOn(o)) {
          item.state = "interrupted"; item.error = "FILE_NO_SPACE";
          fire({ id, state: { previous: "in_progress", current: "interrupted" }, error: { current: "FILE_NO_SPACE" } });
          return;
        }
        disk.set(rel, bytes);
        item.state = "complete";
        fire({ id, state: { previous: "in_progress", current: "complete" } });
      };
      if (opts.silent) { disk.set(rel, bytes); item.state = "complete"; } // finished, but no onChanged event
      else if (opts.instant) finish(); else setTimeout(finish, 1);
      return id;
    },
    async search(q) { const it = items.get(q.id); return it ? [{ ...it }] : []; },
    onChanged: { addListener: (f) => listeners.add(f), removeListener: (f) => listeners.delete(f) },
    onDeterminingFilename: { addListener: (f) => namers.add(f), removeListener: (f) => namers.delete(f) },
  };
  const env = {
    downloads,
    createUrl: (blob) => { const u = `blob:fake/${nextUrl++}`; blobs.set(u, blob); return u; },
    revokeUrl: (u) => revoked.add(u),
  };
  return { env, disk, calls, revoked, listeners, namers };
}

const md = (filename = "a--whole--x.md", platform = "chatgpt", content = "## Prompt 1\n\nhi\n") => ({ platform, filename, content });

(async () => {
  // ---- the .md file ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const text = "---\ntitle: \"Été — 日本\"\n---\n\n## Prompt 1\n\nhello\n";
    const r = await saver.saveMd(md("a--whole--x.md", "chatgpt", text));
    const want = "Savior/chatgpt/a--whole--x.md";
    check(".md saved under Savior/<platform>/", r.success && b.disk.has(want), JSON.stringify(r));
    check(".md bytes are the UTF-8 text, unchanged", b.disk.has(want) && b.disk.get(want).toString("utf8") === text, String(b.disk.get(want)));
    check(".md result gives the real path", r.path === `${DL}/${want}`, r.path);
    const c = b.calls[0] || {};
    check(".md: no Save As box, never overwrite", c.saveAs === false && c.conflictAction === "uniquify", JSON.stringify(c));
    check(".md: blob URL freed after the download", b.calls.length > 0 && b.revoked.has(c.url), JSON.stringify([...b.revoked]));
    check("no listener left behind", b.listeners.size === 0, String(b.listeners.size));
  }

  // ---- each platform gets its own folder ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    for (const p of ["gemini", "chatgpt", "claude", "qwen"]) await saver.saveMd(md("x.md", p));
    const got = [...b.disk.keys()].sort().join(",");
    check("4 platforms, 4 folders", got === "Savior/chatgpt/x.md,Savior/claude/x.md,Savior/gemini/x.md,Savior/qwen/x.md", got);
  }

  // ---- bad input: refused before anything reaches chrome.downloads ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const ok = md("a.md");
    for (const [name, bad] of [
      ["bad platform", { ...ok, platform: "evil" }], ["name with /", { ...ok, filename: "a/b.md" }],
      ["name with ..", { ...ok, filename: "..a.md" }], ["name = ../x.md", { ...ok, filename: "../x.md" }],
      ["upper case name", { ...ok, filename: "A.md" }], ["not .md", { ...ok, filename: "a.exe" }],
      ["missing name", { ...ok, filename: undefined }],
      ["empty content", { ...ok, content: "  \n" }], ["content not text", { ...ok, content: 5 }],
    ]) {
      const r = await saver.saveMd(bad);
      check(`refuses ${name}`, r.success === false && typeof r.error === "string", JSON.stringify(r));
    }
    check("nothing was downloaded for bad input", b.calls.length === 0, JSON.stringify(b.calls));
  }

  // ---- name clash: Chrome adds " (1)"; the old file stays, the result names the new one ----
  {
    const b = fakeBrowser({ disk: { "Savior/chatgpt/a.md": "old" } });
    const saver = S.create(b.env);
    const r = await saver.saveMd(md("a.md"));
    check("clash: old file kept", b.disk.get("Savior/chatgpt/a.md").toString() === "old", "");
    check("clash: result gives the new real path", r.success && r.path === `${DL}/Savior/chatgpt/a (1).md` && b.disk.has("Savior/chatgpt/a (1).md"), JSON.stringify(r));
  }

  // ---- a download that fails part way ----
  {
    const b = fakeBrowser({ interruptOn: () => true });
    const saver = S.create(b.env);
    const r = await saver.saveMd(md());
    check("interrupted: error says why", r.success === false && /FILE_NO_SPACE/.test(r.error), JSON.stringify(r));
    check("interrupted: blob URL freed", b.calls.length > 0 && b.revoked.has(b.calls[0].url), "");
    check("interrupted: no listener left behind", b.listeners.size === 0, String(b.listeners.size));
  }

  // ---- Chrome refuses to start the download ----
  {
    const b = fakeBrowser({ throwOn: () => true });
    const saver = S.create(b.env);
    const r = await saver.saveMd(md());
    check("download() throws: error, no crash", r.success === false && /Invalid filename/.test(r.error), JSON.stringify(r));
    check("download() throws: blob URL freed", b.revoked.size === 1, String(b.revoked.size));
  }

  // ---- the download ends before download() returns its id ----
  {
    const b = fakeBrowser({ instant: true });
    const saver = S.create(b.env);
    const r = await Promise.race([
      saver.saveMd(md("a.md", "claude")),
      new Promise((res) => setTimeout(() => res({ timeout: true }), 1000)),
    ]);
    check("fast finish is not missed", r.success === true, JSON.stringify(r));
  }

  // ---- the download ended but no event came: search() must still see it ----
  {
    const b = fakeBrowser({ silent: true });
    const saver = S.create({ ...b.env, timeoutMs: 2000 });
    const r = await saver.saveMd(md("a.md", "qwen"));
    check("finish without an event is still seen", r.success === true, JSON.stringify(r));
  }

  // ---- another extension listens to onDeterminingFilename (seen in Brave on
  //      2026-12-09: the file was saved as Downloads/<random id>.md) ----
  {
    const b = fakeBrowser({ otherNamer: true });
    const saver = S.create(b.env);
    const r = await saver.saveMd(md("x--whole--y.md", "gemini"));
    check("other extension's namer: still saved as Savior/<platform>/<name>.md",
      r.success && b.disk.has("Savior/gemini/x--whole--y.md") && !b.disk.has("00000000-guid.md"), JSON.stringify(r));
    check("other extension's namer: our name listener removed after", b.namers.size === 0, String(b.namers.size));
    // Only our own download gets our name; any other download is left alone.
    let other = "not called";
    const saver2 = S.create({ ...b.env, downloads: { ...b.env.downloads, download: async (o) => {
      for (const f of [...b.namers]) f({ id: 999, url: "https://example.invalid/other.pdf", filename: "other.pdf" }, (sug) => { other = sug === undefined ? "no name" : JSON.stringify(sug); });
      return b.env.downloads.download(o);
    } } });
    await saver2.saveMd(md("z.md", "gemini"));
    check("other downloads: Savior suggests no name for them", other === "no name", other);
  }

  // ---- another extension or the user put the file somewhere else ----
  {
    const b = fakeBrowser({ moveTo: (rel) => "Other/" + rel.split("/").pop() });
    const saver = S.create(b.env);
    const r = await saver.saveMd(md("a.md"));
    check("moved .md: reported as an error, with the real path", r.success === false && r.error.includes(`${DL}/Other/a.md`), JSON.stringify(r));
  }

  // ---- the other extension was installed after Savior: Chrome lets it win
  //      (seen in real Chromium on 2026-12-09). The file is on disk, but under
  //      a random name. Say that plainly and say how to fix it. ----
  {
    const b = fakeBrowser({ moveTo: () => "00000000-guid.md" });
    const saver = S.create(b.env);
    const r = await saver.saveMd(md("a.md"));
    check("renamed by a newer extension: marked as saved in the wrong place",
      r.success === false && r.misplaced === true && r.path === `${DL}/00000000-guid.md`, JSON.stringify(r));
    check("renamed by a newer extension: message says why and how to fix",
      /another extension/i.test(r.error) && /remove Savior and load it again/.test(r.error), r.error);
  }

  // ---- a download that never ends: give up after the time limit ----
  {
    const b = fakeBrowser();
    b.env.downloads.download = async () => 77; // started, but never finishes
    b.env.downloads.search = async () => [{ id: 77, state: "in_progress", filename: "" }];
    const saver = S.create({ ...b.env, timeoutMs: 50 });
    const r = await saver.saveMd(md());
    check("stuck download: error after the time limit", r.success === false && /did not finish/.test(r.error), JSON.stringify(r));
  }

  // ---- saveChat: a result of the page reader becomes one .md ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const out = { ok: true, platform: "gemini", filename: "x--whole--y.md", content: "## Prompt 1\n\nhi\n\n## Answer 1\n\nhello\n" };
    const r = await S.saveChat({ saver, out });
    check("saveChat: one .md, same text", r.md.success && b.calls.length === 1 && b.disk.get("Savior/gemini/x--whole--y.md").toString() === out.content, JSON.stringify(r));
  }

  // ---- the popup's "Saved ..." line (owner saw "Saved 10 of 5 prompts / 5 answers"
  //      on 2026-12-09: 10 was prompts + answers together) ----
  {
    const say = (mode, counts) => typeof S.describe === "function" ? S.describe(mode, counts) : "(no describe)";
    const whole = say("whole", { prompts: 5, answers: 5, saved: 10 });
    check("message, whole chat: 5 prompts and 5 answers", whole === "Saved the whole chat: 5 prompts and 5 answers", whole);
    const pr = say("prompts", { prompts: 5, answers: 5, saved: 5 });
    check("message, prompts only", pr === "Saved your 5 prompts (no answers)", pr);
    const last = say("last", { prompts: 5, answers: 5, saved: 1 });
    // No number here: a long chat keeps only its last part on the page, so "5 of 5" can be false.
    check("message, last prompt", last === "Saved your last prompt", last);
    const one = say("whole", { prompts: 1, answers: 1, saved: 2 });
    check("message, singular", one === "Saved the whole chat: 1 prompt and 1 answer", one);
    const diag = say("diagnose", { prompts: 5, answers: 5, saved: 10 });
    check("message, diagnose", diag === "Saved the diagnose file", diag);
  }

  finished = true;
  console.log(fail ? `\n${fail} FAILED` : "\nall passed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
