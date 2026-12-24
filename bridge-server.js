// Savior bridge: receives one Markdown file from the extension and writes it to
// $SAVIOR_DIR/<platform>/<filename>. Safe by design:
//   - only browser-extension pages may call it (Origin check); a normal web site cannot
//   - platform must be one of four names; filename must be a plain *.md name (no "/", no "..")
//   - never overwrites: an existing .md name gets -2, -3, ...
// POST /file?platform=&folder=&name= (raw bytes in the body) writes one picture,
// PDF or other file to $SAVIOR_DIR/<platform>/<folder>/<name>, with the same
// rules; an existing file is refused (409), never replaced.
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const PORT = Number(process.env.SAVIOR_PORT || 38471);
const BASE_DIR = path.resolve(process.env.SAVIOR_DIR || path.join(os.homedir(), "code", "Savior"));
const PLATFORMS = new Set(["gemini", "chatgpt", "claude", "qwen"]);
const NAME_RE = /^[a-z0-9][a-z0-9._-]{0,200}\.md$/;
const MAX_MD_BYTES = 20 * 1024 * 1024;
const MAX_FILE_BYTES = 300 * 1024 * 1024;
const PLAIN_RE = /^[a-z0-9][a-z0-9._-]{0,200}$/;
const plain = (s) => typeof s === "string" && PLAIN_RE.test(s) && !s.includes("..");

function reply(res, code, obj, origin) {
  const h = { "Content-Type": "application/json" };
  if (origin) Object.assign(h, {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  });
  res.writeHead(code, h);
  res.end(obj === null ? undefined : JSON.stringify(obj));
}

function writeNew(dir, name, content) {
  const ext = path.extname(name), stem = name.slice(0, -ext.length);
  for (let i = 1; i < 1000; i++) {
    const p = path.join(dir, i === 1 ? name : `${stem}-${i}${ext}`);
    try { fs.writeFileSync(p, content, { encoding: "utf8", flag: "wx" }); return p; }
    catch (e) { if (e.code !== "EEXIST") throw e; }
  }
  throw new Error("too many files with this name");
}

function saveMd(body) {
  const { platform, filename, content } = JSON.parse(body.toString("utf8"));
  if (!PLATFORMS.has(platform)) return [400, { success: false, error: "bad platform" }];
  if (typeof filename !== "string" || !NAME_RE.test(filename) || filename.includes(".."))
    return [400, { success: false, error: "bad filename" }];
  if (typeof content !== "string" || !content.trim()) return [400, { success: false, error: "empty content" }];
  const dir = path.join(BASE_DIR, platform);
  fs.mkdirSync(dir, { recursive: true });
  const p = writeNew(dir, filename, content);
  console.log(`[saved] ${p}`);
  return [200, { success: true, path: p }];
}

function saveFile(query, body) {
  const platform = query.get("platform"), folder = query.get("folder"), name = query.get("name");
  if (!PLATFORMS.has(platform)) return [400, { success: false, error: "bad platform" }];
  if (!plain(folder)) return [400, { success: false, error: "bad folder" }];
  if (!plain(name)) return [400, { success: false, error: "bad filename" }];
  if (!body.length) return [400, { success: false, error: "empty file" }];
  const dir = path.join(BASE_DIR, platform, folder);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, name);
  try { fs.writeFileSync(p, body, { flag: "wx" }); }
  catch (e) {
    if (e.code === "EEXIST") return [409, { success: false, error: "file exists, not replaced" }];
    throw e;
  }
  console.log(`[saved] ${p} (${body.length} bytes)`);
  return [200, { success: true, path: p, bytes: body.length }];
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin || "";
  const allowed = /^(chrome|moz)-extension:\/\/[a-z0-9-]+$/i.test(origin);
  if (!allowed) return reply(res, 403, { success: false, error: "origin not allowed" });
  if (req.method === "OPTIONS") return reply(res, 204, null, origin);
  let url;
  try { url = new URL(req.url, "http://127.0.0.1"); }
  catch (e) { return reply(res, 400, { success: false, error: "bad address" }, origin); } // e.g. "//"
  const route = url.pathname;
  if (req.method !== "POST" || (route !== "/save" && route !== "/file"))
    return reply(res, 404, { success: false, error: "not found" }, origin);
  const max = route === "/file" ? MAX_FILE_BYTES : MAX_MD_BYTES;

  let size = 0; const chunks = [];
  req.on("data", (c) => {
    size += c.length;
    if (size > max) { reply(res, 413, { success: false, error: "too large" }, origin); req.destroy(); }
    else chunks.push(c);
  });
  req.on("end", () => {
    if (res.writableEnded) return;
    try {
      const body = Buffer.concat(chunks);
      const [code, obj] = route === "/file" ? saveFile(url.searchParams, body) : saveMd(body);
      reply(res, code, obj, origin);
    } catch (e) {
      reply(res, 500, { success: false, error: e.message }, origin);
    }
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Savior bridge on http://127.0.0.1:${PORT}, saving under ${BASE_DIR}`);
});
