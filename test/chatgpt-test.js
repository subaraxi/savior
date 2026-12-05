// node test/chatgpt-test.js — checks how a ChatGPT conversation (its own JSON
// data) becomes Markdown plus a list of files to download. Exit 1 on any failure.
// The JSON shape below is written from memory of ChatGPT's data, NOT copied from
// a real chat. The first real run must confirm it.
global.window = {};
require("../chatgpt.js");
const lib = window.__saviorChatgpt;

const node = (id, parent, message) => ({ id, parent, children: [], message });
const msg = (id, role, content, extra = {}) => ({
  id, author: { role }, content, recipient: "all", metadata: {}, ...extra,
});
const text = (...parts) => ({ content_type: "text", parts });

const conv = {
  title: "Test: Chat / One",
  current_node: "n9",
  mapping: {
    root: node("root", null, null),
    n0: node("n0", "root", msg("m0", "system", text(""), { metadata: { is_visually_hidden_from_conversation: true } })),
    n1: node("n1", "n0", msg("m1", "user",
      { content_type: "multimodal_text", parts: [
        { content_type: "image_asset_pointer", asset_pointer: "file-service://file-IMG1", width: 10, height: 10 },
        "look at this picture and this pdf",
      ] },
      { metadata: { attachments: [
        { id: "file-IMG1", name: "Screen Shot 1.PNG", mime_type: "image/png" },
        { id: "file-PDF1", name: "Rapport été.pdf", mime_type: "application/pdf" },
      ] } })),
    n2: node("n2", "n1", msg("m2", "assistant", { content_type: "thoughts", thoughts: [{ content: "hidden thinking" }] })),
    n3: node("n3", "n2", msg("m3", "assistant", { content_type: "code", text: "print(1)" }, { recipient: "python" })),
    n4: node("n4", "n3", msg("m4", "tool", { content_type: "execution_output", text: "1" })),
    n5: node("n5", "n4", msg("m5", "assistant",
      text("Here is **the file**: [Download it](sandbox:/mnt/data/out put.xlsx) citeturn0search1 done."))),
    n6: node("n6", "n5", msg("m6", "user", text("now draw a cat"))),
    n7: node("n7", "n6", msg("m7", "tool",
      { content_type: "multimodal_text", parts: [
        { content_type: "image_asset_pointer", asset_pointer: "sediment://file_CAT1", width: 5, height: 5 },
      ] })),
    n8: node("n8", "n7", msg("m8", "assistant", text("Here is your cat."))),
    n9: node("n9", "n8", msg("m9", "user", text("thanks"))),
    // An edited-away branch: must not appear.
    nx: node("nx", "n5", msg("mx", "user", text("OLD BRANCH"))),
  },
};

