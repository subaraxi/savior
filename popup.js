const BRIDGE = "http://127.0.0.1:38471";
const lib = window.__saviorChatgpt; // safeName + finalize, from chatgpt.js

for (const [id, mode] of [["btn-prompts", "prompts"], ["btn-last", "last"], ["btn-whole", "whole"], ["btn-diag", "diagnose"]]) {
  document.getElementById(id).addEventListener("click", () => run(mode));
}

function status(text, kind = "info") {
  const el = document.getElementById("status");
  el.textContent = text;
  el.className = kind;
}

// POST to the bridge. A bridge that is not running stops the whole run.
async function bridgePost(pathAndQuery, contentType, body) {
  let r;
  try { r = await fetch(BRIDGE + pathAndQuery, { method: "POST", headers: { "Content-Type": contentType }, body }); }
  catch (e) { throw Object.assign(new Error("Bridge is not running. Start: node bridge-server.js"), { fatal: true }); }
  return r.json();
}

// Download one file and hand it to the bridge. Never throws for a single bad
// file: returns { n, name } when saved, { n, label, error } when not.
async function saveOne(tabId, out, f) {
  const label = f.name || (f.kind === "sandbox" ? f.path : f.id);
  if (!f.url) return { n: f.n, label, error: f.error || "no download address" };
  try {
    let bytes, type;
    try {
      const r = await fetch(f.url, { credentials: "include" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      type = r.headers.get("content-type") || "";
      bytes = await r.arrayBuffer();
    } catch (first) {
      // The popup could not fetch it: let the chat page fetch it.
      const [res] = await chrome.scripting.executeScript({
        target: { tabId }, func: (u) => window.__saviorChatgpt.fetchB64(u), args: [f.url],
      });
      const p = res && res.result;
      if (!p || !p.ok) throw new Error(`popup: ${first.message}; page: ${p ? p.error : "no result"}`);
      type = p.type || "";
      bytes = Uint8Array.from(atob(p.b64), (c) => c.charCodeAt(0)).buffer;
    }
    if (!bytes.byteLength) throw new Error("the file is empty");
    const name = lib.safeName(f.name, f.n, f.mime || type);
    const q = new URLSearchParams({ platform: out.platform, folder: out.folder, name });
    const j = await bridgePost(`/file?${q}`, "application/octet-stream", bytes);
    if (!j.success) throw new Error(`bridge refused: ${j.error}`);
    return { n: f.n, name };
  } catch (e) {
    if (e.fatal) throw e;
    return { n: f.n, label, error: String(e.message || e) };
  }
}

async function run(mode) {
  for (const b of document.querySelectorAll("button")) b.disabled = true;
  try {
    status(mode === "last" ? "Reading…" : "Reading the whole chat…");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["chatgpt.js", "extractor.js"] });
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (m) => window.__saviorExtract(m),
      args: [mode],
    });
    const out = res && res.result;
    if (!out || !out.ok) return status(out ? out.error : "No result from the page.", "err");

    let content = out.content, filesLine = "", filesBad = false;
    if (out.files) {
      const results = [];
      for (const f of out.files) {
        status(`Found ${out.counts.prompts} prompts, ${out.counts.answers} answers.\nFile ${f.n} of ${out.files.length}… keep this window open`);
        results.push(await saveOne(tab.id, out, f));
      }
      content = lib.finalize(content, out.folder, results);
      const bad = results.filter((r) => !r.name);
      filesBad = bad.length > 0;
      filesLine = `\nFiles: ${results.length - bad.length} saved, ${bad.length} failed` +
        bad.slice(0, 3).map((r) => `\n  ${r.n}. ${r.label}: ${r.error}`).join("");
    }

    status(`Found ${out.counts.prompts} prompts, ${out.counts.answers} answers. Saving ${out.counts.saved}…`);
    const j = await bridgePost("/save", "application/json",
      JSON.stringify({ platform: out.platform, filename: out.filename, content }));
    if (!j.success) return status(`Bridge refused: ${j.error}`, "err");
    const g = out.counts.gaps;
    let warn = g === 0 ? "" : g === null ? "\nWARNING: could not check for missing parts" : `\nWARNING: ${g} gap(s), something may be missing`;
    if (out.note) warn += `\nWARNING: ${out.note}`;
    const what = mode === "diagnose" ? "Saved the diagnose file" : `Saved ${out.counts.saved} of ${out.counts.prompts} prompts / ${out.counts.answers} answers`;
    status(`${what}${filesLine}${warn}\n${j.path}`, warn || filesBad ? "err" : "ok");
  } catch (e) {
    status(e.fatal ? e.message : `Error: ${e.message || e}`, "err");
  } finally {
    for (const b of document.querySelectorAll("button")) b.disabled = false;
  }
}
