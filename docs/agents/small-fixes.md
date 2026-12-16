# small-fixes

## Goal
Fix four small bugs found by a test pass: GEDCOM CONC whitespace, `selectorFor` with an id ancestor, nested anchors in
`AppSidebar`, and the untranslated "Saved." note.

## Tasks
- [x] `gedcom.ts`: CONC value keeps its whitespace (`splitLine` skips `trim()` for CONC; record split uses `trimStart` only); `it.fails` -> `it`
- [x] `reportStore.ts` `selectorFor`: stop at the first ancestor with an id and emit `#id > ...rest`; `it.fails` -> `it`, plus a round-trip test
- [x] `AppSidebar.tsx`: Presentation row and "The conversation" are now sibling links; new `AppSidebar.test.tsx` (no `a a`, destinations)
- [x] `StorySectionPage.tsx`: "Saved." goes through `t()` (Hebrew entry already exists in `he.json`)
- [ ] No test for the "Saved." note: the page needs auth, session, Firestore services and several child components

## Status
Done. `npx tsc -b`, lint (0 errors) and `npx vitest run` pass (one remaining `it.fails` is in `localMetaStore.test.ts`, not ours).
Exact next step: lead reviews the diff; optionally add a StorySectionPage test once the page has a lighter seam.

## Discoveries
- `selectorFor` previously pushed the id-bearing ancestor's own tag segment before the `#id`, producing `#s > section > ...`.
- The Presentation sidebar row is no longer one big hit area: the gap under "Example stories" is part of the second link.
- `localMetaStore.test.ts:145` still has an `it.fails` (removal does not clear extracted document text), not part of this task.
- `StorySectionPage.tsx:34` has an exhaustive-deps lint warning (pre-existing).

## Files
`app/src/features/familytree/gedcom.ts`, `gedcom.test.ts`, `app/src/features/report/reportStore.ts`, `reportStore.test.ts`,
`app/src/app/AppSidebar.tsx`, `AppSidebar.test.tsx` (new), `app/src/features/collection/StorySectionPage.tsx`.

## Log
- 2026-12-16: all four fixes made, tests added, checks green
