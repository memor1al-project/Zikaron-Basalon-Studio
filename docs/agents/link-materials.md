# link-materials (Sonnet)

## Goal
Let a family add a material by link (YouTube video or any web page) instead of a file, in both local and Drive connections; it persists across reloads and previews in the detail panel.

## Tasks
- [x] `app/src/lib/storage/linkMaterials.ts` helpers (parse, providerFile, embed/thumbnail urls, rebuild from meta keys)
- [x] `StorageProviderId` gains `"link"`; `getObjectUrlFor` throws a clear error for links
- [x] Provenance `source: "link"` in `metaStore.saveMeta`, `localMetaStore`, `exportBundle` type
- [x] MaterialsStep: "Add a link" tile + dialog, restore from meta keys, never "missing", provenance on save, kind/thumbnail
- [x] `LinkPreview.tsx` used by MaterialDetail `PreviewArea`
- [x] Tests (59): `linkMaterials.test.ts`, `LinkPreview.test.tsx`
- [x] Hebrew strings in scratchpad `i18n-links.json` (lead merges into he.json)
- [ ] Manual check in browser (not done)
- [ ] Component test of MaterialsStep add-link flow (not done)

## Status
Code complete; 59 tests pass; no tsc errors in my files (one unrelated error: `SummaryPage.tsx(290)` Cannot find name `useT`, owned by another agent). Lint has warnings only, all pre-existing patterns.
Exact next step: lead merges `/private/tmp/claude-501/s/616460164849/scratchpad/i18n-links.json` into `app/src/i18n/locales/he.json`, then run the app and add a YouTube link in both a local folder and a Drive connection, reload, and confirm it returns.

## Discoveries
- All blob consumers (thumbnail, documentTextService, transcriptionService, MaterialDetail AI blocks, ResourceThumb) are gated by mimeType, so `LINK_MIME` keeps links out of them without edits.
- `exportBundle.readFileBytes` calls `getObjectUrlFor`; the thrown error is caught per file and recorded as `included: false` with the message, so no guard was needed (only the `source` type was widened).
- `handleSaveAll` and `handleSaveMeta` hardcoded provenance "folder"/"external"; links now get `"link"` with the url as origin.
- Re-adding a removed link would stay hidden (tombstone / removed set), so `handleAddLink` restores it first.
- Ruled out: changing CSP (nocookie frame-src and ytimg already allowed); no change needed to `forgetLocalFile` beyond skipping `link_` keys.
- Rebuild effect uses a ref of restored keys to avoid a loop with `addFiles`.

## Files
`app/src/lib/storage/{linkMaterials.ts,linkMaterials.test.ts,types.ts,blobUrl.ts,localMetaStore.ts}`, `app/src/features/collection/{LinkPreview.tsx,LinkPreview.test.tsx,MaterialsStep.tsx,MaterialDetail.tsx,metaStore.ts,exportBundle.ts}`

## Log
- 2026-12-16: helpers, types, blobUrl guard, provenance widened
- 2026-12-16: MaterialsStep UI + LinkPreview + MaterialDetail wiring
- 2026-12-16: 59 tests passing; translations written
