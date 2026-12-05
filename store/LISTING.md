# Savior — Chrome Web Store listing texts

Rules used (all read 2026-12-05):
- Description field must not be blank, and must start with a short statement of what the item does:
  https://developer.chrome.com/docs/webstore/cws-dashboard-listing
- No keyword spam: no "Lists of sites/brands/keywords without substantial added value":
  https://developer.chrome.com/docs/webstore/program-policies/policies (Listing Requirements)
- Do not "represent that your product is authorized by, endorsed by, or produced by another company":
  https://developer.chrome.com/docs/webstore/program-policies/impersonation-and-intellectual-property
- Google products: use "for", "for use with" or "compatible with", add ™, and add the attribution line:
  https://developer.chrome.com/docs/webstore/branding

## Name (from manifest.json, max 75 characters)

Savior: save AI chats as Markdown

## Short description (from manifest.json, max 132 characters)

Save your own AI chats as Markdown files on your computer. For use with ChatGPT, Gemini™, Claude and Qwen. Not made by them.

## Long description (paste into "Description")

Savior saves your own AI chat as a Markdown (.md) file on your computer.

Open a chat, click the Savior button, and choose:
• My prompts only (whole chat)
• My last prompt only
• Whole chat (prompts and answers)

The file goes into your Downloads folder, in "Savior". It has a short header (title, date, how many prompts and
answers were found) and then each prompt and answer in order. Markdown is plain text, so you can open it in any
text editor or notes app.

On ChatGPT, Savior also saves the pictures and files in the chat (the ones you uploaded and the ones ChatGPT made)
in a folder next to the .md file. The links in the .md file open these files.

On ChatGPT, Savior reads the chat the same way the ChatGPT page does, with your own login, one chat at a time,
only when you press a button. This is not an official OpenAI API, so it may stop working if ChatGPT changes.
If that happens, Savior falls back to saving the text on the screen and tells you.

For use with ChatGPT, Gemini™, Claude and Qwen. Savior is an independent tool. It is not made by, endorsed by or
linked to OpenAI, Google, Anthropic or Alibaba.

Private by design:
• Savior reads a chat only when you press a button.
• Everything is saved on your computer.
• Nothing is sent to the maker of Savior or to anyone else. No account, no server, no analytics, no ads.

Permissions:
• "Manage your downloads": to save the .md file and its files in your Downloads folder.
• Access to chatgpt.com and its file host: to download the pictures and files of the ChatGPT chat you save.
• Access to the current tab only after you click the button: to read the chat you asked to save.

Gemini is a trademark of Google LLC. Use of this trademark is subject to Google Permissions.
ChatGPT, Claude and Qwen are trademarks of their owners.

## Category

Productivity (pick the closest sub-category the dashboard offers, for example "Tools").
Note: I did not read a Google page that lists the current categories. Check the list in the dashboard.

## Language

English.

## Single purpose (paste into the Privacy practices tab)

Savior has one purpose: save the user's own AI chat from the current tab as a Markdown file (with its pictures and
files on ChatGPT) in the user's Downloads folder, when the user asks for it.

## Images still to make (owner)

| Image | Rule | Status |
|---|---|---|
| Store icon 128x128 PNG, art 96x96 with 16 px transparent border | required | done: `icons/icon128.png` |
| Screenshots, 1280x800 (or 640x400), square corners, at least 1, up to 5 | required | **not made** |
| Small promo tile 440x280 | optional | not made |
| Marquee 1400x560 | optional | not made |

Source: https://developer.chrome.com/docs/webstore/images

Screenshot advice: take them from a chat **made only for the screenshot**, with made-up text. No real names, no
private chats. Show the Savior popup on top of the chat, and the saved .md file open in an editor.
Do not edit the site's look to make it seem like Savior is part of the site.
