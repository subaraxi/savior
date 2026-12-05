// Savior, save part. Loaded in the popup and in node tests. Defines
// window.__saviorSaver.
//
// Saves with Chrome's own chrome.downloads API, into the browser's Downloads
// folder:
//   Downloads/Savior/<platform>/<name>.md
//   Downloads/Savior/<platform>/<name>-files/<NN-file.ext>
// The .md links to its files as "<name>-files/<NN-file.ext>", so the links work
// as long as the .md and its folder stay side by side.
//
// Same name rules as the old local bridge (bridge-server.js):
//   - platform is one of four names
//   - the .md name and every file and folder name is plain [a-z0-9._-], no "/" or ".."
//   - never overwrites: on a name clash Chrome adds " (1)"; we then read the
//     real name back and link to that, so the link still opens the file.
// Nothing is sent anywhere: the data goes from the popup straight to the disk.
(() => {
  const ROOT = "Savior";
  const PLATFORMS = new Set(["gemini", "chatgpt", "claude", "qwen"]);
  const MD_RE = /^[a-z0-9][a-z0-9._-]{0,200}\.md$/;
  const PLAIN_RE = /^[a-z0-9][a-z0-9._-]{0,200}$/;
  const plain = (s) => typeof s === "string" && PLAIN_RE.test(s) && !s.includes("..");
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
      if (root !== ROOT || plat !== platform)
        return fail(`saved to an unexpected place: ${r.path} (links to its files may not work)`);
      return { success: true, path: r.path };
    }

    async function saveFile({ platform, folder, name, bytes }) {
      if (!PLATFORMS.has(platform)) return fail("bad platform");
      if (!plain(folder)) return fail("bad folder");
      if (!plain(name)) return fail("bad filename");
      if (!bytes || !bytes.byteLength) return fail("empty file");
      const r = await save(`${ROOT}/${platform}/${folder}/${name}`, new Blob([bytes], { type: "application/octet-stream" }));
      if (r.error) return fail(r.error);
      const [root, plat, dir, real] = tail(r.path, 4);
      if (root !== ROOT || plat !== platform || dir !== folder)
        return fail(`saved to an unexpected place: ${r.path}`);
      return { success: true, name: real, path: r.path };
    }

    return { saveMd, saveFile };
  }

  // Save a whole result of window.__saviorExtract: first every file (if any),
  // then the .md with its links pointing at the files really saved.
  //   getBytes(f) -> { bytes: ArrayBuffer, type } (throws if it cannot)
  //   progress(i, total) is called before file i.
  // Returns { md: saveMd result, results: [{ n, name } | { n, label, error }] }.
  async function saveChat({ saver, lib, out, getBytes, progress = () => {} }) {
    let content = out.content;
    const results = [];
    if (out.files) {
      for (const f of out.files) {
        progress(f.n, out.files.length);
        results.push(await saveOneFile(saver, lib, out, f, getBytes));
      }
      content = lib.finalize(content, out.folder, results);
    }
    const md = await saver.saveMd({ platform: out.platform, filename: out.filename, content });
    return { md, results };
  }

  // Never throws for one bad file.
  async function saveOneFile(saver, lib, out, f, getBytes) {
    const label = f.name || (f.kind === "sandbox" ? f.path : f.id);
    if (!f.url) return { n: f.n, label, error: f.error || "no download address" };
    try {
      const { bytes, type } = await getBytes(f);
      if (!bytes || !bytes.byteLength) throw new Error("the file is empty");
      const name = lib.safeName(f.name, f.n, f.mime || type);
      const j = await saver.saveFile({ platform: out.platform, folder: out.folder, name, bytes });
      if (!j.success) throw new Error(`not saved: ${j.error}`);
      return { n: f.n, name: j.name };
    } catch (e) {
      return { n: f.n, label, error: String(e.message || e) };
    }
  }

  window.__saviorSaver = { create, saveChat };
})();
