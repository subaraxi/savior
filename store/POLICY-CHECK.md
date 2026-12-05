# Savior 3.0.0 — Chrome Web Store policy check

All pages below were read on **2026-12-05**, from the live web, in a Claude cloud session.
"Page date" is the "Last updated" date printed on the page. Quotes are copied from the page text.
Nothing here is from memory. Every page in this list could be read (HTTP 200).

Result words: **pass** = Savior was already OK. **fixed** = changed in this pull request.
**fail** = not OK yet; the owner must act. **risk** = allowed by the store rules as far as I can see, but there is a real danger (see the Risks part).

This is a careful reading, not legal advice.

## Policy table

| # | Policy point (source, page date) | What the rule says (quote) | What Savior does now | Result |
|---|---|---|---|---|
| 1 | Program Policies, overview — https://developer.chrome.com/docs/webstore/program-policies/policies (2025-05-22) | "Test your extensions for crashes, broken features, and bugs prior to submission." | Node tests pass. The new save path ran in a real Chromium with made-up files. **The real run on a real ChatGPT chat in Brave is still owed.** | **fail** (until the owner's manual test) |
| 2 | Single purpose — https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines (2024-07-10) | "An extension must have a single purpose that is narrow and easy to understand." | One purpose: save your own chat as Markdown. The 4 buttons are ways of doing that one thing. "Diagnose" saves a report about the same reading job. | pass |
| 3 | Single purpose FAQ — https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq (2024-07-10) | "Excessive permissions unrelated to your extension's single purpose will be viewed as enabling unrelated functionalities" | Every permission is for reading or saving the chat (see `store/PERMISSIONS.md`). | pass |
| 4 | Minimum functionality — https://developer.chrome.com/docs/webstore/program-policies/minimum-functionality (2022-11-01) | "Extensions with broken functionality—such as dead sites or non-functioning features—are not allowed." | Works on its own, no other app needed. Old version needed a local Node server, which store users cannot run. | **fixed** (saving now uses `chrome.downloads`) |
| 5 | Use of permissions — https://developer.chrome.com/docs/webstore/program-policies/permissions (2022-11-01) | "Request access to the narrowest permissions necessary to implement your Product's features or services." | Removed host access to 127.0.0.1, gemini.google.com, claude.ai, chat.qwen.ai (activeTab is enough there). Added `downloads`. Kept chatgpt.com + oaiusercontent.com for file downloads. | **fixed** (Gemini/Claude/Qwen with activeTab only: real test owed) |
| 6 | activeTab — https://developer.chrome.com/docs/extensions/develop/concepts/activeTab (2012-09-21) | "Call scripting.insertCSS() or scripting.executeScript() on that tab if the "scripting" permission is also declared" | Savior runs its reader with `scripting.executeScript` right after the user opens the popup ("Executing an action"). | pass |
| 7 | API use — Program Policies (2025-05-22) | "Extensions must use existing Chrome APIs for their designated use case." | Saving files now uses Chrome's `chrome.downloads` API, made for this. | **fixed** |
| 8 | Privacy policy — https://developer.chrome.com/docs/webstore/program-policies/privacy (2022-11-01) | "If your Product handles any user data, then you must post an accurate and up to date privacy policy." | Text written: `store/PRIVACY.md`. **No public address yet** (repo is private). | **fail** (owner: pick a host, see Risk 2) |
| 9 | Local data counts — User Data FAQ #3 — https://developer.chrome.com/docs/webstore/program-policies/user-data-faq (2016-04-23) | "Extensions are required to disclose how they handle user data, even when data is processed or stored locally on a user's device" | Savior reads chats, saves them locally. Declared in `PRIVACY.md` and `PRIVACY-PRACTICES.md`. | **fixed** |
| 10 | Disclosure + consent — https://developer.chrome.com/docs/webstore/program-policies/disclosure-requirements (2022-11-01), and User Data FAQ #10 | "Prominently disclose what user data will be collected and how it will be used." / "Obtain the user's affirmative and informed consent for such use." FAQ #10: "The prominent disclosure and consent must occur within the Product's user interface." | New first screen in the popup: what is read, where it is saved, that nothing is sent. Button "I agree". The Save buttons appear only after that. Checked in a real Chromium. | **fixed** |
| 11 | Limited Use — https://developer.chrome.com/docs/webstore/program-policies/limited-use (2022-11-01) | "Extensions may only collect, use, or transmit user data that is necessary for the extension's disclosed single purpose" | Data is used only to write the file. Nothing is sent to the developer or third parties. | pass |
| 12 | Limited Use statement — same page | "An affirmative statement that your use of the data complies with the Limited Use restrictions must be disclosed on a website belonging to your extension" | Statement is in `store/PRIVACY.md` ("Limited Use" section). Needs the public address (row 8). | **fixed** (text) / fail (address) |
| 13 | Handling / secure transfer — Program Policies (2025-05-22) | "If your product collects any user data, it must handle the user data securely, including transmitting it via modern cryptography." | The only network requests go to `https://chatgpt.com` and `https://*.oaiusercontent.com` (HTTPS), or to the chat page itself. The old `http://127.0.0.1` bridge is gone from the store build. | pass |
| 14 | Privacy practices tab — https://developer.chrome.com/docs/webstore/cws-dashboard-privacy (2020-06-12) | "Extensions that call remote code and do not declare and justify it using the field shown above will be rejected." | Answers ready in `store/PRIVACY-PRACTICES.md`: single purpose, each permission, "no remote code", data boxes, 3 certifications. | **fixed** |
| 15 | Manifest V3 / remote code — https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements (2024-04-03) | "Including a <script> tag that points to a resource that is not within the extension's package" and "Using JavaScript's eval() method or other mechanisms to execute a string fetched from a remote source" are violations. | All code is in the package. No `eval`, no `new Function`, no web `<script>`. `test/build-test.js` checks the built zip. | pass |
| 16 | Code readability — Program Policies (2025-05-22) | "Developers must not obfuscate code or conceal functionality of their extension." | Plain, commented source. Not minified. | pass |
| 17 | Impersonation — https://developer.chrome.com/docs/webstore/program-policies/impersonation-and-intellectual-property (2022-11-01) | "don't represent that your product is authorized by, endorsed by, or produced by another company or organization, if that is not the case." | Name "Savior: save AI chats as Markdown". Description says "For use with ... Not made by them." Long description says "independent tool ... not made by, endorsed by or linked to OpenAI, Google, Anthropic or Alibaba". Icon is original (blue square, arrow into tray). No site logos. | **fixed** |
| 18 | Google trademarks — https://developer.chrome.com/docs/webstore/branding (2018-06-11) | "make reference to that Google product by using the text "for", "for use with", or "compatible with", and be sure to include the ™ symbol with the Google trademark." | "For use with ... Gemini™" in the manifest description and long description. Attribution line "Gemini is a trademark of Google LLC. Use of this trademark is subject to Google Permissions." in `LISTING.md`. | **fixed** |
| 19 | Others' trademarks — Impersonation & IP page (2022-11-01) | "Don't infringe on the intellectual property rights of others, including patent, trademark, trade secret, copyright, and other proprietary rights." | ChatGPT, Claude, Qwen are named only to say what Savior works with. Line "trademarks of their owners" added. | pass |
| 20 | Keyword spam — Program Policies, Listing Requirements (2025-05-22) | "Lists of sites/brands/keywords without substantial added value" and "Unnatural repetition of the same keyword more than 5 times" are keyword spam. | The 4 site names appear because Savior really works on those 4 sites, in one sentence. No long lists. | pass |
| 21 | Misleading behavior — Program Policies (2025-05-22) | "Descriptions of your product must directly state the functionality so that users have a clear understanding of the product they are adding." | Description says exactly what it does and what the permissions are for. | pass |
| 22 | Unauthorized access — Program Policies, Malicious and Prohibited Products (2025-05-22) | "Do not facilitate unauthorized access to content on websites, such as circumventing paywalls or login restrictions." | Savior only reads chats the user is already logged in to and can already see. It does not get around any login. | pass (but see Risk 1 about ChatGPT's own terms) |
| 23 | Listing requirements — Program Policies (2025-05-22) | "If your product has a blank description field or is missing an icon or screenshots, it will be rejected." | Description: written (`LISTING.md`). Icon: done. **Screenshots: not made.** | **fail** (owner: make 1–5 screenshots) |
| 24 | Store icon — https://developer.chrome.com/docs/webstore/images (2018-06-11) | "You must provide a 128x128-pixel extension icon image in the ZIP file" / "The actual icon size should be 96x96 (for square icons); an additional 16 pixels per side should be transparent padding" / "The image must be in PNG format." | `icons/icon128.png`: 128x128 PNG, art in the middle 96x96, transparent border. Checked by `test/build-test.js` (size) and by eye. | **fixed** |
| 25 | Manifest icons — https://developer.chrome.com/docs/extensions/develop/ui/configure-icons (2024-02-16) | Lists 16x16, 32x32, 48x48, 128x128 and "Register icons in the manifest under the "icons" key." | All four sizes in `icons/` and in `manifest.json`. | **fixed** |
| 26 | Screenshots — Images page (2018-06-11) | "You must provide at least 1—and preferably the maximum allowed 5—screenshots" / "1280x800 or 640x400 pixels" | Not made. Must show the real use; must not contain private chats. | **fail** (owner) |
| 27 | Promo tile — Images page (2018-06-11) | "Small: 440x280 pixels" (optional) | Not made. Optional. | — (optional) |
| 28 | Manifest name — https://developer.chrome.com/docs/extensions/reference/manifest/name (2013-05-12) | "maximum of 75 characters" | 33 characters. | pass |
| 29 | Manifest description — https://developer.chrome.com/docs/extensions/reference/manifest/description (2013-05-12) | "no more than 132 characters" | 124 characters. Checked by `test/build-test.js`. | pass |
| 30 | Store listing tab — https://developer.chrome.com/docs/webstore/cws-dashboard-listing (2020-12-07) | "Start your description with a concise statement of what your item does" | Long description starts with "Savior saves your own AI chat as a Markdown (.md) file on your computer." | **fixed** |
| 31 | Spam / duplicates — https://developer.chrome.com/docs/webstore/program-policies/spam-and-abuse (2022-11-01) | "We don't allow any developer ... to submit multiple extensions that provide duplicate experiences" | One extension. | pass |
| 32 | 2-Step Verification — Program Policies (2025-05-22) | "2-Step Verification is required for all developer accounts prior to publishing an extension" | Owner's Google account. Not something code can do. | owner action |
| 33 | Contact / support — Program Policies (2025-05-22) | "Verify that your contact information is correct" / "Provide meaningful customer support for your extension." | Privacy policy has a placeholder for a contact address. | **fail** (owner: add a contact) |
| 34 | Downloads API — https://developer.chrome.com/docs/extensions/reference/api/downloads (2026-10-29) | `filename`: "A file path relative to the Downloads directory ... possibly containing subdirectories. Absolute paths, empty paths, and paths containing back-references ".." will cause an error." / `uniquify`: "the filename is changed to include a counter before the filename extension." | Savior refuses bad names itself first (same rules as the old bridge), saves with `uniquify` (never overwrites), then reads back the real file name and links to it. | **fixed** |
| 35 | Permission warnings — https://developer.chrome.com/docs/extensions/reference/permissions-list (2026-09-09) | `downloads`: "Warning displayed: Manage your downloads." | Explained in the listing text. | pass |
| 36 | Third-party site terms (OpenAI) — https://openai.com/policies/terms-of-use/ (effective January 1, 2026) | "Automatically or programmatically extract data or Output (defined below)." | ChatGPT part reads ChatGPT's private `/backend-api/` with the user's login. | **risk, accepted** (decision A, with safeguards) — see Risk 1 |

## Risk 1: ChatGPT's private `/backend-api/`

### What Savior does

`chatgpt.js` runs inside the user's own logged-in chatgpt.com tab. When the user presses a button, it:

1. asks `/api/auth/session` for the user's session token,
2. reads `/backend-api/conversation/<id>` (the chat's own data),
3. asks `/backend-api/files/download/<id>` (and similar) for each file's download address.

This is **not an official API**. OpenAI does not document it. It can change at any time and break Savior.
When it fails, Savior falls back to reading the screen (text only, no files) and says so.

### What OpenAI's Terms of Use say

Source: https://openai.com/policies/terms-of-use/ — "Effective: January 1, 2026" — read 2026-12-05.
(The "Rest of World" version, https://openai.com/policies/row-terms-of-use/, has the same three lines.)

Under "What you cannot do":
> "Automatically or programmatically extract data or Output (defined below)."

> "Interfere with or disrupt our Services, including circumvent any rate limits or restrictions or bypass any protective measures or safety mitigations we put on our Services."

> "Attempt to or assist anyone to reverse engineer, decompile or discover the source code or underlying components of our Services"

On the other side, under "Ownership of content":
> "you (a) retain your ownership rights in Input and (b) own the Output."

And OpenAI has its own official export (https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data, read 2026-12-05):
> "ChatGPT provides two ways to request a copy of your data"

### My reading, plainly

- **For OpenAI:** yes, this could be a problem. Savior programmatically extracts the user's chat data and Output.
  That matches the words "Automatically or programmatically extract data or Output", even though it is the user's
  own chat, one chat at a time, only when the user asks. Owning the Output does not clearly cancel that rule.
  The risk falls first on **the user's account** (it is their account that agrees to these terms), and on Savior
  if OpenAI complains. I see no sign that Savior gets around rate limits or protections: it makes a few normal
  requests per save (1 for the chat, 1–2 per file).
- **For the store review:** no Chrome Web Store rule I read forbids using a site's private API. The store rule
  about websites is about "unauthorized access", "circumventing paywalls or login restrictions" (row 22) — Savior
  does not do that. But: (a) a reviewer will see code that reads a login token and sends it as `Authorization: Bearer`.
  That is why the privacy texts explain it, and why "Authentication information" is ticked. (b) If OpenAI files a
  complaint, Google can remove the extension. (c) If OpenAI changes `/backend-api/`, the ChatGPT files feature
  breaks, and broken features are against "Minimum functionality" (row 4) until fixed.
- Screen reading (the fallback, and the Gemini/Claude/Qwen readers) is **also** programmatic extraction in a
  wide sense. I did not read Google's, Anthropic's or Alibaba's terms for Gemini, Claude and Qwen. They may have
  similar lines. **Not checked.**

### Evidence from the store (read 2026-12-05)

Other ChatGPT exporters are **live on the Chrome Web Store today** and work the same way (the user's own
ChatGPT session, ChatGPT's own web data):

| Extension (store page) | Users | Version, updated | What its listing says |
|---|---|---|---|
| Chat Exporter — https://chromewebstore.google.com/detail/chat-exporter/agbobcaniclgancdkelihaoopoflogad | 38 | 0.1.0, June 11, 2026 | "ChatGPT web backend routes are private and may change." / "Does not persist bearer tokens." / "This extension is not affiliated with, endorsed by, or produced by OpenAI." |
| ChatGPT Exporter — https://chromewebstore.google.com/detail/chatgpt-exporter/ambnlppcgbggjhmckhfhilglaaicehkg | 414 | 3.7.2, July 9, 2026 | "Export complete ChatGPT conversations with images and files from your current ChatGPT session." |
| ChatGPT Export — https://chromewebstore.google.com/detail/chatgpt-export/mfocmfdllnjgdjandfjifmokjenhmlbe | 22 | 0.1.0, April 24, 2026 | "it reads conversation data and related page-context values only to call same-origin ChatGPT endpoints required for export" |
| ExportGPT — https://chromewebstore.google.com/detail/exportgpt-export-chatgpt/jamcijfplmgbngnppdhmbbogjebgfimn | 20K | 2.4, December 2, 2026 | The store marks it "Featured" and says "The publisher has a good record with no history of violations." |

So Google's review **does accept** extensions that openly say they use ChatGPT's private web routes. One of them
has 20,000 users, a "Featured" badge, and an update three days ago.

I also searched the web for OpenAI acting against such exporters (cease-and-desist letters, takedowns, account
bans for exporting). **I found none.** The only ban story I found was about a tool sending many requests very
fast through an unofficial bridge, not about saving one chat. Not finding something is not proof that it never
happened.

OpenAI's official API does not let a normal user read their own ChatGPT chats. The Compliance API is only for
ChatGPT Enterprise and Edu workspaces (help.openai.com article 9261474, seen in search results only).

### Decision: A — keep the live ChatGPT reader, with safeguards

Why this is the smart choice:
- It is Savior's main value (files and pictures, every message). Screen reading (B) loses that.
- The store accepts the same design today (table above). The store risk is low.
- The real risk is OpenAI's wording "programmatically extract". The way to keep it small is to behave like a
  person saving one chat, not like a scraper.
- The owner rejected the official-export option (C). It is dropped.

Safeguards — what Savior does now, and must keep doing:
1. Runs **only when the user presses a button**. Never in the background.
2. **One chat at a time.** No "export all chats" button. Bulk export is what looks like scraping: do not add it.
3. **Few requests:** per save, 1 login check and 1 for the chat; per file, up to 2 address lookups and up to
   2 download tries (popup, then page). No retry loops, no waiting and trying again. If ChatGPT says "too many
   requests" (HTTP 429), that file fails and the user sees why.
4. The login token is **never saved** and goes **only to chatgpt.com**.
5. Says plainly, in the listing: it uses ChatGPT's own web data, not an official API, and may stop working.
   And Savior is not made by OpenAI. (Done in `LISTING.md`.)
6. If the private API breaks, Savior already falls back to reading the screen (text only) and says so.
7. Exit plan: if OpenAI ever asks to stop, remove the `/backend-api/` part at once (store build reads the
   screen only). This is the exit plan, not the plan.

Other options, for the record: B (screen only): exit plan only. C (official export): dropped by the owner.
D (unlisted first): optional soft start. E (ask OpenAI): optional; a "no" would force the exit plan.

## Risk 2: the privacy policy needs a public address

The store needs a link to the privacy policy (row 8).

**Update:** the owner will make this repo public. Then a public link is easy and free:
- simplest: the file on GitHub, after this pull request is merged:
  `https://github.com/subaraxi/savior/blob/main/store/PRIVACY.md`
- or GitHub Pages from the public repo. From https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages (read 2026-12-05):
  > "GitHub Pages is available in public repositories with GitHub Free"

Before making the repo public, check (CLAUDE.md privacy rule):
- all files and all history: no saved chats, no real names, emails, IDs, tokens or home paths;
- `test/clean-test.js` has a few prompt lines described as "seen in real exports". If they are the owner's
  real words, replace them with made-up text first. Git history keeps old text, so decide before going public.

## What is still owed before submitting (owner)

1. The real manual test in Brave (in the pull request). Until then, the new save path is only proven with
   Node tests and with made-up files in Chromium.
2. Risk 1 is decided: option A with safeguards. Keep the safeguards.
3. Make the repo public (after the privacy check in Risk 2), use the PRIVACY.md link, and add a contact address in it.
4. Make 1–5 screenshots (1280x800), with made-up chats only.
5. 2-Step Verification on the developer account.
