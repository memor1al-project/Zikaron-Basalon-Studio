# Lead (main session)

## Goal
Fix the first user's feedback ([docs/feedback/2026-12-first-user.md](../feedback/2026-12-first-user.md)). Give the
app its first automated tests (unit, component, e2e) with a coverage measure, wired into CI. Leave the work
documented so any session can continue it.

## Tasks
- [x] Triage the six feedback points to root causes (2026-12-16)
- [x] Shared test infra: Vitest + `@vitest/coverage-v8` + jsdom + Testing Library + fake-indexeddb + Playwright;
      `app/vitest.config.ts`, `app/src/test/setup.ts`, scripts `test`, `test:watch`, `test:coverage`, `test:e2e`
- [x] Feedback 2: `--ink-soft` darkened in `app/src/index.css` (lead, one line)
- [x] Spawn four Sonnet agents with disjoint files: `drive-connect`, `link-materials`, `products-i18n`,
      `test-coverage`
- [x] Agent docs: `CLAUDE.md`, `docs/agents/*`, `docs/feedback/*`
- [x] Review each agent's diff; merge the translation scratch files into `he.json`; run
      `node scripts/i18n-catalog.mjs`
- [x] Full pipeline green: `npx tsc -b && npm run lint && npm run test:coverage && npm run test:e2e && npm run build`
- [x] Release note in `app/src/releases/` (0.12.0)
- [x] Commit, push, open PR (user authorized 2026-12-16)
- [ ] Fix the source bugs the test-coverage agent found (Discoveries below); each has an `it.fails` / `test.fail`
      or a note
- [ ] Feedback 6: someone at Zikaron BaSalon reviews the interview question wording

## Status
All four agents merged. Pipeline green on 2026-12-16: tsc clean, lint 0 errors, 46 files / 413 tests + 3 expected
fails, coverage statements 47.6% / branches 39.0% / functions 40.0% / lines 47.7% (from 0), e2e 20 public + 8
emulator specs pass, build OK. Committed on `fix/first-user-feedback` and opened as a PR.

**Exact next step:** watch the PR's CI (the new `e2e` job has not run on GitHub yet). Merge it once green (user authorized
2026-12-16). Then work through the remaining source bugs in Discoveries.

## Discoveries
- There were no tests at all before 2026-12-16. CI only ran type-check, build and lint.
- The collection wizard is behind Firebase Auth (`app/src/app/guards.tsx`). The presentation, resources, tutorial
  and sign-in routes are public, which is where e2e can start without emulators.
- The machine has `firebase` CLI and Java 11. Current firebase-tools emulators may want a newer Java (see
  test-coverage.md for what was found).
- The CSP in `firebase.json` already allows `youtube-nocookie.com` frames and `i.ytimg.com` images, so link
  materials need no CSP change.
- Source bugs found by `test-coverage` (not fixed, see [test-coverage.md](test-coverage.md)):
  GEDCOM `CONC` loses a leading space (`gedcom.ts:125`); `reportStore.selectorFor` emits an unmatched selector;
  `removeLocalMaterialImpl` keeps `extracted_text`; `completeEmailSignInIfPresent` is never called (email-link
  sign-in does nothing); nested `<a>` in `AppSidebar`; `firestore.rules` `get()` on a missing parent story doc gives
  "Null value error" on `/profile`; the "Saved." note in `StorySectionPage.tsx:205` isn't translated. (The Hebrew
  gaps in the example story and its exports were fixed 2026-12-16.)
- This drive writes `._*` AppleDouble stubs. Vitest, Playwright and the i18n catalog ignore them; before
  `npx tsc -b` run `find app/src app/e2e -name '._*' -delete`.
- The firestore emulator needs Java 21: `JAVA_HOME=/opt/homebrew/opt/openjdk@21`.
- The feedback's screenshot was never available. Contrast was fixed globally instead of for one element.

## Log
- 2026-12-16: triaged feedback; set up test infra; darkened `--ink-soft`; spawned the four agents in parallel; wrote
  CLAUDE.md, docs/agents and docs/feedback.
- 2026-12-16: `drive-connect` done (22 tests). Reviewed the driveApi/driveErrors diff: OK. Known limit, accepted: the
  retry after a 401 opens Google's popup outside a click and may be blocked; the user then gets the translated
  "allow pop-ups" message.
- 2026-12-16: `link-materials` done (58 tests). Reviewed parseMaterialLink (http/https only, credentials rejected,
  YouTube canonicalised) and LinkPreview: OK.
- 2026-12-16: merged i18n-drive.json and i18n-links.json into he.json (30 strings, no clashes). Waiting for
  `products-i18n` and `test-coverage`.
- 2026-12-16: `products-i18n` done (12 tests). Reviewed articleModel escaping (escape first, then link http(s) only):
  OK. Merged i18n-products.json (22 strings). Removed its temporary `__fixtures__/productsHe.json`; summary.test.ts
  now reads he.json directly. Waiting for `test-coverage`.
- 2026-12-16: `test-coverage` done (unit tests across the rest of `src/`, Playwright e2e, emulator config, CI jobs).
  Reviewed the `firebase.ts` emulator gate (build-time `VITE_USE_EMULATORS`) and `ci.yml`: OK. The i18n catalog now
  skips tests and `._` stubs. Added release 0.12.0, bumped `current.json`, updated features.json (article is HTML).
  Full pipeline green; committed and opened the PR.
- 2026-12-16: user asked to fix the example story's Hebrew titles. `exampleDeck`/`exampleArticle` and
  `ExampleStoryPanel` now pass section titles and questions through `t`; "Watch from {time}" translated;
  `languageTag()` maps "Hebrew" to `he`. Removed the two `test.fail()` markers; 421 tests, lines 48.1%. User asked
  to merge PR #1 once green.
