// Savior, save part. Loaded in the popup and in node tests. Defines
// window.__saviorSaver.
//
// Saves with Chrome's own chrome.downloads API, into the browser's Downloads
// folder:  Downloads/Savior/<platform>/<name>.md
//
// Same name rules as the old local bridge (bridge-server.js):
//   - platform is one of four names
//   - the .md name is plain [a-z0-9._-] and ends in .md, no "/" or ".."
//   - never overwrites: on a name clash Chrome adds " (1)".
// Nothing is sent anywhere: the text goes from the popup straight to the disk.
(() => {
  const ROOT = "Savior";
  const PLATFORMS = new Set(["gemini", "chatgpt", "claude", "qwen"]);
  const MD_RE = /^[a-z0-9][a-z0-9._-]{0,200}\.md$/;
  const fail = (error) => ({ success: false, error });

  // env: { downloads (chrome.downloads), createUrl(blob), revokeUrl(url), timeoutMs }
  function create(env) {
    const timeoutMs = env.timeoutMs || 10 * 60 * 1000;

    // Wait until download `id` is complete or interrupted. The listener is set
    // up before download() is called (see save()), so a fast finish is not lost.
    function waiter() {
      const seen = new Map(); // id -> final state, from events that came early
      const waits = new Map(); // id -> resolve
      const onChanged = (d) => {
        const st = d.state && d.state.current;
        if (st !== "complete" && st !== "interrupted") return;
        const end = { state: st, error: d.error && d.error.current };
        if (waits.has(d.id)) waits.get(d.id)(end); else seen.set(d.id, end);
      };
      env.downloads.onChanged.addListener(onChanged);
      return {
        wait: (id) => new Promise((resolve) => {
          if (seen.has(id)) return resolve(seen.get(id));
          let timer = null;
          const done = (end) => { clearTimeout(timer); waits.delete(id); resolve(end); };
          waits.set(id, done);
          timer = setTimeout(() => done({ state: "timeout" }), timeoutMs);
          // It may have ended before we asked (and before we knew its id).
          env.downloads.search({ id }).then(([it]) => {
            if (it && (it.state === "complete" || it.state === "interrupted") && waits.has(id))
              done({ state: it.state, error: it.error });
          }, () => {});
        }),
        stop: () => env.downloads.onChanged.removeListener(onChanged),
      };
    }

    // Download `blob` to Downloads/<rel>. Returns { path } (the real absolute
    // path on disk) or { error }.
    async function save(rel, blob) {
      const url = env.createUrl(blob);
      const w = waiter();
      // If another extension listens to onDeterminingFilename (seen in Brave on
      // 2026-12-09), the `filename` given to download() can be lost and the file
      // gets a random id as its name. So Savior also suggests its name here, for
      // its own download only (matched by its unique blob URL). Any other
      // download gets suggest() with no name: Savior leaves it alone.
      const namer = (item, suggest) => {
        if (item && item.url === url) suggest({ filename: rel, conflictAction: "uniquify" });
        else suggest();
      };
      const naming = env.downloads.onDeterminingFilename;
      if (naming) naming.addListener(namer);
      try {
        let id;
        try {
          id = await env.downloads.download({ url, filename: rel, conflictAction: "uniquify", saveAs: false });
        } catch (e) { return { error: `the browser refused the download: ${e.message || e}` }; }
        if (typeof id !== "number") return { error: "the browser did not start the download" };
        const end = await w.wait(id);
        if (end.state === "timeout") return { error: `the download did not finish in ${Math.round(timeoutMs / 1000)} s` };
        if (end.state !== "complete") return { error: `the download failed: ${end.error || "interrupted"}` };
        const [it] = await env.downloads.search({ id });
        if (!it || !it.filename) return { error: "the browser did not say where it saved the file" };
        return { path: it.filename };
      } finally {
        if (naming) naming.removeListener(namer);
        w.stop();
        env.revokeUrl(url);
      }
    }

    // The last `n` parts of an absolute path, on Windows or not.
    const tail = (p, n) => String(p).split(/[\\/]/).slice(-n);

    async function saveMd({ platform, filename, content }) {
      if (!PLATFORMS.has(platform)) return fail("bad platform");
      if (typeof filename !== "string" || !MD_RE.test(filename) || filename.includes("..")) return fail("bad filename");
      if (typeof content !== "string" || !content.trim()) return fail("empty content");
      const r = await save(`${ROOT}/${platform}/${filename}`, new Blob([content], { type: "text/markdown" }));
      if (r.error) return fail(r.error);
      const [root, plat] = tail(r.path, 3);
      // The file IS on disk, but not where Savior put it: most likely another
      // extension that renames downloads won (see save()). Say so plainly.
      if (root !== ROOT || plat !== platform)
        return { success: false, misplaced: true, path: r.path,
                 error: `saved, but in the wrong place: ${r.path}. Another extension that handles downloads changed the name. Turn that extension off, or remove Savior and load it again, then save again.` };
      return { success: true, path: r.path };
    }

    return { saveMd };
  }

  // Save a result of window.__saviorExtract as one .md file.
  async function saveChat({ saver, out }) {
    return { md: await saver.saveMd({ platform: out.platform, filename: out.filename, content: out.content }) };
  }

  // The popup's "Saved ..." line. counts.saved is prompts + answers together,
  // so it is never shown next to the prompt count.
  function describe(mode, counts) {
    const n = (k, word) => `${k} ${word}${k === 1 ? "" : "s"}`;
    if (mode === "diagnose") return "Saved the diagnose file";
    if (mode === "last") return `Saved your last prompt (prompt ${counts.prompts} of ${counts.prompts})`;
    if (mode === "prompts") return `Saved your ${n(counts.prompts, "prompt")} (no answers)`;
    return `Saved the whole chat: ${n(counts.prompts, "prompt")} and ${n(counts.answers, "answer")}`;
  }

  window.__saviorSaver = { create, saveChat, describe };
})();
