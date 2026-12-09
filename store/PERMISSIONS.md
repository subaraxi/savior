# Savior 3.0.0 — permissions

Rule (Chrome Web Store, "Use of Permissions", read 2026-12-05):
> "Request access to the narrowest permissions necessary to implement your Product's features or services."
> Source: https://developer.chrome.com/docs/webstore/program-policies/permissions

## What the store version asks for

Only three permissions. **No host permissions.**

| Permission | Why Savior needs it | Text to paste in the dashboard ("Permission justification") |
|---|---|---|
| `activeTab` | Savior only works on the tab you are looking at, and only after you click its toolbar button. Then it may run its reader in that tab. No access to other tabs or sites. | "Savior reads the chat in the current tab only after the user clicks the toolbar button and then a Save button. activeTab gives this one-time access without access to other tabs or sites." |
| `scripting` | To run Savior's own reader (`extractor.js`, inside the package) in that tab. | "Used with activeTab to run Savior's own packaged script (no remote code) in the current chat tab, to read the text of the chat the user asked to save." |
| `downloads` | To save the `.md` file into the Downloads folder, under `Savior/<site>/`. Chrome shows: "Manage your downloads". | "Used to save the chat as a Markdown file into the user's Downloads folder (Downloads/Savior/...). This is the whole purpose of the extension. Savior does not read, open, change or delete any other download. While it saves, it listens to onDeterminingFilename only to keep the name of its own file; for any other download it suggests nothing." |

Remote code: **none**. Every script is in the package. No `eval`, no `new Function`, no `<script>` from the web.
Network requests: **none**. The packaged code has no `fetch`, `XMLHttpRequest` or `WebSocket`.
`test/build-test.js` checks the built zip (remote code, host permissions, no ChatGPT private API).

## What was removed (version 2.1 → 3.0)

| Removed | Why it is not needed any more |
|---|---|
| host `http://127.0.0.1:38471/*` | The local bridge (`bridge-server.js`) is not used. Saving goes through `chrome.downloads`. |
| host `https://chatgpt.com/*` | The ChatGPT private-API reader (`chatgpt.js`) was removed (owner's decision, because of OpenAI's terms). ChatGPT is now read from the screen, like the other sites. |
| host `https://*.oaiusercontent.com/*` | Was only for downloading ChatGPT pictures and files. That feature is gone. |
| host `https://gemini.google.com/*`, `https://claude.ai/*`, `https://chat.qwen.ai/*` | Savior only reads the screen. `activeTab` + `scripting` is enough, after the user clicks the button. |

Source for "activeTab is enough to run a script": https://developer.chrome.com/docs/extensions/develop/concepts/activeTab (read 2026-12-05):
> "Call scripting.insertCSS() or scripting.executeScript() on that tab if the "scripting" permission is also declared"
> and opening the toolbar button ("Executing an action") turns activeTab on.

**Not tested on the real sites yet.** The owner's manual test (see the pull request) checks all four sites.

Not used: `storage` (the one "I agree" flag is kept in the popup's own `localStorage`), `tabs`, `<all_urls>`,
`downloads.open`, `downloads.ui`, background service worker, content scripts.
