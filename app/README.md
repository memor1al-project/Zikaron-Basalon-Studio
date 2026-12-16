# Zikaron BaSalon Story Studio — app

Phase 0/1 implementation. See `../docs/plan/` for the design behind this.

## Setup

```
cp .env.example .env.local   # fill in from Firebase console + Google Cloud console
npm install
npm run dev
```

## Status

- Auth (Google + email link), profile gate, local-file storage provider: working
- Google Drive provider: stubbed, needs OAuth client ID + Picker wiring
- Guided interview, review gate: not built yet — see `docs/plan/04-roadmap.md`

## Testing

Three layers, all runnable from `app/`. Handoff notes and the current coverage picture are in
[`../docs/agents/test-coverage.md`](../docs/agents/test-coverage.md).

### Unit and component tests (Vitest)

```
npm test                 # run once
npm run test:watch       # re-run on change
npm run test:coverage    # run once and write coverage/ (open coverage/index.html)
```

Tests sit beside the code as `*.test.ts(x)` and run in jsdom with Testing Library and
`fake-indexeddb`. Import `describe`, `it`, `expect` and `vi` from `"vitest"` explicitly: `tsc`
type-checks tests during `npm run build`. Shared fakes live in `src/test/` (an in-memory folder
for the File System Access API, an in-memory Firestore). A known bug is recorded as
`it.fails(...)` with a comment, so it stays visible and the suite stays green until it is fixed.

### End to end (Playwright)

```
npx playwright install chromium   # once
npm run test:e2e                  # public routes: examples, conversation, resources, tutorial, /he
npx playwright test --ui          # to watch and debug
```

Playwright starts the Vite dev server on port 5199 with made-up Firebase config, so a run never
touches your real project, and every spec blocks the internet (YouTube, fonts, analytics) so
results do not depend on it. Reports and traces land in `playwright-report/` and `test-results/`.

### The signed-in wizard (Firebase emulators)

The collection wizard sits behind Firebase Auth and Firestore, so its specs
(`e2e/*.emulator.spec.ts`, tagged `@emulator`: the wizard, email-link sign-in and the story rules) run against the local emulators and are
skipped unless `E2E_EMULATORS=1`.

```
npm install --global firebase-tools   # once
# The Firestore emulator needs Java 21+. On macOS: brew install openjdk@21, then
export JAVA_HOME=/opt/homebrew/opt/openjdk@21 PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH

npm run emulators                     # terminal 1: Auth on 9099, Firestore on 8080
npm run test:e2e:emulators            # terminal 2: starts the app with VITE_USE_EMULATORS=1
```

Or in one go: `firebase emulators:exec --config ../firebase.emulators.json --only auth,firestore
--project demo-zikaron "E2E_EMULATORS=1 npx playwright test"`.

`VITE_USE_EMULATORS=1` makes `src/lib/firebase.ts` point at the emulators; it is read at build
time and absent from a normal build. The project id `demo-zikaron` is a demo project, so nothing
can reach real Firebase. Specs sign in through the app's own auth object rather than the Google
popup, because Firebase's popup flow loads Google's scripts from the internet.

CI runs all of this: `npm run test:coverage` in the "Web app" job, and the "End-to-end" job runs
the public specs and then the wizard specs under `emulators:exec`.
