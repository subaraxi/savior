// node test/saver-test.js — checks the store save path (saver.js): the .md and
// its -files/ folder are saved with chrome.downloads under Savior/<platform>/,
// with the same name rules as the old bridge, and every link in the saved .md
// opens a real saved file. chrome.downloads is a fake that acts like Chrome:
// paths are relative to the Downloads folder, a name clash gets " (1)", a
// download ends later with onChanged. All data here is made up. Exit 1 on failure.
global.window = {};
require("../chatgpt.js");
require("../saver.js");
const lib = window.__saviorChatgpt;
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
  const blobs = new Map(), revoked = new Set(), calls = [], items = new Map(), listeners = new Set();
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
  };
  const env = {
    downloads,
    createUrl: (blob) => { const u = `blob:fake/${nextUrl++}`; blobs.set(u, blob); return u; },
    revokeUrl: (u) => revoked.add(u),
  };
  return { env, disk, calls, revoked, blobs, listeners };
}

(async () => {
  // ---- the .md file ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const text = "---\ntitle: \"Été — 日本\"\n---\n\n## Prompt 1\n\nhello\n";
    const r = await saver.saveMd({ platform: "chatgpt", filename: "a--whole--x.md", content: text });
    const want = "Savior/chatgpt/a--whole--x.md";
    check(".md saved under Savior/<platform>/", r.success && b.disk.has(want), JSON.stringify(r));
    check(".md bytes are the UTF-8 text, unchanged", b.disk.has(want) && b.disk.get(want).toString("utf8") === text, String(b.disk.get(want)));
    check(".md result gives the real path", r.path === `${DL}/${want}`, r.path);
    const c = b.calls[0] || {};
    check(".md: no Save As box, never overwrite", c.saveAs === false && c.conflictAction === "uniquify", JSON.stringify(c));
    check(".md: blob URL freed after the download", b.revoked.has(c.url), JSON.stringify([...b.revoked]));
    check("no listener left behind", b.listeners.size === 0, String(b.listeners.size));
  }

  // ---- bad .md input: refused before anything reaches chrome.downloads ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const ok = { platform: "chatgpt", filename: "a.md", content: "x" };
    for (const [name, bad] of [
      ["bad platform", { ...ok, platform: "evil" }], ["name with /", { ...ok, filename: "a/b.md" }],
      ["name with ..", { ...ok, filename: "..a.md" }], ["name = ../x.md", { ...ok, filename: "../x.md" }],
      ["upper case name", { ...ok, filename: "A.md" }], ["not .md", { ...ok, filename: "a.exe" }],
      ["empty content", { ...ok, content: "  \n" }], ["content not text", { ...ok, content: 5 }],
    ]) {
      const r = await saver.saveMd(bad);
      check(`.md refuses ${name}`, r.success === false && typeof r.error === "string", JSON.stringify(r));
    }
    check("nothing was downloaded for bad input", b.calls.length === 0, JSON.stringify(b.calls));
  }

  // ---- one binary file ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const bytes = new Uint8Array(Array.from({ length: 256 }, (_, i) => i)).buffer;
    const r = await saver.saveFile({ platform: "chatgpt", folder: "a--whole--x-files", name: "01-pic.png", bytes });
    const want = "Savior/chatgpt/a--whole--x-files/01-pic.png";
    check("file saved in <platform>/<folder>/", r.success && b.disk.has(want), JSON.stringify(r));
    check("file: every byte value unchanged", b.disk.has(want) && Buffer.compare(b.disk.get(want), Buffer.from(bytes)) === 0, "bytes differ");
    check("file: result name is the real name", r.name === "01-pic.png", JSON.stringify(r));
    check("file: no Save As box, never overwrite", (b.calls[0] || {}).saveAs === false && (b.calls[0] || {}).conflictAction === "uniquify", JSON.stringify(b.calls[0]));
    check("file: blob URL freed", b.calls.length > 0 && b.revoked.has(b.calls[0].url), "");
  }

  // ---- bad file input ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const one = new Uint8Array([1]).buffer;
    const q = { platform: "chatgpt", folder: "a--whole--x-files", name: "01-pic.png", bytes: one };
    for (const [name, bad] of [
      ["name with ..", { ...q, name: "..%2fevil" }], ["name with /", { ...q, name: "a/b.png" }],
      ["name = ..", { ...q, name: ".." }], ["folder with /", { ...q, folder: "../x" }],
      ["upper case name", { ...q, name: "A.png" }], ["bad platform", { ...q, platform: "evil" }],
      ["missing name", { ...q, name: undefined }], ["empty bytes", { ...q, bytes: new ArrayBuffer(0) }],
      ["no bytes", { ...q, bytes: null }],
    ]) {
      const r = await saver.saveFile(bad);
      check(`file refuses ${name}`, r.success === false && typeof r.error === "string", JSON.stringify(r));
    }
    check("nothing was downloaded for bad files", b.calls.length === 0, JSON.stringify(b.calls));
  }

  // ---- name clash: Chrome adds " (1)"; the result must name the real file ----
  {
    const b = fakeBrowser({ disk: { "Savior/chatgpt/f-files/01-pic.png": "old" } });
    const saver = S.create(b.env);
    const r = await saver.saveFile({ platform: "chatgpt", folder: "f-files", name: "01-pic.png", bytes: new Uint8Array([9]).buffer });
    check("clash: old file kept", b.disk.get("Savior/chatgpt/f-files/01-pic.png").toString() === "old", "");
    check("clash: result gives the new real name", r.success && r.name === "01-pic (1).png" && b.disk.has("Savior/chatgpt/f-files/01-pic (1).png"), JSON.stringify(r));
    const md = lib.finalize("![p](savior-file:1)\n", "f-files", [{ n: 1, name: r.name }]);
    const link = (md.match(/\]\(([^)]+)\)/) || [])[1] || "";
    check("clash: the link has no raw space or ( )", !/[ ()]/.test(link), link);
    check("clash: the link opens the new file", b.disk.has(path.join("Savior/chatgpt", decodeURIComponent(link))), link);
  }

  // ---- a download that fails part way ----
  {
    const b = fakeBrowser({ interruptOn: (o) => o.filename.endsWith("02-doc.pdf") });
    const saver = S.create(b.env);
    const r = await saver.saveFile({ platform: "chatgpt", folder: "f-files", name: "02-doc.pdf", bytes: new Uint8Array([1]).buffer });
    check("interrupted: error says why", r.success === false && /FILE_NO_SPACE/.test(r.error), JSON.stringify(r));
    check("interrupted: blob URL freed", b.calls.length > 0 && b.revoked.has(b.calls[0].url), "");
    check("interrupted: no listener left behind", b.listeners.size === 0, String(b.listeners.size));
  }

  // ---- Chrome refuses to start the download ----
  {
    const b = fakeBrowser({ throwOn: () => true });
    const saver = S.create(b.env);
    const r = await saver.saveFile({ platform: "chatgpt", folder: "f-files", name: "03-a.txt", bytes: new Uint8Array([1]).buffer });
    check("download() throws: error, no crash", r.success === false && /Invalid filename/.test(r.error), JSON.stringify(r));
    check("download() throws: blob URL freed", b.revoked.size === 1, String(b.revoked.size));
  }

  // ---- the download ends before download() returns its id ----
  {
    const b = fakeBrowser({ instant: true });
    const saver = S.create(b.env);
    const r = await Promise.race([
      saver.saveFile({ platform: "claude", folder: "f-files", name: "01-a.txt", bytes: new Uint8Array([1]).buffer }),
      new Promise((res) => setTimeout(() => res({ timeout: true }), 1000)),
    ]);
    check("fast finish is not missed", r.success === true && r.name === "01-a.txt", JSON.stringify(r));
  }

  // ---- the download ended but no event came: search() must still see it ----
  {
    const b = fakeBrowser({ silent: true });
    const saver = S.create({ ...b.env, timeoutMs: 2000 });
    const r = await saver.saveFile({ platform: "qwen", folder: "f-files", name: "01-a.txt", bytes: new Uint8Array([1]).buffer });
    check("finish without an event is still seen", r.success === true && r.name === "01-a.txt", JSON.stringify(r));
  }

  // ---- another extension or the user put the file somewhere else ----
  {
    const b = fakeBrowser({ moveTo: (rel) => "Other/" + rel.split("/").pop() });
    const saver = S.create(b.env);
    const r = await saver.saveFile({ platform: "chatgpt", folder: "f-files", name: "01-a.png", bytes: new Uint8Array([1]).buffer });
    check("moved file: reported as an error (its link would break)", r.success === false && /unexpected place/.test(r.error), JSON.stringify(r));
    const m = await saver.saveMd({ platform: "chatgpt", filename: "a.md", content: "x" });
    check("moved .md: reported as an error, with the real path", m.success === false && m.error.includes(`${DL}/Other/a.md`), JSON.stringify(m));
  }

  // ---- a download that never ends: give up after the time limit ----
  {
    const b = fakeBrowser();
    b.env.downloads.download = async () => 77; // started, but never finishes
    b.env.downloads.search = async () => [{ id: 77, state: "in_progress", filename: "" }];
    const saver = S.create({ ...b.env, timeoutMs: 50 });
    const r = await saver.saveFile({ platform: "chatgpt", folder: "f-files", name: "01-a.png", bytes: new Uint8Array([1]).buffer });
    check("stuck download: error after the time limit", r.success === false && /did not finish/.test(r.error), JSON.stringify(r));
  }

  // ---- the whole chat, end to end: every link in the saved .md opens a file ----
  {
    const node = (id, parent, message) => ({ id, parent, children: [], message });
    const msg = (id, role, content, extra = {}) => ({ id, author: { role }, content, recipient: "all", metadata: {}, ...extra });
    const conv = {
      title: "Made-up test chat",
      current_node: "n4",
      mapping: {
        root: node("root", null, null),
        n1: node("n1", "root", msg("m1", "user",
          { content_type: "multimodal_text", parts: [{ content_type: "image_asset_pointer", asset_pointer: "file-service://file-A" }, "see these"] },
          { metadata: { attachments: [
            { id: "file-A", name: "Pic One.PNG", mime_type: "image/png" },
            { id: "file-B", name: "notes.txt", mime_type: "text/plain" },
            { id: "file-C", name: "data.json", mime_type: "application/json" },
            { id: "file-D", name: "broken.pdf", mime_type: "application/pdf" },
          ] } })),
        n2: node("n2", "n1", msg("m2", "assistant", { content_type: "text", parts: ["Made [the report](sandbox:/mnt/data/report.pdf)."] })),
        n3: node("n3", "n2", msg("m3", "user", { content_type: "text", parts: ["thanks"] })),
        n4: node("n4", "n3", msg("m4", "assistant", { content_type: "text", parts: ["You are welcome."] })),
      },
    };
    const out = { ok: true, platform: "chatgpt", ...lib.render(conv, "whole", { url: "https://chatgpt.com/c/made-up", now: new Date("2026-12-01T09:00:00Z") }) };
    for (const f of out.files) f.url = f.id === "file-D" ? "" : `https://example.invalid/${f.n}`;
    out.files.find((f) => f.id === "file-D").error = "no download address: HTTP 404";
    // A file from an earlier save in the same second already sits there.
    const b = fakeBrowser({ disk: { [`Savior/chatgpt/${out.folder}/01-pic-one.png`]: "older" } });
    const saver = S.create(b.env);
    const content = (f) => `content of file ${f.n}`;
    const steps = [];
    const r = await S.saveChat({ saver, lib, out, getBytes: async (f) => ({ bytes: new TextEncoder().encode(content(f)).buffer, type: "" }),
                                 progress: (i, n) => steps.push(`${i}/${n}`) });
    check("chat: .md saved", r.md.success && b.disk.has(`Savior/chatgpt/${out.filename}`), JSON.stringify(r.md));
    check("chat: 4 saved, 1 failed", r.results.filter((x) => x.name).length === 4 && r.results.filter((x) => !x.name).length === 1, JSON.stringify(r.results));
    check("chat: progress for each file", steps.join(",") === "1/5,2/5,3/5,4/5,5/5", steps.join(","));
    const md = b.disk.get(`Savior/chatgpt/${out.filename}`).toString("utf8");
    const links = [...md.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
    const fileLinks = links.filter((l) => !l.startsWith("#"));
    check("chat: 4 file links", fileLinks.length === 4, JSON.stringify(links));
    for (const l of fileLinks) {
      const onDisk = path.join("Savior/chatgpt", decodeURIComponent(l));
      const n = Number((l.match(/\/(\d+)-/) || [])[1]);
      check(`chat: link ${l} opens the right file`, b.disk.has(onDisk) && b.disk.get(onDisk).toString() === content({ n }), onDisk);
    }
    check("chat: the failed file is listed, not linked", links.includes("#file-not-saved-4") && md.includes("## Files not saved") && md.includes("HTTP 404"), md);
    check("chat: counts in the front matter", md.includes("files_saved: 4\n") && md.includes("files_failed: 1\n"), md.slice(0, 500));
    check("chat: no leftover tokens", !md.includes("savior-file:") && !md.includes("__SAVED__"), md);
    check("chat: older file untouched", b.disk.get(`Savior/chatgpt/${out.folder}/01-pic-one.png`).toString() === "older", "");
  }

  // ---- a site without files (Gemini, Claude, Qwen): only the .md ----
  {
    const b = fakeBrowser();
    const saver = S.create(b.env);
    const out = { ok: true, platform: "gemini", filename: "x--whole--y.md", content: "## Prompt 1\n\nhi\n" };
    const r = await S.saveChat({ saver, lib, out, getBytes: async () => { throw new Error("must not be called"); } });
    check("no files: only the .md is saved", r.md.success && b.calls.length === 1 && b.disk.get("Savior/gemini/x--whole--y.md").toString() === out.content, JSON.stringify(r));
  }

  finished = true;
  console.log(fail ? `\n${fail} FAILED` : "\nall passed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
