// node test/bridge-test.js — starts the bridge on a spare port with a temp
// folder and checks /save (old) and /file (new, binary). Exit 1 on any failure.
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const PORT = 38499;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "savior-bridge-test-"));
const ORIGIN = "chrome-extension://abcdefghijklmnop";
const base = `http://127.0.0.1:${PORT}`;
let fail = 0;
function check(name, ok, detail) {
  if (!ok) fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : "\n     " + detail}`);
}

async function postFile(q, body, origin = ORIGIN) {
  const r = await fetch(`${base}/file?${new URLSearchParams(q)}`, {
    method: "POST", headers: { "Content-Type": "application/octet-stream", Origin: origin }, body,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

(async () => {
  const child = spawn(process.execPath, [path.join(__dirname, "..", "bridge-server.js")], {
    env: { ...process.env, SAVIOR_PORT: String(PORT), SAVIOR_DIR: dir }, stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((res) => child.stdout.once("data", res));
  try {
    // Old route still works.
    let r = await fetch(`${base}/save`, { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({ platform: "chatgpt", filename: "a--whole--x.md", content: "hello" }) });
    let j = await r.json();
    check("/save writes the .md", j.success && fs.readFileSync(path.join(dir, "chatgpt", "a--whole--x.md"), "utf8") === "hello", JSON.stringify(j));

    // Binary file: every byte value must come back the same.
    const bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
    const q = { platform: "chatgpt", folder: "a--whole--x-files", name: "01-pic.png" };
    let f = await postFile(q, bytes);
    const want = path.join(dir, "chatgpt", "a--whole--x-files", "01-pic.png");
    check("/file writes binary bytes unchanged", f.status === 200 && f.json.success && f.json.path === want
      && Buffer.compare(fs.readFileSync(want), bytes) === 0, JSON.stringify(f));

    f = await postFile(q, Buffer.from("other"));
    check("/file never overwrites", f.status === 409 && Buffer.compare(fs.readFileSync(want), bytes) === 0, JSON.stringify(f));

    for (const [name, bad] of [
      ["name with ..", { ...q, name: "..%2f..%2fevil" }], ["name with /", { ...q, name: "a/b.png" }],
      ["name = ..", { ...q, name: ".." }], ["folder with /", { ...q, folder: "../x" }],
      ["upper case name", { ...q, name: "A.png" }], ["bad platform", { ...q, platform: "evil" }],
      ["missing name", { platform: "chatgpt", folder: "x" }],
    ]) {
      f = await postFile(bad, Buffer.from("x"));
      check(`/file refuses ${name}`, f.status === 400, JSON.stringify(f));
    }
    f = await postFile({ ...q, name: "02-empty.bin" }, Buffer.alloc(0));
    check("/file refuses an empty body", f.status === 400, JSON.stringify(f));
    f = await postFile({ ...q, name: "03-web.png" }, Buffer.from("x"), "https://evil.example");
    check("/file refuses a web site origin", f.status === 403, JSON.stringify(f));

    const pre = await fetch(`${base}/file?x=1`, { method: "OPTIONS", headers: { Origin: ORIGIN } });
    check("preflight ok", pre.status === 204 && pre.headers.get("access-control-allow-origin") === ORIGIN, String(pre.status));

    // A path that is not a valid address must get an answer, not stop the server.
    const odd = await new Promise((res) => {
      const rq = require("http").request({ host: "127.0.0.1", port: PORT, method: "POST", path: "//", headers: { Origin: ORIGIN } },
        (rs) => { rs.resume(); res(rs.statusCode); });
      rq.on("error", (e) => res(e.code)); rq.end("x");
    });
    check("path // gets an answer (400)", odd === 400, String(odd));
    const alive = await fetch(`${base}/save`, { method: "OPTIONS", headers: { Origin: ORIGIN } }).then((x) => x.status, () => "server is down");
    check("the bridge still runs after it", alive === 204, String(alive));

    const all = fs.readdirSync(dir, { recursive: true }).sort().join(",");
    check("only the 2 expected files exist", all === "chatgpt,chatgpt/a--whole--x-files,chatgpt/a--whole--x-files/01-pic.png,chatgpt/a--whole--x.md", all);
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(fail ? `\n${fail} FAILED` : "\nall passed");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