const meta = { url: "https://chatgpt.com/c/abc", now: new Date("2026-11-11T10:00:00Z") };
let fail = 0;
function check(name, ok, detail) {
  if (!ok) fail++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : "\n     " + detail}`);
}

// ---- whole ----
{
  const r = lib.render(conv, "whole", meta);
  check("whole: counts", r.counts.prompts === 3 && r.counts.answers === 2 && r.counts.saved === 5, JSON.stringify(r.counts));
  check("whole: 4 files", r.files.length === 4, JSON.stringify(r.files));
  const f = r.files;
  check("file 1 = uploaded image, attachment name used",
    f[0] && f[0].kind === "file" && f[0].id === "file-IMG1" && f[0].name === "Screen Shot 1.PNG" && f[0].image === true, JSON.stringify(f[0]));
  check("file 2 = uploaded pdf",
    f[1] && f[1].id === "file-PDF1" && f[1].name === "Rapport été.pdf" && f[1].image === false, JSON.stringify(f[1]));
  check("file 3 = sandbox file with its message id",
    f[2] && f[2].kind === "sandbox" && f[2].path === "/mnt/data/out put.xlsx" && f[2].messageId === "m5" && f[2].name === "out put.xlsx", JSON.stringify(f[2]));
  check("file 4 = image ChatGPT made",
    f[3] && f[3].kind === "file" && f[3].id === "file_CAT1" && f[3].image === true, JSON.stringify(f[3]));
  const c = r.content;
  check("image listed once (part + attachment are the same file)", (c.match(/savior-file:1\b/g) || []).length === 1, c);
  check("image link in prompt 1", c.includes("![Screen Shot 1.PNG](savior-file:1)"), c);
  check("pdf link in prompt 1", c.includes("[Rapport été.pdf](savior-file:2)"), c);
  check("sandbox link rewritten", c.includes("[Download it](savior-file:3)") && !c.includes("sandbox:"), c);
  check("cat image is inside Answer 2", /## Answer 2\n\n!\[[^\]]*\]\(savior-file:4\)\n\nHere is your cat\./.test(c), c);
  check("markdown kept", c.includes("**the file**"), c);
  check("citation marks removed", !/[-]/.test(c) && !c.includes("turn0search1"), c);
  check("thinking, code and tool output left out", !c.includes("hidden thinking") && !c.includes("print(1)"), c);
  check("old branch left out", !c.includes("OLD BRANCH"), c);
  check("order", c.indexOf("## Prompt 1") < c.indexOf("## Answer 1") && c.indexOf("## Answer 1") < c.indexOf("## Prompt 2")
    && c.indexOf("## Prompt 2") < c.indexOf("## Answer 2") && c.indexOf("## Answer 2") < c.indexOf("## Prompt 3"), c);
  check("front matter", c.startsWith("---\ntitle: \"Test: Chat / One\"\n") && c.includes("\nmethod: chatgpt-data\n")
    && c.includes("\nprompts_found: 3\n") && c.includes("\ngaps: 0\n"), c.slice(0, 400));
  check("file name", r.filename === "test-chat-one--whole--2026-11-11t10-00-00.md", r.filename);
  check("folder name", r.folder === "test-chat-one--whole--2026-11-11t10-00-00-files", r.folder);
}

// ---- prompts / last ----
{
  const r = lib.render(conv, "prompts", meta);
  check("prompts: 3 saved, only the 2 uploaded files", r.counts.saved === 3 && r.files.length === 2 && !r.content.includes("## Answer"), JSON.stringify(r.counts) + r.files.length);
  const l = lib.render(conv, "last", meta);
  check("last: only 'thanks'", l.counts.saved === 1 && l.files.length === 0 && l.content.includes("thanks") && !l.content.includes("cat"), l.content);
}

// ---- safe names ----
{
  const cases = [
    [["Screen Shot 1.PNG", 1, ""], "01-screen-shot-1.png"],
    [["Rapport été.pdf", 2, ""], "02-rapport-ete.pdf"],
    [["", 4, "image/png"], "04-file.png"],
    [["../../etc/passwd", 5, ""], "05-etc-passwd"],
    [["photo", 6, "image/jpeg; charset=x"], "06-photo.jpg"],
    [["a.pdf", 12, "application/pdf"], "12-a.pdf"],
  ];
  for (const [args, want] of cases) {
    const got = lib.safeName(...args);
    check(`safeName ${JSON.stringify(args)}`, got === want && /^[a-z0-9][a-z0-9._-]*$/.test(got) && !got.includes(".."), `got ${got}, want ${want}`);
  }
}

// ---- finalize ----
{
  const content = "---\nfiles_saved: __SAVED__\nfiles_failed: __FAILED__\n---\n\n![a](savior-file:1)\n[b](savior-file:2)\n[c](savior-file:12)\n";
  const out = lib.finalize(content, "dir-files", [
    { n: 1, name: "01-a.png" }, { n: 2, error: "HTTP 404", label: "b.pdf" }, { n: 12, name: "12-c.pdf" },
  ]);
  check("finalize: links", out.includes("![a](dir-files/01-a.png)") && out.includes("[c](dir-files/12-c.pdf)"), out);
  check("finalize: failed file is named, link removed", out.includes("[b](#file-not-saved-2)") && out.includes("## Files not saved") && out.includes("b.pdf") && out.includes("HTTP 404"), out);
  check("finalize: counts", out.includes("files_saved: 2\n") && out.includes("files_failed: 1\n"), out);
  check("finalize: no token left", !out.includes("savior-file:") && !out.includes("__SAVED__"), out);
}

// ---- bad input ----
{
  let threw = "";
  try { lib.render({ foo: 1 }, "whole", meta); } catch (e) { threw = e.message; }
  check("unknown JSON shape gives a clear error", /mapping/.test(threw), threw);
}

console.log(fail ? `\n${fail} FAILED` : "\nall passed");
process.exit(fail ? 1 : 0);
