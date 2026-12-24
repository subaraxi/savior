# Savior

Savior is a browser extension. It saves your own AI chat as a Markdown (`.md`) file on your computer.

For use with ChatGPT, Gemini™, Claude and Qwen. Savior is an independent tool. It is not made by,
endorsed by or linked to OpenAI, Google, Anthropic or Alibaba.

## Install

Savior is not in the Chrome Web Store yet. Install it by hand in Chrome or Brave:

1. On this page, press **Code**, then **Download ZIP**, and unzip it.
2. Open `chrome://extensions` (in Brave: `brave://extensions`).
3. Turn on **Developer mode**.
4. Press **Load unpacked** and choose the unzipped folder (the one with `manifest.json` in it).

## Use

1. Open a chat and click the Savior button in the toolbar.
2. The first time, read the short note and press **I agree**.
3. Choose one:
   - **My prompts only (whole chat)**
   - **My last prompt only**
   - **Whole chat (prompts + answers)**
   - **Diagnose (a file to report a problem)**
4. Keep the Savior window open until it says "Saved".

The file goes to `Downloads/Savior/<site>/`. Savior never replaces an old file.

## Good to know

- Savior saves text only: no pictures and no files.
- For a long chat, it scrolls the page to read all of it. It warns you if something may be missing.
- It reads the page as it is today. If a site changes its page, Savior may miss text. Check important files.
- Version 3.0.0 was tested with made-up chats in Brave, not yet on real signed-in chats.

## Privacy

- Savior reads a chat only when you press a button.
- It makes no network requests. No account, no server, no tracking.
- It asks for three permissions: `activeTab`, `scripting` and `downloads`.
  [Why each one is needed](store/PERMISSIONS.md).

Full text: [privacy policy](store/PRIVACY.md).

## Report a problem

Open an issue on GitHub. Issues are public: never add a saved chat or a screenshot of a private chat.
The Diagnose file has no chat text, but read it before you share it.

## For developers

The tests need only Node:

```bash
for t in bridge clean stitch harvest saver build; do node test/$t-test.js || break; done
```

`node tools/build-store-zip.js` builds the zip in `dist/`. `bridge-server.js` is an old local server;
the extension does not use it any more.

## License

[MIT + NO CLAUDE (MITNC-1.0)](LICENSE). It gives no rights to Anthropic. Read the file for the exact terms.

Gemini is a trademark of Google LLC. ChatGPT, Claude and Qwen are trademarks of their owners.
