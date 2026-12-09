// Savior popup. Reads the chat on the screen of the active tab (extractor.js)
// and saves it with chrome.downloads (saver.js) into Downloads/Savior/<platform>/.
// Nothing is sent anywhere: the text goes from the tab to the Downloads folder.
const S = window.__saviorSaver; // from saver.js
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

async function run(mode) {
  if (localStorage.getItem(CONSENT_KEY) !== "yes") return showConsent(true);
  for (const b of document.querySelectorAll("button")) b.disabled = true;
  try {
    status(mode === "last" ? "Reading…" : "Reading the whole chat… keep this window open");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extractor.js"] });
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (m) => window.__saviorExtract(m),
      args: [mode],
    });
    const out = res && res.result;
    if (!out || !out.ok) return status(out ? out.error : "No result from the page.", "err");

    status(`Found ${out.counts.prompts} prompts, ${out.counts.answers} answers. Saving…`);
    const { md } = await S.saveChat({ saver, out });
    if (!md.success) return status(md.misplaced ? `Careful: ${md.error}` : `Not saved: ${md.error}`, "err");
    const g = out.counts.gaps;
    const warn = g === 0 ? "" : g === null ? "\nWARNING: could not check for missing parts" : `\nWARNING: ${g} gap(s), something may be missing`;
    const what = mode === "diagnose" ? "Saved the diagnose file" : `Saved ${out.counts.saved} of ${out.counts.prompts} prompts / ${out.counts.answers} answers`;
    status(`${what}${warn}\n${md.path}`, warn ? "err" : "ok");
  } catch (e) {
    status(`Error: ${e.message || e}`, "err");
  } finally {
    for (const b of document.querySelectorAll("button")) b.disabled = false;
  }
}
