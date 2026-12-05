// Savior extractor. Injected into the chat tab. Defines window.__saviorExtract.
// Rules it follows:
//   1. A message's role comes from WHICH SELECTOR found it, never from guessing
//      at class names or the first word of the text.
//   2. Nested matches are dropped: only the outermost element of each role counts,
//      so one message is never counted twice. No hashing, no dedupe by text
//      (a prompt you send twice is kept twice).
//   3. "Prompts" modes never fall back to assistant text. No prompts found means
//      an error and no file.
(() => {
  const ADAPTERS = {
    gemini: {
      match: (h) => h === "gemini.google.com",
      titleSuffix: / - Google Gemini$/,
      user: ["user-query"],
      userInner: [".query-text"],
      assistant: ["model-response"],
      assistantInner: ["message-content", ".markdown"],
      labels: { user: /^\s*You said\s*/, assistant: /^\s*Gemini said\s*/ },
      // Each turn (prompt + answer) sits in a div with a stable id, seen in a
      // real diagnose file on 2026-11-05: <div class="conversation-container" id="0123456789abcdef">  (id changed for privacy)
      turnId: (el) => { const c = el.closest(".conversation-container[id]"); return c ? c.id : ""; },
    },
    chatgpt: {
      match: (h) => h === "chatgpt.com" || h === "chat.openai.com",
      titleSuffix: /^ChatGPT - /,
      user: ['[data-message-author-role="user"]'],
      userInner: [".whitespace-pre-wrap"],
      assistant: ['[data-message-author-role="assistant"]'],
      assistantInner: [".markdown"],
      labels: {},
    },
    claude: {
      match: (h) => h === "claude.ai",
      titleSuffix: / - Claude$/,
      user: ['[data-testid="user-message"]'],
      userInner: [],
      assistant: [".font-claude-response", "[data-is-streaming]"],
      assistantInner: [],
      labels: {},
    },
    qwen: {
      match: (h) => h === "chat.qwen.ai",
      titleSuffix: / - Qwen.*$/,
      user: [".user-message", '[class*="user-message"]'],
      userInner: [],
      assistant: [".response-message-content", '[class*="response-message"]'],
      assistantInner: [],
      labels: {},
    },
  };

  function pickAdapter(host) {
    for (const [name, a] of Object.entries(ADAPTERS)) if (a.match(host)) return [name, a];
    return [null, null];
  }

  // All elements matching any selector, minus those inside another match.
  function outermost(root, selectors) {
    if (!selectors.length) return [];
    const all = Array.from(root.querySelectorAll(selectors.join(",")));
    return all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
  }

  function innerOrSelf(el, selectors) {
    for (const s of selectors) {
      const found = el.querySelector(s);
      if (found && found.innerText.trim()) return found;
    }
    return el;
  }

  // Gemini puts a hidden "You said" label and a one-line preview ending in "…"
  // before the full prompt. Seen in a real export on 2026-11-05:
  //   "You said thanks, that is close, but ... exp…\n\nthanks, that is close, but ..."
  function clean(text, labelRe) {
    let t = text.replace(/\r/g, "").replace(/ /g, " ");
    if (labelRe) t = t.replace(labelRe, "");
    const lines = t.split("\n");
    const first = lines[0].trim();
    const rest = lines.slice(1).join("\n").trim();
    if (first.endsWith("…")) {
      const stem = first.slice(0, -1).trim();
      if (stem && rest.startsWith(stem.slice(0, Math.min(stem.length, 40)))) t = rest;
    } else if (first && rest === first) {
      // A short prompt is not cut, so the preview is the whole prompt again.
      t = rest;
    }
    return t.replace(/\n{3,}/g, "\n\n").trim();
  }

  window.__saviorClean = clean; // for test/clean-test.js

  function collect(adapter) {
    const users = outermost(document, adapter.user).map((el) => ({ el, role: "user" }));
    const bots = outermost(document, adapter.assistant).map((el) => ({ el, role: "assistant" }));
    // Drop a match of one role that sits inside a match of the other role.
    const keep = [...users, ...bots].filter(
      (m) => ![...users, ...bots].some((o) => o.role !== m.role && o.el !== m.el && o.el.contains(m.el))
    );
    keep.sort((a, b) =>
      a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    );
    return keep
      .map((m) => {
        const inner = innerOrSelf(m.el, m.role === "user" ? adapter.userInner : adapter.assistantInner);
        const tid = adapter.turnId ? adapter.turnId(m.el) : "";
        return { role: m.role, text: clean(inner.innerText || "", adapter.labels[m.role]), el: m.el,
                 id: tid ? tid + ":" + m.role : "" };
      })
      .filter((m) => m.text.length > 0);
  }

  // ---- Reading a chat that only keeps part of itself on the page ----------
  // Gemini keeps about ten turns in the page at a time: scroll up and the
  // bottom ones are removed (seen 2026-11-05: two exports of one chat gave
  // 11 and 9 prompts, with different ones in each). So one look at the page
  // is never the whole chat. Instead: go to the top, walk down one screen at a
  // time, take a snapshot at every stop, and stitch the snapshots together.

  const key = (m) => m.id || m.role + "\u0000" + m.text;

  // Stitch snapshot S onto the list M collected so far.
  // Find the longest k where the last k items of M equal the first k items of S,
  // then add the rest of S. If nothing overlaps and S is not already inside M,
  // the walk jumped past something: add S anyway and count one gap.
  function stitch(M, S) {
    if (S.length && S.every((x) => x.id) && M.every((x) => x.id)) return stitchById(M, S);
    const m = M.map(key), s = S.map(key);
    for (let k = Math.min(m.length, s.length); k > 0; k--) {
      let same = true;
      for (let i = 0; i < k && same; i++) same = m[m.length - k + i] === s[i];
      if (same) { M.push(...S.slice(k)); return 0; }
    }
    if (!s.length) return 0;
    for (let j = 0; j + s.length <= m.length; j++) {   // S already inside M: nothing new
      let same = true;
      for (let i = 0; i < s.length && same; i++) same = m[j + i] === s[i];
      if (same) return 0;
    }
    M.push(...S);
    return M.length === S.length ? 0 : 1;
  }
  // With stable turn ids, joining is exact: keep M's order, and put each new
  // item of S right after the item that comes before it in S. A turn missing
  // from one look but present in the next lands in its right place. Seen again
  // with longer text (still being drawn before) -> keep the longer text.
  // A gap is a look that shares no id at all with what we have.
  function stitchById(M, S) {
    const idx = (k) => M.findIndex((x) => x.id === k);
    if (M.length && !S.some((x) => idx(x.id) >= 0)) { M.push(...S); return 1; }
    const firstShared = S.findIndex((x) => idx(x.id) >= 0);
    let at = firstShared < 0 ? M.length - 1 : idx(S[firstShared].id) - 1;
    for (const x of S) {
      const i = idx(x.id);
      if (i >= 0) {
        if (x.text.length > M[i].text.length) M[i] = x;
        at = i;
      } else {
        M.splice(at + 1, 0, x);
        at++;
      }
    }
    return 0;
  }

  window.__saviorStitch = stitch; // for test/stitch-test.js

  function findScrollBox(adapter) {
    const first = document.querySelector(adapter.user.concat(adapter.assistant).join(","));
    let box = first && first.parentElement;
    while (box && box !== document.documentElement &&
           !(box.scrollHeight > box.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(box).overflowY)))
      box = box.parentElement;
    return box && box !== document.documentElement ? box : document.scrollingElement;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Wait until the page stops changing (same snapshot for 500 ms), at most 4 s.
  async function settle(adapter) {
    let prev = "", since = Date.now(), snap = [];
    const start = Date.now();
    while (Date.now() - start < 4000) {
      await sleep(150);
      snap = collect(adapter);
      const sig = snap.map(key).join("\u0001");
      if (sig !== prev) { prev = sig; since = Date.now(); }
      else if (Date.now() - since >= 500) break;
    }
    return snap;
  }

  const short = (m) => (m.role === "user" ? "U:" : "A:") + (m.id ? m.id.slice(0, 6) + ":" : "") + m.text.length + ":" + m.text.replace(/\s+/g, " ").slice(0, 18);

  async function harvest(adapter, mode, log, trace) {
    const box = findScrollBox(adapter);
    if (!box) { log.push("no scroll box found; read the page as it is"); return { msgs: collect(adapter), gaps: null }; }

    if (mode === "last") {
      box.scrollTop = box.scrollHeight;
      return { msgs: await settle(adapter), gaps: 0 };
    }

    // 1. Go to the top until the first message stops changing 3 times in a row.
    let firstKey = null, same = 0, snap = [];
    for (let i = 0; i < 200 && same < 3; i++) {
      // Setting 0 when already at 0 fires no scroll event, so the page never
      // hears "load older turns". Move down a little first.
      if (box.scrollTop === 0) { box.scrollTop = 80; await sleep(150); }
      box.scrollTop = 0;
      // Gemini may take more than a second to fetch older turns, so wait
      // longer at the top than settle() alone would.
      await settle(adapter);
      await sleep(1500);
      snap = await settle(adapter);
      const k = snap.length ? key(snap[0]) : "";
      same = k === firstKey && box.scrollTop === 0 ? same + 1 : 0;
      firstKey = k;
      if (trace) log.push(`top ${i}: scrollTop=${Math.round(box.scrollTop)} n=${snap.length} first=${snap.length ? short(snap[0]) : "-"}`);
    }

    // 2. Walk down by bringing the LAST message seen to the top of the screen.
    //    Moving by pixels skipped turns in testing: the browser shifts the
    //    scroll position itself when the page swaps messages. Moving to a
    //    message keeps it in the next snapshot, so snapshots always overlap.
    const M = snap.slice();
    let gaps = 0, steps = 0, sameEnd = 0, lastKey = snap.length ? key(snap[snap.length - 1]) : "";
    while (steps < 2000 && sameEnd < 3 && snap.length) {
      steps++;
      snap[snap.length - 1].el.scrollIntoView({ block: "start" });
      snap = await settle(adapter);
      const g = stitch(M, snap); gaps += g;
      if (trace) {
        log.push(`walk ${steps}: scrollTop=${Math.round(box.scrollTop)} gap=${g} total=${M.length}`);
        log.push("   " + snap.map(short).join(" | "));
      }
      const k = snap.length ? key(snap[snap.length - 1]) : "";
      sameEnd = k === lastKey ? sameEnd + 1 : 0;
      lastKey = k;
    }
    log.push(`walked ${steps} screens, ${M.length} messages, ${gaps} gaps`);
    return { msgs: M, gaps };
  }

  // "Diagnose" button: saves what the page looks like and every step of a walk,
  // so a problem on the real site can be read from a file instead of guessed.
  function desc(el) {
    if (!el || !el.tagName) return String(el);
    const attrs = Array.from(el.attributes).filter((a) => a.name !== "style")
      .map((a) => `${a.name}=${JSON.stringify(a.value.slice(0, 60))}`).join(" ");
    return `<${el.tagName.toLowerCase()} ${attrs}>`;
  }

  async function diagnose(platform, adapter, opts) {
    const out = [];
    const box = findScrollBox(adapter);
    out.push(`scroll box: ${desc(box)}`);
    if (box) out.push(`  scrollTop=${Math.round(box.scrollTop)} scrollHeight=${box.scrollHeight} clientHeight=${box.clientHeight} overflowAnchor=${getComputedStyle(box).overflowAnchor}`);
    const snap = collect(adapter);
    out.push(`messages on the page now: ${snap.length} (hidden: ${snap.filter((m) => !m.el.getClientRects().length).length}, with turn id: ${snap.filter((m) => m.id).length})`);
    out.push(`chat boxes on the page: infinite-scroller=${document.querySelectorAll("infinite-scroller").length} chat-history-container=${document.querySelectorAll('[data-test-id="chat-history-container"]').length}`);
    for (const m of snap.slice(0, 4)) {
      out.push(`- ${short(m)}`);
      let el = m.el;
      for (let i = 0; i < 6 && el && el !== box; i++, el = el.parentElement) out.push(`    ${desc(el)}`);
      const classes = new Set();
      for (const e of m.el.querySelectorAll("[class]")) for (const c of e.classList) classes.add(c);
      out.push(`    (${m.el.querySelectorAll("*").length} elements inside; classes: ${Array.from(classes).slice(0, 25).join(" ")})`);
    }
    // ChatGPT: the shape of the chat's own data (no message text) and whether
    // each file has a download address.
    const gpt = window.__saviorChatgpt;
    if (platform === "chatgpt" && gpt) {
      out.push("", "chatgpt data:");
      try {
        const { cid, conv } = await gpt.load();
        out.push(`  loaded, ${Object.keys(conv.mapping || {}).length} nodes, top keys: ${Object.keys(conv).slice(0, 30).join(" ")}`);
        for (const line of gpt.shape(conv)) out.push(`  ${line}`);
        const r = gpt.render(conv, "whole", { url: location.href, now: new Date() });
        out.push(`  rendered: ${r.counts.prompts} prompts, ${r.counts.answers} answers, ${r.files.length} files`);
        for (const f of r.files) {
          await gpt.resolve(f, cid);
          out.push(`  file ${f.n}: ${f.kind} ${f.id || f.path} image=${f.image} mime=${f.mime || "-"} -> ${f.url ? "address on " + new URL(f.url).host : f.error}`);
        }
      } catch (e) { out.push(`  FAILED: ${e.message || e}`); }
      out.push("");
    }
    const t0 = Date.now();
    const log = [];
    const { msgs, gaps } = await harvest(adapter, "whole", log, true);
    out.push("", `walk took ${Math.round((Date.now() - t0) / 1000)} s, ${msgs.length} messages, gaps=${gaps}`, ...log);
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, "-").slice(0, 19).toLowerCase();
    const content = `---\nplatform: ${platform}\nmode: diagnose\nsource: ${yamlStr(opts.url || location.href)}\nexported: ${now.toISOString()}\n---\n\n\`\`\`\n${out.join("\n")}\n\`\`\`\n`;
    const prompts = msgs.filter((m) => m.role === "user").length;
    return { ok: true, platform, filename: `savior-diagnose--${stamp}.md`, content,
             counts: { prompts, answers: msgs.length - prompts, saved: msgs.length, gaps } };
  }

  function yamlStr(s) {
    return JSON.stringify(String(s)); // JSON strings are valid YAML double-quoted strings
  }

  window.__saviorExtract = async function (mode, opts = {}) {
    const host = opts.host || location.hostname;
    const [platform, adapter] = pickAdapter(host);
    if (!adapter) return { ok: false, error: `Unknown site: ${host}` };

    const log = [];
    if (mode === "diagnose") return diagnose(platform, adapter, opts);

    // ChatGPT: read the chat's own data (chatgpt.js) instead of the screen. It
    // has every message and names every file. If it fails for any reason, say
    // why and read the screen as before (text only, no files).
    const gpt = window.__saviorChatgpt;
    let note = "";
    if (platform === "chatgpt" && gpt && !opts.noScroll && ["prompts", "last", "whole"].includes(mode)) {
      try {
        const { cid, conv } = await gpt.load();
        const r = gpt.render(conv, mode, { url: opts.url || location.href, now: new Date() });
        for (const f of r.files) await gpt.resolve(f, cid);
        return { ok: true, platform, method: "chatgpt-data", ...r, log };
      } catch (e) {
        note = `ChatGPT data not usable (${e.message || e}). Read the screen instead: text only, no files.`;
        log.push(note);
      }
    }
    const { msgs, gaps } = opts.noScroll ? { msgs: collect(adapter), gaps: null } : await harvest(adapter, mode, log, !!opts.trace);
    const prompts = msgs.filter((m) => m.role === "user");
    const answers = msgs.filter((m) => m.role === "assistant");

    let picked;
    if (mode === "prompts") picked = prompts;
    else if (mode === "last") picked = prompts.slice(-1);
    else if (mode === "whole") picked = msgs;
    else return { ok: false, error: `Unknown mode: ${mode}` };

    if (mode !== "whole" && prompts.length === 0)
      return { ok: false, error: "Found none of your prompts on this page. Nothing saved." };
    if (!picked.length) return { ok: false, error: "Found no messages. Nothing saved." };

    const rawTitle = (document.title || "chat").replace(adapter.titleSuffix, "").trim() || "chat";
    const slug = rawTitle.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 80) || "chat";
    const now = new Date();
    // Lower case: file names are only [a-z0-9._-] (saver.js refuses others; "T" was refused).
    const stamp = now.toISOString().replace(/[:.]/g, "-").slice(0, 19).toLowerCase();

    let md = "---\n";
    md += `title: ${yamlStr(rawTitle)}\n`;
    md += `source: ${yamlStr(opts.url || location.href)}\n`;
    md += `platform: ${platform}\n`;
    md += `mode: ${mode}\n`;
    md += `exported: ${now.toISOString()}\n`;
    md += `prompts_found: ${prompts.length}\n`;
    md += `answers_found: ${answers.length}\n`;
    md += `saved: ${picked.length}\n`;
    md += `gaps: ${gaps === null ? "unknown" : gaps}\n`;
    if (note) md += `method: screen\nnote: ${yamlStr(note)}\n`;
    md += "---\n\n";

    let p = 0, a = 0;
    for (const m of picked) {
      md += m.role === "user" ? `## Prompt ${++p}\n\n` : `## Answer ${++a}\n\n`;
      md += m.text + "\n\n";
    }

    return {
      ok: true,
      platform,
      filename: `${slug}--${mode}--${stamp}.md`,
      content: md,
      counts: { prompts: prompts.length, answers: answers.length, saved: picked.length, gaps },
      log,
      note,
    };
  };
})();
