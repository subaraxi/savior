// Savior popup. Reads the chat in the active tab (chatgpt.js + extractor.js)
// and saves it with chrome.downloads (saver.js) into Downloads/Savior/<platform>/.
// Nothing is sent anywhere except to the chat site itself (to read the chat
// and its files) and to the browser's Downloads folder.
const lib = window.__saviorChatgpt; // safeName + finalize, from chatgpt.js
const S = window.__saviorSaver;     // from saver.js
const saver = S.create({
  downloads: chrome.downloads,
  createUrl: (blob) => URL.createObjectURL(blob),
  revokeUrl: (url) => URL.revokeObjectURL(url),
});
const CONSENT_KEY = "savior-consent-v1";

document.getElementById("version").textContent = chrome.runtime.getManifest().version;
for (const [id, mode] of [["btn-prompts", "prompts"], ["btn-last", "last"], ["btn-whole", "whole"], ["btn-diag", "diagnose"]]) {
  document.getElementById(id).addEventListener("click", () => run(mode));
}

// The first time: show what Savior does with the chat, and wait for "I agree".
function showConsent(needed) {
  document.getElementById("consent").hidden = !needed;
  document.getElementById("main").hidden = needed;
}
showConsent(localStorage.getItem(CONSENT_KEY) !== "yes");
document.getElementById("btn-agree").addEventListener("click", () => {
  localStorage.setItem(CONSENT_KEY, "yes");
  showConsent(false);
});

function status(text, kind = "info") {
  const el = document.getElementById("status");
  el.textContent = text;
  el.className = kind;
}

// Download one ChatGPT file into memory. First the popup tries; if it cannot,
// the chat page itself fetches it (with the user's login there).
async function getBytes(tabId, f) {
  try {
    const r = await fetch(f.url, { credentials: "include" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { type: r.headers.get("content-type") || "", bytes: await r.arrayBuffer() };
  } catch (first) {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId }, func: (u) => window.__saviorChatgpt.fetchB64(u), args: [f.url],
    });
    const p = res && res.result;
    if (!p || !p.ok) throw new Error(`popup: ${first.message}; page: ${p ? p.error : "no result"}`);
    return { type: p.type || "", bytes: Uint8Array.from(atob(p.b64), (c) => c.charCodeAt(0)).buffer };
  }
}

async function run(mode) {
  if (localStorage.getItem(CONSENT_KEY) !== "yes") return showConsent(true);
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

    const found = `Found ${out.counts.prompts} prompts, ${out.counts.answers} answers.`;
    status(`${found} Saving…`);
    const { md, results } = await S.saveChat({
      saver, lib, out,
      getBytes: (f) => getBytes(tab.id, f),
      progress: (i, n) => status(`${found}\nFile ${i} of ${n}… keep this window open`),
    });

    let filesLine = "";
    const bad = results.filter((r) => !r.name);
    if (out.files) {
      filesLine = `\nFiles: ${results.length - bad.length} saved, ${bad.length} failed` +
        bad.slice(0, 3).map((r) => `\n  ${r.n}. ${r.label}: ${r.error}`).join("");
    }
    if (!md.success) return status(`Not saved: ${md.error}${filesLine}`, "err");
    const g = out.counts.gaps;
    let warn = g === 0 ? "" : g === null ? "\nWARNING: could not check for missing parts" : `\nWARNING: ${g} gap(s), something may be missing`;
    if (out.note) warn += `\nWARNING: ${out.note}`;
    const what = mode === "diagnose" ? "Saved the diagnose file" : `Saved ${out.counts.saved} of ${out.counts.prompts} prompts / ${out.counts.answers} answers`;
    status(`${what}${filesLine}${warn}\n${md.path}`, warn || bad.length ? "err" : "ok");
  } catch (e) {
    status(`Error: ${e.message || e}`, "err");
  } finally {
    for (const b of document.querySelectorAll("button")) b.disabled = false;
  }
}
