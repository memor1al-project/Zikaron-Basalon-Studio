# drive-connect

## Goal
Fix the user report: Drive upload errors and "only accepts a folder". Drive picks work reliably (tokens refresh,
friendly translated errors), individual files can be chosen from Drive and from this device, and a resumed Drive
story keeps its file selection.

## Tasks
- [x] ConnectStep: "Choose files directly" input is plain `multiple` (no `webkitdirectory`); hint text updated
- [x] ConnectStep: "This device" without File System Access opens a hidden folder input (`supportsFileSystemAccess` exported)
- [x] driveApi: token expiry (1 min early), `clearDriveToken()`, 401 retry once, failed object URLs not cached
- [x] `DriveError` + codes, GIS error mapping, `driveErrorMessage(err, t)` (new `driveErrors.ts`)
- [x] GoogleDriveConnect: all strings via `useT()`, per-file checkboxes, "Use this whole folder" / "Add {n} selected files", optional 4th `fileIds` arg
- [x] Resume: `PersistedStory.driveFileIds`, `connectAndPersist` 4th param, `handleResumeDrive` filters
- [x] Tests (22) and Hebrew strings in scratchpad `i18n-drive.json`
- [ ] Lead merges `i18n-drive.json` into `he.json`

## Status
Code and tests done; 22 tests pass. Lead must merge the translations.
Exact next step: merge `/private/tmp/claude-501/s/616460164849/scratchpad/i18n-drive.json` into
`app/src/i18n/locales/he.json`, then try a real Drive connect with `VITE_GOOGLE_OAUTH_CLIENT_ID` set.
`npx tsc -b` currently reports one error in `SummaryPage.tsx(290)` (`useT` not imported), not in this agent's files.

## Discoveries
- Root cause 1: `webkitdirectory` on the files card restricts the OS picker to folders. Also the "This device" card on
  browsers without `showDirectoryPicker` connected an empty "Selected files" list.
- Root cause 2: `cachedToken` never expired (Google tokens last ~1h), so later calls got 401; `getDriveObjectUrl` cached rejected promises forever.
- Raw English codes were shown in the Hebrew UI; the GIS `popup_failed_to_open` etc. are now mapped.
- Firestore rejects `undefined`, so `driveFileIds` is only spread when set; `saveStorageConnection` takes
  `{ resetDriveFileIds }` and uses `deleteField()` so choosing a whole folder later clears an old selection (writes merge).
- Gotcha: the 401 re-request may happen outside a user gesture, so the popup can be blocked; the user then sees the popup-blocked message.
- Not changed: `registerLocalFiles` keys by `file.name`, so folder-fallback files in different subfolders with the same name collide (in localFsProvider, out of scope).

## Files
`app/src/lib/storage/driveApi.ts`, `driveErrors.ts` (new), `driveApi.test.ts` (new), `localFsProvider.ts` (export only),
`app/src/features/collection/GoogleDriveConnect.tsx`, `GoogleDriveConnect.test.tsx` (new), `ConnectStep.tsx`,
`ConnectStep.test.tsx` (new), `storyService.ts`, `CollectionSessionContext.tsx`.

## Log
- 2026-12-16: diagnosed token expiry, webkitdirectory and uncached-failure causes
- 2026-12-16: implemented driveApi/driveErrors, picker with file selection, resume with file ids
- 2026-12-16: 22 tests passing; translations written to scratchpad i18n-drive.json
