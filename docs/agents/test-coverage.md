# test-coverage agent

Owner: `test-coverage` (Sonnet). Owns unit/component tests for modules no feature agent touches, Playwright e2e, CI test jobs, the "Testing" section of `app/README.md`.

## Goal
The repo had no tests. Done means: Vitest unit and component tests for every module not owned by another agent that has real logic, coverage reported on every CI run, a hermetic Playwright suite for the public routes, and an emulator-backed Playwright suite for the signed-in wizard. A found source bug is recorded as `it.fails` / `test.fail` with a comment, never fixed from here.

## Tasks
- [x] Vitest + coverage + jsdom + Testing Library + fake-indexeddb wired (`app/vitest.config.ts`, `app/src/test/setup.ts`)
- [x] familytree: `familyTree`, `gedcom` (round trip), `treeLayout`, `facePeople`, `familyTreeService`, `FamilyTreeChart`, `PersonDialog`, `NodeMenu`, `ConnectDialog`
- [x] collection: `quoteLocator`, `storySections` (+ he.json integrity), `materialAutofill`, `sourceColors`, `unpackScripts`, `interviewService`, `documentTextService`, `materialsMetaService`, `exportBundle` (export/import round trip)
- [x] i18n: `localeFromPath`, `switchLocalePath`, `basenameFor`, `isRtl`, `LocaleProvider`; `LanguageSwitch`
- [x] lib: `geocode`, `thumbnail`, `loadChunk`, `aiAvailability`, `localFsProvider`, `localMetaStore` (real sql.js against an in-memory folder)
- [x] testimony: `labels`, `chapterColors`, `players`, `exampleChapters` data integrity, `TestimonyNavigator`
- [x] report: `reportStore`, `issueExport`; presentation: `conversationSelection`; profile: `profileService`; releases: `index`; tutorial: `TutorialPage`, `TutorialScreens`
- [x] Playwright: public routes, Hebrew/RTL + language switch, example story products (download .pptx / .html)
- [x] Playwright `@emulator` wizard suite (sign-in, profile, connect files, materials, GEDCOM import, story answer, summary, article/deck downloads, Hebrew export, link tile)
- [x] CI: coverage in the `app` job, `e2e` job; README "Testing" section
- [ ] Component tests for the big pages (`MaterialsStep`, `MaterialDetail`, `StorySectionPage`, `FamilyTreePage`, `SummaryPage` are owned by feature agents; `IssueReporter`, `ProfilePage`, `SignIn`, `AppSidebar`, `CatalogPage`, `ResourcesPage`, `ExampleStoriesPage`, `ConversationPage` are not and still at 0%)
- [ ] Unit tests for `transcriptionService`, `faceExtractionService`, `materialsAiService`, `useAuth`
- [ ] Decide whether to gate CI on a coverage floor

## Status
All of the above `[x]` items are done and green: `npx vitest run` 46 files, 413 passed + 3 expected fails; `npx playwright test` 20 passed, 8 emulator specs skipped (28 passed with `E2E_EMULATORS=1`); `npx tsc -b` and `npm run lint` clean for these files.

**Exact next step:** pick the 0% files marked in the Coverage table that are not owned by another agent, most logic first: `IssueReporter.tsx` (picker overlay, stage/export) then `useAuth.ts` (mock `firebase/auth`), `SignIn.tsx`, `ProfilePage.tsx`, `AppSidebar.tsx`. For each: read it, mock `src/lib/firebase.ts`, render inside `MemoryRouter` + `LocaleProvider`. Then remove each `test.fail()` / `it.fails` whose bug has been fixed (grep for `it.fails`, `test.fail(`).

