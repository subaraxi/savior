# Savior — answers for the "Privacy practices" tab

Page that describes this tab (read 2026-12-05, page dated 2020-06-12):
https://developer.chrome.com/docs/webstore/cws-dashboard-privacy
The data checkboxes below are copied from the screenshot on that page. The live dashboard may differ a little.

Important rule (User Data FAQ, read 2026-12-05, https://developer.chrome.com/docs/webstore/program-policies/user-data-faq):
> "Extensions are required to disclose how they handle user data, even when data is processed or stored locally on a user's device and is not transmitted to external servers or third parties."

So Savior must declare what it reads, even though nothing leaves the computer.

## 1. Single purpose description

Savior has one purpose: save the user's own AI chat from the current tab as a Markdown file in the user's
Downloads folder, when the user asks for it.

## 2. Permission justification

Copy each text from `store/PERMISSIONS.md` (column "Text to paste in the dashboard"):
`activeTab`, `scripting`, `downloads`. (No host permissions.)

## 3. Remote code

Choose: **"No, I am not using remote code."**
True for 3.0.0: every script is in the package. `test/build-test.js` checks the built zip for `eval`,
`new Function`, string timers and `<script src="http...">`.

## 4. Data usage — "What personal and sensitive data do you plan to collect from users now or in the future?"

Savior sends nothing to the developer. But by Google's rule above, data it reads and saves on the device counts.

| Checkbox | Tick? | Why |
|---|---|---|
| Personally identifiable information | No | Savior does not ask for or look for name, address, email, age or ID numbers. (A chat may contain them if the user wrote them. Savior does not pick them out.) |
| Health information | No | Not read on purpose. |
| Financial and payment information | No | Not read. |
| Authentication information | No | Savior does not read logins, passwords or tokens. It only reads the text on the screen. |
| Personal communications | **Yes** | The chat messages themselves ("text or chat messages"). |
| Location | No | Not read. |
| Web history | No | Savior saves the address of the one chat page being saved, inside the file. It does not read history. |
| User activity | No | No click, scroll or key logging. (The reader scrolls the chat page itself to load older messages; it does not record what the user does.) |
| Website content | **Yes** | The text of the chat page. |

## 5. Certifications (tick all three; all are true)

- [x] I do not sell user data to third parties
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

## 6. Privacy policy URL

Needed: Savior handles user data (see the FAQ quote above, and FAQ #14: "This policy requires all Products that
handle user information to post a privacy policy.").

The text is ready in `store/PRIVACY.md`. When the repo is public and this PR is merged, use
`https://github.com/subaraxi/savior/blob/main/store/PRIVACY.md` (or a GitHub Pages address).
See `store/POLICY-CHECK.md`, "Risk 2".
