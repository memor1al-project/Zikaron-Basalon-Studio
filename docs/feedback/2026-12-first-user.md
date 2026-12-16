# Feedback round: first user (December 2026)

A family member tried the Collection wizard in Hebrew, end to end, and sent six points. Overall verdict, paraphrased:
the tool is "really cool and helps a lot", and it does take an investment of effort.

The screenshot attached to the original message was not available when this was worked on. The contrast fix below is
therefore global rather than aimed at one element.

| # | Feedback (translated) | Root cause | What changed | Status |
|---|---|---|---|---|
| 1 | Uploading from Google Drive gave an error. Choosing files rather than a folder only accepted a folder; later, files worked. | (a) "Choose files directly" had `webkitdirectory` on its input, so the OS picker accepted folders only. (b) The Drive token was cached forever; Google tokens expire after about an hour, so Drive calls later failed with 401. Failed thumbnail fetches were also cached forever. (c) The Drive picker only offered "use this folder", and its errors were raw English codes. | Files card picks files; "This device" falls back to a folder input where the browser lacks the folder API; Drive token expiry and refresh with one retry on 401; translated, specific Drive errors; tick individual Drive files; resume remembers the chosen files. See [agents/drive-connect.md](../agents/drive-connect.md). | fixed |
| 2 | Text under the family tree is too light against the background, hard to read. | `--ink-soft` (all secondary text) at oklch 45% on the cream background: about 5.6:1, legal but faint at 12–13px Hebrew. | `--ink-soft` darkened to oklch 38% (about 7:1), everywhere. | fixed |
| 3 | Couldn't see how to add videos. Can I add links? Grandma's testimony is on YouTube, not a file. | Materials could only be files (local or Drive). | New "Add a link" tile. YouTube links play inside the material panel (privacy-enhanced `youtube-nocookie.com`); other links open in a new tab. Links are saved with the story. See [agents/link-materials.md](../agents/link-materials.md). | fixed |
| 4 | The presentation is really good, but headings are partly English and partly Hebrew. | The deck and article took section titles and questions from the English question bank without translating them, and hard-coded fixed strings in English. The deck was never set to right-to-left. | Deck, article and examples follow the interface language and direction. See [agents/products-i18n.md](../agents/products-i18n.md). Still open: on `/he/.../story` the example story's section titles, and the deck and article exported from there, are still partly English; tracked by two `test.fail()` specs in `app/e2e/story-products.spec.ts`. | fixed for the family's own story; **example story still partly English** |
| 5 | The article downloaded but wouldn't open. | It was a Markdown `.md` file, which ordinary computers and phones don't open. | The article downloads as an `.html` page that opens in any browser and in Word, right-to-left in Hebrew. | fixed |
| 6 | The guided-interview questions read well, but someone else should look at them too. | Not a bug: a review request. | Needs a second Hebrew reader from the organisation to review the interview questions in `he.json` (the `storySections` keys). | **open: needs a reviewer** |

## Verification
Each fix has unit tests beside the code, and the flows have Playwright specs in `app/e2e/` (see
[agents/test-coverage.md](../agents/test-coverage.md)). On 2026-12-16: 413 unit tests passed, plus 3 expected failures
that mark source bugs. The e2e suite passed 20 public specs and 8 specs run against the Firebase emulators. Coverage rose from 0 to 47.7% of lines.
