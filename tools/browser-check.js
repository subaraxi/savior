// node tools/browser-check.js — OPTIONAL. Needs Playwright with its Chromium (not part of the
// plain-Node tests). Loads this folder as an unpacked extension in a real Chromium, opens the popup,
// saves made-up files with the real chrome.downloads, then checks the disk and every link.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os");
const ext = path.resolve(process.argv[2] || path.join(__dirname, ".."));
(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "savior-real-"));
  const dl = path.join(work, "Downloads"), prof = path.join(work, "profile");
  fs.mkdirSync(path.join(prof, "Default"), { recursive: true });
  fs.writeFileSync(path.join(prof, "Default", "Preferences"), JSON.stringify({ download: { default_directory: dl, prompt_for_download: false } }));
  const ctx = await chromium.launchPersistentContext(prof, { channel: "chromium", headless: true, acceptDownloads: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  const page = await ctx.newPage();
  const hex = require("crypto").createHash("sha256").update(path.resolve(ext)).digest("hex").slice(0, 32);
  const id = [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Browser.setDownloadBehavior", { behavior: "default" });
  await page.goto(`chrome-extension://${id}/popup.html`);
  const consentShown = await page.isVisible("#consent");
  const mainHidden = !(await page.isVisible("#main"));
  await page.click("#btn-agree");
  const mainShown = await page.isVisible("#main");
  await page.reload();
  const consentRemembered = !(await page.isVisible("#consent")) && (await page.isVisible("#main"));
  const version = await page.textContent("#version");
  const res = await page.evaluate(async () => {
    const lib = window.__saviorChatgpt, S = window.__saviorSaver;
    const saver = S.create({ downloads: chrome.downloads, createUrl: (b) => URL.createObjectURL(b), revokeUrl: (u) => URL.revokeObjectURL(u) });
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    const all = new Uint8Array(256).map((_, i) => i);
    const files = [
      { n: 1, kind: "file", id: "a", name: "Pic One.PNG", image: true, url: "x" },
      { n: 2, kind: "file", id: "b", name: "data.json", url: "x" },
      { n: 3, kind: "file", id: "c", name: "doc.pdf", url: "x" },
      { n: 4, kind: "file", id: "d", name: "notes.txt", url: "x" },
      { n: 5, kind: "file", id: "e", name: "bytes.bin", url: "x" },
    ];
    const bodies = { 1: png, 2: new TextEncoder().encode('{"a":1}'), 3: new TextEncoder().encode("%PDF-1.4 fake"), 4: new TextEncoder().encode("hello"), 5: all };
    let content = "---\nfiles_saved: __SAVED__\nfiles_failed: __FAILED__\n---\n\n## Prompt 1\n\nÉté 日本\n\n";
    for (const f of files) content += `${f.image ? "!" : ""}[${f.name}](savior-file:${f.n})\n\n`;
    const mk = (folder) => ({ ok: true, platform: "chatgpt", filename: "made-up--whole--2026-12-05t10-00-00.md", folder, content, files: files.map((f) => ({ ...f })) });
    const getBytes = async (f) => ({ bytes: bodies[f.n].slice().buffer, type: "" });
    const out1 = mk("made-up--whole--2026-12-05t10-00-00-files");
    const r1 = await S.saveChat({ saver, lib, out: out1, getBytes });
    // Second save with the same names: Chrome must add " (1)" and links must follow.
    const r2 = await S.saveChat({ saver, lib, out: mk("made-up--whole--2026-12-05t10-00-00-files"), getBytes });
    // Bad name must be refused before Chrome.
    const r3 = await saver.saveFile({ platform: "chatgpt", folder: "../evil", name: "x.png", bytes: all.buffer });
    return { r1, r2, r3 };
  });

  // Check the disk.
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(dl, path.join(d, e.name))]);
  const onDisk = fs.existsSync(dl) ? walk(dl).sort() : [];
  const linkReport = [];
  for (const r of [res.r1, res.r2]) {
    const mdPath = r.md.path;
    const md = fs.readFileSync(mdPath, "utf8");
    for (const m of md.matchAll(/\]\(([^)]+)\)/g)) {
      const target = path.join(path.dirname(mdPath), decodeURIComponent(m[1]));
      linkReport.push(`${path.basename(mdPath)} -> ${m[1]} : ${fs.existsSync(target) ? "EXISTS " + fs.statSync(target).size + " bytes" : "MISSING"}`);
    }
    linkReport.push(`${path.basename(mdPath)} counts: ${(md.match(/files_saved: \d+/) || [])[0]}, ${(md.match(/files_failed: \d+/) || [])[0]}, utf8 ok: ${md.includes("Été 日本")}`);
  }
  const bin = path.join(dl, "Savior/chatgpt/made-up--whole--2026-12-05t10-00-00-files/05-bytes.bin");
  const binOk = fs.existsSync(bin) && Buffer.compare(fs.readFileSync(bin), Buffer.from(Array.from({ length: 256 }, (_, i) => i))) === 0;
  console.log(JSON.stringify({ version, consentShown, mainHidden, mainShown, consentRemembered, r3: res.r3, r1md: res.r1.md.success, r2md: res.r2.md.success,
    r1files: res.r1.results, r2files: res.r2.results, binOk }, null, 1));
  console.log("ON DISK (relative to Downloads):\n  " + onDisk.join("\n  "));
  console.log("LINKS:\n  " + linkReport.join("\n  "));
  await ctx.close();
  fs.rmSync(work, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
