# Savior 3.0.0 — permissions

Rule (Chrome Web Store, "Use of Permissions", read 2026-12-05):
> "Request access to the narrowest permissions necessary to implement your Product's features or services."
> Source: https://developer.chrome.com/docs/webstore/program-policies/permissions

## What the store version asks for

| Permission | Why Savior needs it | Text to paste in the dashboard ("Permission justification") |
|---|---|---|
| `activeTab` | Savior only works on the tab you are looking at, and only after you click its toolbar button. Then it may run its reader in that tab. No access to other tabs. | "Savior reads the chat in the current tab only after the user clicks the toolbar button and then a Save button. activeTab gives this one-time access without access to other tabs or sites." |
| `scripting` | To run Savior's own reader (`chatgpt.js`, `extractor.js`, both inside the package) in that tab. | "Used with activeTab to run Savior's own packaged script (no remote code) in the current chat tab, to read the chat the user asked to save." |
| `downloads` | To save the `.md` file and its files into the Downloads folder, under `Savior/<site>/`. Chrome shows: "Manage your downloads". | "Used to save the chat as a Markdown file, plus its pictures and files, into the user's Downloads folder (Downloads/Savior/...). This is the whole purpose of the extension. Savior does not read, open, change or delete any other download." |
| host `https://chatgpt.com/*` | On ChatGPT, the popup downloads the chat's pictures and files from the address ChatGPT gives. It uses the login that is already in the browser. | "On chatgpt.com the popup downloads the pictures and files of the chat the user is saving, from the addresses chatgpt.com returns, with the user's existing login. Nothing is sent anywhere else." |
| host `https://*.oaiusercontent.com/*` | ChatGPT keeps uploaded and generated files on this file host. Without it, the popup cannot download them. | "ChatGPT serves the chat's pictures and files from this host. Savior downloads them only when the user saves a ChatGPT chat, and only the files of that chat." |

Remote code: **none**. Every script is in the package. No `eval`, no `new Function`, no `<script>` from the web.
`test/build-test.js` checks this on the built zip.

## What was removed (version 2.1 → 3.0)

| Removed | Why it is not needed any more |
|---|---|
| host `http://127.0.0.1:38471/*` | The local bridge (`bridge-server.js`) is not used. Saving now goes through `chrome.downloads`. |
| host `https://gemini.google.com/*` | Savior only reads the screen there. `activeTab` + `scripting` is enough, after the user clicks the button. |
| host `https://claude.ai/*` | Same as Gemini. |
| host `https://chat.qwen.ai/*` | Same as Gemini. |

Source for "activeTab is enough to run a script": https://developer.chrome.com/docs/extensions/develop/concepts/activeTab (read 2026-12-05):
> "Call scripting.insertCSS() or scripting.executeScript() on that tab if the "scripting" permission is also declared"
> and opening the toolbar button ("Executing an action") turns activeTab on.

**Not tested on the real sites yet.** The owner's manual test (see the pull request) checks Gemini, Claude and Qwen once each.

## Kept on purpose, and why not smaller

- `chatgpt.com` host permission: `activeTab` gives access to the tab. The activeTab page does not say it also lets the
  popup page itself fetch from that site. The proven run (2026-11-11) used this permission. Removing it could break the
  file downloads, so it stays until a real test shows it is not needed.
- `*.oaiusercontent.com`: this is not the tab's site, so `activeTab` never covers it.
- Not used: `storage` (the one "I agree" flag is kept in the popup's own `localStorage`), `tabs`, `<all_urls>`,
  `downloads.open`, `downloads.ui`, background service worker, content scripts.
