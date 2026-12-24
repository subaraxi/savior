// node tools/browser-check.js — OPTIONAL. Needs Playwright with its Chromium (not part of the
// plain-Node tests). Loads this folder as an unpacked extension in a real Chromium, opens the popup,
// saves a made-up chat as .md with the real chrome.downloads, then checks the disk.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os");
const ext = path.resolve(process.argv[2] || path.join(__dirname, ".."));
// Optional 3rd argument: another unpacked extension to load next to Savior
// (for example one that listens to chrome.downloads.onDeterminingFilename).
const other = process.argv[3] ? path.resolve(process.argv[3]) : "";
// Optional 4th argument "savior-first": install Savior BEFORE the other one.
// Then Chrome lets the other extension's name win (seen 2026-12-09).
const order = process.argv[4] === "savior-first" ? [ext, other] : [other, ext];
(async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "savior-real-"));
  const dl = path.join(work, "Downloads"), prof = path.join(work, "profile");
  fs.mkdirSync(path.join(prof, "Default"), { recursive: true });
  fs.writeFileSync(path.join(prof, "Default", "Preferences"), JSON.stringify({ download: { default_directory: dl, prompt_for_download: false } }));
  const ctx = await chromium.launchPersistentContext(prof, { channel: "chromium", headless: true, acceptDownloads: true,
    args: [`--disable-extensions-except=${order.filter(Boolean).join(",")}`, `--load-extension=${order.filter(Boolean).join(",")}`] });
  if (other) await new Promise((r) => setTimeout(r, 1500)); // let its service worker start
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
    const S = window.__saviorSaver;
    const saver = S.create({ downloads: chrome.downloads, createUrl: (b) => URL.createObjectURL(b), revokeUrl: (u) => URL.revokeObjectURL(u) });
    const out = { ok: true, platform: "chatgpt", filename: "made-up--whole--2026-12-05t10-00-00.md",
                  content: "---\ntitle: \"Made-up\"\n---\n\n## Prompt 1\n\nÉté 日本\n\n## Answer 1\n\nhello\n" };
    const r1 = await S.saveChat({ saver, out });
    const r2 = await S.saveChat({ saver, out }); // same name again: Chrome must add " (1)"
    const r3 = await saver.saveMd({ platform: "chatgpt", filename: "../evil.md", content: "x" });
    return { r1, r2, r3, content: out.content };
  });
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(dl, path.join(d, e.name))]);
  const onDisk = fs.existsSync(dl) ? walk(dl).sort() : [];
  const same = (r) => r.md.success && fs.readFileSync(r.md.path, "utf8") === res.content;
  console.log(JSON.stringify({ version, consentShown, mainHidden, mainShown, consentRemembered,
    first: res.r1.md, second: res.r2.md, badName: res.r3, firstTextSame: same(res.r1), secondTextSame: same(res.r2) }, null, 1));
  console.log("ON DISK (relative to Downloads):\n  " + onDisk.join("\n  "));
  await ctx.close();
  fs.rmSync(work, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
