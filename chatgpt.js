// Savior, ChatGPT part. Loaded in the chat tab (before extractor.js), in the
// popup, and in node tests. Defines window.__saviorChatgpt.
//
// Instead of reading the screen, it asks chatgpt.com for the chat's own data,
// from inside the user's tab, with the user's login. That data holds every
// message and names every file. Nothing is sent anywhere except chatgpt.com.
//
// NOT CHECKED AGAINST A REAL CHAT YET (written 2026-11-11 from memory of the
// data shape). This is not an official API and can change. When it fails,
// extractor.js falls back to reading the screen and says why.
(() => {
  const MIME_EXT = {
    "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
    "image/svg+xml": "svg", "application/pdf": "pdf", "text/plain": "txt", "text/csv": "csv",
    "application/json": "json", "application/zip": "zip",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  };

  // A safe file name: [a-z0-9._-], starts with the file's number.
  function safeName(name, n, mime) {
    let s = String(name || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
    let ext = "";
    const m = s.match(/\.([a-z0-9]{1,8})$/);
    if (m) { ext = m[1]; s = s.slice(0, -m[0].length); }
    if (!ext) ext = MIME_EXT[String(mime || "").split(";")[0].trim().toLowerCase()] || "";
    const stem = s.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "file";
    return `${String(n).padStart(2, "0")}-${stem}${ext ? "." + ext : ""}`;
  }

  const yamlStr = (s) => JSON.stringify(String(s));
  const pointerId = (p) => String(p || "").replace(/^[a-z-]+:\/\//, "");
  // ChatGPT marks web citations with private-use characters; they are not text.
  const stripMarks = (t) => t.replace(/[^]*/g, "").replace(/[-]/g, "");

  // The chat is a tree (editing a prompt makes a branch). The branch on screen
  // is the path from current_node up to the root.
  function linear(conv) {
    if (!conv || typeof conv.mapping !== "object" || !conv.mapping || !conv.current_node)
      throw new Error("ChatGPT data has no 'mapping' / 'current_node' (the data shape changed?)");
    const out = [];
    const seen = new Set();
    for (let id = conv.current_node; id && conv.mapping[id] && !seen.has(id); id = conv.mapping[id].parent) {
      seen.add(id);
      if (conv.mapping[id].message) out.push(conv.mapping[id].message);
    }
    return out.reverse();
  }

  // -> [{ role: "user"|"assistant", parts: [{text, messageId} | {file}] }]
  // One item per prompt; everything ChatGPT did between two prompts is one answer.
  function items(conv) {
    const list = [];
    for (const m of linear(conv)) {
      const role = m.author && m.author.role;
      const meta = m.metadata || {};
      const c = m.content || {};
      if (role === "system" || meta.is_visually_hidden_from_conversation) continue;
      const parts = [];
      const seenIds = new Set();
      const atts = Array.isArray(meta.attachments) ? meta.attachments : [];
      const isText = c.content_type === "text" || c.content_type === "multimodal_text";
      if (isText && Array.isArray(c.parts)) {
        for (const p of c.parts) {
          if (typeof p === "string") {
            // Text counts for the user and for ChatGPT's words to the user
            // (not for what it sends to a tool, and not for tool output).
            const shown = role === "user" || (role === "assistant" && (!m.recipient || m.recipient === "all"));
            if (shown && p.trim()) parts.push({ text: stripMarks(p).trim(), messageId: m.id });
          } else if (p && p.content_type === "image_asset_pointer" && p.asset_pointer) {
            const id = pointerId(p.asset_pointer);
            const att = atts.find((a) => a.id === id);
            seenIds.add(id);
            parts.push({ file: { kind: "file", id, name: (att && att.name) || "", mime: (att && att.mime_type) || "", image: true } });
          }
        }
      }
      if (role === "user") {
        for (const a of atts) {
          if (!a || !a.id || seenIds.has(a.id)) continue;
          seenIds.add(a.id);
          parts.push({ file: { kind: "file", id: a.id, name: a.name || "", mime: a.mime_type || "",
                               image: /^image\//.test(a.mime_type || "") } });
        }
      }
      if (!parts.length) continue;
      if (role === "user") list.push({ role: "user", parts });
      else {
        const last = list[list.length - 1];
        if (last && last.role === "assistant") last.parts.push(...parts);
        else list.push({ role: "assistant", parts });
      }
    }
    return list;
  }

  // meta: { url, now }. Returns the Markdown with file links written as
  // (savior-file:N); finalize() turns them into real paths after the downloads.
  function render(conv, mode, meta) {
    const all = items(conv);
    const prompts = all.filter((i) => i.role === "user");
    const answers = all.filter((i) => i.role === "assistant");
    let picked;
    if (mode === "prompts") picked = prompts;
    else if (mode === "last") picked = prompts.slice(-1);
    else if (mode === "whole") picked = all;
    else throw new Error(`Unknown mode: ${mode}`);
    if (!picked.length) throw new Error("ChatGPT data holds no messages for this mode");

    const files = [];
    const byKey = new Map();
    const register = (f) => {
      const k = f.kind + "\u0000" + (f.id || f.messageId + "\u0000" + f.path);
      if (!byKey.has(k)) { files.push({ n: files.length + 1, ...f }); byKey.set(k, files.length); }
      return byKey.get(k);
    };
    const label = (s) => String(s).replace(/[\[\]\n]/g, " ").trim();

    let body = "", p = 0, a = 0;
    for (const it of picked) {
      body += it.role === "user" ? `## Prompt ${++p}\n\n` : `## Answer ${++a}\n\n`;
      for (const part of it.parts) {
        if (part.file) {
          const n = register(part.file);
          const name = label(part.file.name || (part.file.image ? `image ${n}` : `file ${n}`));
          body += `${part.file.image ? "!" : ""}[${name}](savior-file:${n})\n\n`;
        } else {
          // Files ChatGPT made are linked as (sandbox:/mnt/data/name).
          body += part.text.replace(/\]\(sandbox:([^)]+)\)/g, (_, raw) => {
            let path = raw.trim();
            try { path = decodeURIComponent(path); } catch (e) { /* keep as is */ }
            const n = register({ kind: "sandbox", path, messageId: part.messageId,
                                 name: path.split("/").pop() || "", mime: "", image: false });
            return `](savior-file:${n})`;
          }) + "\n\n";
        }
      }
    }

    const title = String(conv.title || "chat").trim() || "chat";
    const slug = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 80) || "chat";
    const now = meta.now || new Date();
    const stamp = now.toISOString().replace(/[:.]/g, "-").slice(0, 19).toLowerCase();
    const base = `${slug}--${mode}--${stamp}`;

    let md = "---\n";
    md += `title: ${yamlStr(title)}\n`;
    md += `source: ${yamlStr(meta.url || "")}\n`;
    md += "platform: chatgpt\n";
    md += `mode: ${mode}\n`;
    md += "method: chatgpt-data\n";
    md += `exported: ${now.toISOString()}\n`;
    md += `prompts_found: ${prompts.length}\n`;
    md += `answers_found: ${answers.length}\n`;
    md += `saved: ${picked.length}\n`;
    md += "gaps: 0\n";
    md += `files_found: ${files.length}\n`;
    md += "files_saved: __SAVED__\n";
    md += "files_failed: __FAILED__\n";
    md += "---\n\n";

    return {
      content: md + body, files, filename: `${base}.md`, folder: `${base}-files`,
      counts: { prompts: prompts.length, answers: answers.length, saved: picked.length, gaps: 0 },
    };
  }

  // A path part made safe for a Markdown link: a name like "01-pic (1).png"
  // (the browser adds " (1)" on a name clash) becomes "01-pic%20%281%29.png".
  // Plain names [a-z0-9._-] are left as they are.
  const linkPart = (s) => String(s).replace(/[^A-Za-z0-9._~-]/g, (c) =>
    Array.from(new TextEncoder().encode(c), (b) => "%" + b.toString(16).toUpperCase().padStart(2, "0")).join(""));

  // results: [{ n, name }] for a saved file, [{ n, error, label }] for a failed one.
  function finalize(content, folder, results) {
    const by = new Map(results.map((r) => [r.n, r]));
    const failed = [];
    let saved = 0;
    for (const r of results) if (r.name) saved++; else failed.push(r);
    let out = content.replace(/\(savior-file:(\d+)\)/g, (_, d) => {
      const r = by.get(Number(d));
      if (r && r.name) return `(${linkPart(folder)}/${linkPart(r.name)})`;
      if (!r) failed.push({ n: Number(d), error: "not downloaded", label: "" });
      return `(#file-not-saved-${d})`;
    });
    out = out.replace("__SAVED__", String(saved)).replace("__FAILED__", String(failed.length));
    if (failed.length) {
      out += "## Files not saved\n\n";
      for (const f of failed) out += `- ${f.n}. ${f.label || "file"}: ${f.error}\n`;
    }
    return out;
  }

  // ---- Network part (runs only in the chat tab) --------------------------

  let authCache = null;
  async function auth() {
    if (authCache) return authCache;
    const r = await fetch("/api/auth/session", { credentials: "include" });
    if (!r.ok) throw new Error(`login check: HTTP ${r.status}`);
    const j = await r.json();
    if (!j || !j.accessToken) throw new Error("login check: no access token (not logged in?)");
    const h = { Authorization: `Bearer ${j.accessToken}` };
    const did = (document.cookie.match(/(?:^|;\s*)oai-did=([^;]+)/) || [])[1];
    if (did) h["oai-device-id"] = decodeURIComponent(did);
    return (authCache = h);
  }

  function conversationId() {
    const m = location.pathname.match(/\/c\/([0-9a-f-]{20,})/i);
    return m ? m[1] : "";
  }

  async function getJson(path) {
    const r = await fetch(path, { credentials: "include", headers: await auth() });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  async function load() {
    const cid = conversationId();
    if (!cid) throw new Error("this page is not a saved chat (no /c/<id> in the address)");
    try { return { cid, conv: await getJson(`/backend-api/conversation/${cid}`) }; }
    catch (e) { throw new Error(`reading the chat data: ${e.message}`); }
  }

  // Ask chatgpt.com where one file can be downloaded. Sets f.url or f.error.
  async function resolve(f, cid) {
    const tries = f.kind === "sandbox"
      ? [`/backend-api/conversation/${cid}/interpreter/download?message_id=${encodeURIComponent(f.messageId)}&sandbox_path=${encodeURIComponent(f.path)}`]
      : [`/backend-api/files/download/${encodeURIComponent(f.id)}?conversation_id=${cid}&inline=false`,
         `/backend-api/files/${encodeURIComponent(f.id)}/download`];
    const errors = [];
    for (const t of tries) {
      try {
        const j = await getJson(t);
        if (j && j.download_url) {
          f.url = new URL(j.download_url, location.origin).href;
          if (!f.name && j.file_name) f.name = j.file_name;
          return;
        }
        errors.push(`no download_url (${(j && (j.error_code || j.status)) || "?"})`);
      } catch (e) { errors.push(e.message); }
    }
    f.error = "no download address: " + errors.join("; ");
  }

  // Used when the popup itself cannot fetch a file: fetch it here, as the page.
  async function fetchB64(url) {
    try {
      const same = new URL(url, location.origin).origin === location.origin;
      const r = await fetch(url, same ? { credentials: "include", headers: await auth() } : {});
      if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
      const blob = await r.blob();
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error);
        fr.readAsDataURL(blob);
      });
      return { ok: true, type: blob.type, b64: String(dataUrl).slice(String(dataUrl).indexOf(",") + 1) };
    } catch (e) { return { ok: false, error: String(e.message || e) }; }
  }

  // A text-free picture of the data, for the Diagnose file.
  function shape(conv) {
    const count = {};
    for (const m of linear(conv)) {
      const k = `${m.author && m.author.role} / ${m.content && m.content.content_type} / to ${m.recipient || "-"}`;
      count[k] = (count[k] || 0) + 1;
    }
    return Object.entries(count).map(([k, v]) => `${v} x ${k}`);
  }

  window.__saviorChatgpt = { render, safeName, finalize, load, resolve, fetchB64, shape, conversationId };
})();