## Discoveries
**Emulators (resolved: they run here).** firebase-tools 15 downloaded the Firestore emulator jar (class file version 65), which needs Java 21. The default `java` is 11, so it fails with `UnsupportedClassVersionError`. `/opt/homebrew/opt/openjdk@21` is already installed: `export JAVA_HOME=/opt/homebrew/opt/openjdk@21 PATH=$JAVA_HOME/bin:$PATH` and it starts. The Auth emulator is built into the CLI (no Java). The root `firebase.json` has no `emulators` section, so the Auth emulator would not start; added `firebase.emulators.json` at the repo root (rules path must be inside the config's directory). `src/lib/firebase.ts` connects to the emulators only when `VITE_USE_EMULATORS=1`. Run: `cd app && npm run emulators` then `npm run test:e2e:emulators`.

**Sign-in in e2e.** The "Continue with Google" popup cannot be used even against the Auth emulator: Firebase loads `apis.google.com/js/api.js` and `accounts.google.com/gsi/client` from the internet, which the hermetic specs block. `e2e/emulator.ts` instead imports the app's own `auth` object (`/src/lib/firebase.ts`, the same module instance) and `createUserWithEmailAndPassword`s against the emulator. It depends on the Vite dev server serving `/node_modules/.vite/deps/firebase_auth.js`.

**Playwright browsers.** Playwright 1.66 wants `chromium_headless_shell-1259`; the cache only had older revisions. `npx playwright install chromium` downloaded it (needed again on a fresh machine and in CI).

**macOS AppleDouble files.** On this volume every written file gets a `._name` sibling. They are gitignored but Vitest, Playwright and `tsc` pick up `._*.test.ts` and choke. `vitest.config.ts` excludes `**/._*`, `playwright.config.ts` has `testIgnore: "**/._*"`. Before `npx tsc -b` run `find src e2e -name '._*.test.*' -delete`, otherwise tsc reports syntax errors in the 4 KB stubs.

**Gotcha.** `beforeEach(() => mock.mockReset())` returns the mock, which Vitest treats as a cleanup function and calls after the test. Always use a block body.

### Source bugs found
All fixed on 2026-12-16 (branch `fix/email-link-sign-in`) except 5, which stays as documented behaviour. See lead.md's Log.

1. `app/src/features/familytree/gedcom.ts:125` (`parseIndividual`, `CONC`) plus `splitLine` (line 20, `value.trim()`) and the per-line `l.trim()` in `parseGedcom`. A `2 CONC  text` value loses its leading space, so words glue together ("Second linecontinued"). Test: `gedcom.test.ts` `it.fails("preserves the leading space of a CONC value")`.
2. `app/src/features/report/reportStore.ts:153` (`selectorFor`). Reaching an ancestor with an id pushes both that element's tag segment and `#id`, giving `#s > section > ul > li`, which matches nothing (it looks for a `<section>` inside `#s`). Test: `reportStore.test.ts` `it.fails("selectorFor anchors at the nearest ancestor with an id...")`.
3. `app/src/lib/storage/localMetaStore.ts` `removeLocalMaterialImpl` (line 351). The tombstone UPDATE clears tags, notes, AI fields, faces and thumbnail but not `extracted_text`, so a removed document's full text stays in the sidecar and reappears on restore. The comment says "nothing lingers". Test: `localMetaStore.test.ts` `it.fails("removal also clears the document text extracted from the file")`.
4. `app/src/features/auth/useAuth.ts:56` `completeEmailSignInIfPresent` is never called anywhere, so the emailed sign-in link does nothing when clicked: email-link sign-in is dead code.
5. `app/src/features/collection/quoteLocator.ts:120` (`markersForPage`). The overlap filter compares each marker with its immediate predecessor even when that one was dropped, so a marker overlapping only a dropped one is also dropped (documented by a characterization test, not `it.fails`, since the intent is arguable).
6. `app/src/app/AppSidebar.tsx` renders a link inside a link (`/presentation/examples` wrapping `/presentation/conversation`): React logs "<a> cannot be a descendant of <a>" on every page.
7. `firestore.rules` `stories/{storyId}/{subcollection=**}` uses `get(stories/{storyId}).data.ownerUid`; before the parent `stories/{uid}` document exists the `get` errors ("Null value error") and reads of `stories/{uid}/details/*` fail with permission errors (seen as unhandled rejections on `/profile` in the emulator). Belongs to the `storyService` owner.
8. Hebrew UI gaps seen in e2e: the story page's "Saved." note is not passed through `t()` (`StorySectionPage.tsx:205`); on `/he/presentation/examples/:id/story` the section titles ("Setting the scene") are still English, and the example article/deck exported from there still carry English section titles (2 `test.fail` in `e2e/story-products.spec.ts`). The example article's `<html lang="Hebrew">` is not a valid language tag (`exampleArticle.ts`). These belong to `products-i18n`; remove the `test.fail` lines when fixed.

## Files
Config: `app/vitest.config.ts`, `app/src/test/setup.ts`, `app/src/test/fakeFs.ts` (in-memory File System Access folder), `app/src/test/fakeFirestore.ts`, `app/playwright.config.ts`, `firebase.emulators.json` (repo root), `app/package.json` (scripts `emulators`, `test:e2e:emulators`), `.github/workflows/ci.yml` (coverage in `app` job, new `e2e` job), `app/README.md` (Testing section), `app/src/lib/firebase.ts` (env-gated emulator connection only).
e2e: `app/e2e/fixtures.ts` (blocks the internet), `helpers.ts` (pptx/html parsing with fflate), `emulator.ts`, `public-routes.spec.ts`, `hebrew.spec.ts`, `story-products.spec.ts`, `wizard.emulator.spec.ts`.
Unit tests (beside their sources): `familytree/{familyTree,gedcom,treeLayout,facePeople,familyTreeService}.test.ts`, `familytree/{FamilyTreeChart,PersonDialog,NodeMenu,ConnectDialog}.test.tsx`, `collection/{quoteLocator,storySections,materialAutofill,sourceColors,unpackScripts,interviewService,documentTextService,materialsMetaService,exportBundle}.test.ts`, `i18n/index.test.tsx`, `app/LanguageSwitch.test.tsx`, `lib/{geocode,thumbnail,loadChunk,aiAvailability}.test.ts`, `lib/storage/{localFsProvider,localMetaStore}.test.ts`, `testimony/{labels,chapterColors,exampleChapters}.test.ts`, `testimony/{players,TestimonyNavigator}.test.tsx`, `report/{issueExport,reportStore}.test.ts`, `presentation/conversationSelection.test.ts`, `profile/profileService.test.ts`, `releases/index.test.ts`, `tutorial/{TutorialPage,TutorialScreens}.test.tsx`.

## Coverage
`npx vitest run --coverage` on 2026-12-16, whole `src/` (includes the other agents' tests): statements 47.6%, branches 39.0%, functions 40.0%, lines 47.7%. 46 test files, 413 tests passing, 3 expected fails.

Still uncovered (0% lines unless noted), by owner:

| Module | Owner | Note |
|---|---|---|
| `IssueReporter`, `ProfilePage`, `SignIn`, `AppSidebar`, `VersionBadge`, `guards`, `useAuth`, `App`, `CatalogPage`, `ResourcesPage`, `ExampleStoriesPage`, `ConversationPage`, `ExampleTestimonyPage`, `ExampleTabs`, `PresentationPageShell`, `ExampleStoryPanel`, `FacePicker`, `LocationField`, `MapView`, `ResetStory`, `ResourcePicker`, `SourceTextViewer`, `useSourceMarkers`, `UnpackDialog`, `EventPeoplePicker` | test-coverage (next) | components; mock `firebase.ts`, wrap in router + locale |
| `transcriptionService`, `faceExtractionService`, `materialsAiService`, `analytics`, `TestimonyPlayers` | test-coverage (next) | services needing `fetch`/ffmpeg/face-api mocks |
| `thumbnail` 39%, `documentTextService` 42% | test-coverage | PDF/video branches need pdf.js / `<video>` fakes |
| `MaterialsStep`, `MaterialDetail`, `StorySectionPage`, `FamilyTreePage`, `SummaryPage`, `CollectionSessionContext`, `metaStore`, `storyService` | feature agents | covered only by the e2e wizard specs |
| `ConnectStep` 21%, `blobUrl` 29%, `ProductsCard`, `ExampleStoryPage` | feature agents | e2e covers the happy path |

## Log
- 2026-12-16: Read every target module; wrote familytree, collection, i18n, lib, testimony, report, releases, tutorial unit/component tests.
- 2026-12-16: Found and recorded 3 `it.fails` source bugs (GEDCOM CONC, selectorFor, extracted_text on removal).
- 2026-12-16: Emulator question resolved: Firestore emulator needs Java 21 (homebrew openjdk@21 present); added `firebase.emulators.json`, env-gated emulator connection in `firebase.ts`.
- 2026-12-16: Google popup sign-in rejected for e2e (needs the internet); sign in through the app's own `auth` instead.
- 2026-12-16: Public e2e specs (20 passed) and emulator wizard specs (8 passed) green; verified the CI command with `firebase emulators:exec`.
- 2026-12-16: Added CI `e2e` job and coverage upload; "Testing" section in `app/README.md`; this file.
