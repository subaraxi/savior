# Savior — notes for Claude

Savior is a Manifest V3 browser extension. It saves a chat from Gemini, ChatGPT,
Claude or Qwen as Markdown. On ChatGPT it also saves the pictures and files
(uploaded by the user, or made by ChatGPT).

## Files
- `manifest.json`, `popup.html`, `popup.js`: the extension and its popup.
- `chatgpt.js`: reads a ChatGPT chat from ChatGPT's own data (not an official API).
- `extractor.js`: reads the other sites from the screen; falls back for ChatGPT.
- `bridge-server.js`: small local Node server (127.0.0.1:38471) that writes files to disk.
- `test/`: plain Node tests, no npm packages.

## Tests (run all four; each must exit 0)
```bash
node test/chatgpt-test.js
node test/bridge-test.js
node test/clean-test.js
node test/stitch-test.js
```
A new test must be seen failing without the fix, then passing with it.

## Git and GitHub
- Repo: private, `github.com/subaraxi/savior`, default branch `main`.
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
