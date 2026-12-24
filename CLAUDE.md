# Savior — notes for Claude

Savior is a Manifest V3 browser extension. It saves a chat from Gemini, ChatGPT,
Claude or Qwen as Markdown, by reading the text on the screen.
Since 3.0.0 it does NOT use ChatGPT's private `/backend-api/` any more (owner's
decision, 2026-12-05, because of OpenAI's terms). So no pictures or files. Do not add it back.

## Files
- `manifest.json`, `popup.html`, `popup.js`: the extension and its popup.
- `extractor.js`: reads the chat from the screen, on all four sites.
- `saver.js`: saves the .md with `chrome.downloads`, into `Downloads/Savior/<platform>/`.
  Used since 3.0.0.
- `bridge-server.js`: OLD local Node server (127.0.0.1:38471). Not used by the extension
  any more. Kept, with its test, until the owner confirms the `chrome.downloads` way on a real chat.
- `icons/`: made by `node tools/make-icons.js`.
- `tools/build-store-zip.js`: builds `dist/savior-<version>.zip` for the Chrome Web Store
  (only the extension files). `tools/browser-check.js`: optional real-Chromium check (needs Playwright).
- `store/`: policy check, privacy policy, listing and permission texts. Never in the zip.
- `test/`: plain Node tests, no npm packages.

## Tests (run all six; each must exit 0)
```bash
node test/bridge-test.js
node test/clean-test.js
node test/stitch-test.js
node test/harvest-test.js
node test/saver-test.js
node test/build-test.js
```
A new test must be seen failing without the fix, then passing with it.

## Git and GitHub
- Repo: PUBLIC since 2026-12-24 (everyone sees every push), `github.com/subaraxi/savior`, default branch `main`.
- On the owner's Legion, git pushes with **SSH**: remote `git@github.com:subaraxi/savior.git`.
- On the Legion, Claude runs inside a container without git or gh. Run them on the host:
  `distrobox-host-exec git ...` and `distrobox-host-exec /home/linuxbrew/.linuxbrew/bin/gh ...`.
- In a Claude cloud session there is no SSH key: GitHub access comes from the Claude
  GitHub App. Work on a branch and open a pull request. Never push to `main`, never merge.
- Commits use the no-reply identity set in this repo's config
  (`subaraxi`, `306453632+subaraxi@users.noreply.github.com`). Keep it that way.

## Privacy (hard rule)
- Never commit saved chats, exports, screenshots, diagnose files or any real chat text.
  The owner's saved chats live outside this repo and must stay there.
- Test data must be made up. No real names, emails, IDs, tokens or home paths.
- The extension sends data only to the chat site itself and to the local machine.

## Owner's working rules
- English is the owner's third language: short sentences, simple words.
- Do not say "done", "fixed", "works" or "passes" without proof from the same turn:
  name the command, run it, read the whole output and exit code.
