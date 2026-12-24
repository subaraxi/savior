// node test/build-test.js — builds the store .zip into a temp folder and checks
// it: only the extension files are inside (no tests, no bridge, no CLAUDE.md,
// no store/ texts), every file the manifest or popup names is there, and the
// packed code has no remote code and no local bridge address. Exit 1 on failure.
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { execFileSync } = require("child_process");

let fail = 0;
function check(name, ok, detail) {
  if (!ok) fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : "\n     " + detail}`);
}

// Read every entry of a zip file (stored or deflated) using its central directory.
function readZip(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad central directory");
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen);
    const lnlen = buf.readUInt16LE(local + 26), lxlen = buf.readUInt16LE(local + 28);
    const data = buf.subarray(local + 30 + lnlen + lxlen, local + 30 + lnlen + lxlen + csize);
    out.set(name, method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data));
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

const root = path.join(__dirname, "..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "savior-build-test-"));
try {
  const zipPath = path.join(tmp, "savior.zip");
  execFileSync(process.execPath, [path.join(root, "tools", "build-store-zip.js"), zipPath], { stdio: "pipe" });
  const z = readZip(fs.readFileSync(zipPath));
  const names = [...z.keys()].sort();

  const want = ["extractor.js", "icons/icon128.png", "icons/icon16.png", "icons/icon32.png",
    "icons/icon48.png", "manifest.json", "popup.html", "popup.js", "saver.js"];
  check("zip holds exactly the extension files", JSON.stringify(names) === JSON.stringify(want), names.join(", "));
  for (const bad of [/^test\//, /bridge/, /CLAUDE\.md/, /^store\//, /^tools\//, /\.git/, /\.md$/, /-files\//])
    check(`zip has nothing matching ${bad}`, !names.some((n) => bad.test(n)), names.join(", "));

  for (const n of names)
    check(`${n} is byte-for-byte the repo file`, Buffer.compare(z.get(n), fs.readFileSync(path.join(root, n))) === 0, n);

  const m = JSON.parse(z.get("manifest.json").toString("utf8"));
  check("manifest_version 3", m.manifest_version === 3, String(m.manifest_version));
  check("version is set (x.y.z)", /^\d+\.\d+\.\d+$/.test(m.version || ""), m.version);
  check("name at most 75 chars", m.name && m.name.length <= 75, m.name);
  check("description at most 132 chars", m.description && m.description.length <= 132, String(m.description && m.description.length));
  check("permissions are only activeTab, scripting, downloads",
    JSON.stringify([...m.permissions].sort()) === JSON.stringify(["activeTab", "downloads", "scripting"]), JSON.stringify(m.permissions));
  check("no host permissions (activeTab is enough)", !m.host_permissions, JSON.stringify(m.host_permissions));
  check("no optional permissions, no content scripts, no background", !m.optional_permissions && !m.optional_host_permissions && !m.content_scripts && !m.background, JSON.stringify(Object.keys(m)));

  // Every file the manifest names is in the zip, and icons have the right size.
  const pngSize = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (const [size, file] of Object.entries(m.icons || {})) {
    const b = z.get(file);
    check(`icon ${size} is a ${size}x${size} PNG`, b && b.subarray(1, 4).toString() === "PNG" && pngSize(b).join("x") === `${size}x${size}`, file);
  }
  check("16, 32, 48 and 128 icons", JSON.stringify(Object.keys(m.icons || {})) === JSON.stringify(["16", "32", "48", "128"]), JSON.stringify(m.icons));
  check("popup file is in the zip", z.has(m.action.default_popup), m.action.default_popup);
  const html = z.get("popup.html").toString("utf8");
  const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((x) => x[1]);
  check("popup loads only scripts from the zip", scripts.length === 2 && scripts.every((s) => z.has(s)), scripts.join(", "));

  // No remote code, no bridge, no analytics.
  const code = names.filter((n) => /\.(js|html|json)$/.test(n)).map((n) => [n, z.get(n).toString("utf8")]);
  for (const [n, t] of code) {
    check(`${n}: no eval / new Function / string timers`, !/\beval\s*\(|new\s+Function\s*\(|set(Timeout|Interval)\s*\(\s*["'`]/.test(t), n);
    check(`${n}: no script from the web`, !/<script[^>]+src="(https?:)?\/\//i.test(t) && !/import\s*\(\s*["'`]https?:/.test(t), n);
    check(`${n}: no local bridge address`, !/127\.0\.0\.1|localhost|38471/.test(t), n);
    check(`${n}: no ChatGPT private API, no login token`, !/backend-api|api\/auth\/session|accessToken|Authorization|oaiusercontent|__saviorChatgpt/i.test(t), n);
    check(`${n}: no analytics`, !/google-analytics|googletagmanager|gtag\(|mixpanel|segment\.io|sentry/i.test(t), n);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(fail ? `\n${fail} FAILED` : "\nall passed");
process.exit(fail ? 1 : 0);
