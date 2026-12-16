# Coordinator playbook

You are the **lead**: you run in the main checkout, split the work, spawn agents, merge their output, run the
verification pipeline and keep these docs current. Read this file, then [lead.md](lead.md).

## 1. Start-of-session checklist
```bash
cd "/Volumes/X9 Pro/projects/Zikaron-BeSalon"
git status && git log --oneline -5
cd app && npm ci
npx tsc -b && npm run lint && npm test          # baseline must be green before you change anything
npm run test:coverage                            # note the coverage summary as the baseline
```

## 2. Splitting the work
- **Split by file ownership, not by topic.** Two agents never edit the same file. List each agent's files in its
  brief, plus the files it must *not* touch.
- **Shared files are the lead's:** `app/src/i18n/locales/*.json`, `app/package.json`, `app/vitest.config.ts`,
  `app/src/index.css`, `.github/workflows/*`, unless one agent is explicitly given one.
- **Set up shared infrastructure before spawning** (dependencies, test config), so agents don't race on
  `package.json`.
- **Pick the cheapest model that will do the job right** (see `CLAUDE.md` → Models). A brief that names the root
  cause, the files and the done-criteria lets Sonnet do work that would otherwise need Opus.
- Run agents in the background and in parallel. Do the small things yourself (a one-line CSS fix doesn't need an
  agent).

## 3. Brief template
Give every agent a complete brief. It knows nothing about the conversation.
```
You are <agent-name>, working on Zikaron BaSalon Story Studio (React 19 + Vite + TS) at
/Volumes/X9 Pro/projects/Zikaron-BeSalon/app. Other agents are editing other files in parallel: touch ONLY
"Your files". Do not commit. Do not edit app/src/i18n/locales/*.json.

First read CLAUDE.md and docs/agents/<agent-name>.md (if it exists, continue from Status → exact next step).

## The user's report        <verbatim, translated if needed>
## Diagnosis                 <root cause as far as the lead knows it, with file:line; "verify, then fix">
## What to build             <the design, and when the agent may deviate ("explain why")>
## Your files                <list>; NOT yours: <list>
## Translations              new strings → /private/tmp/.../scratchpad/i18n-<agent>.json  {"English": "עברית"}
## Tests (required)          <what must be covered>
## Done means                tests pass, `npx tsc -b` clean for your files, `npm run lint` clean.
Report: files changed, summary per fix, test count, deviations, changes needed in files you don't own.
Keep docs/agents/<agent-name>.md updated (format in docs/agents/README.md).
```

## 4. Merging
1. Read each report and read the diff (`git diff -- <agent's files>`). Don't merge on the report alone.
2. Merge the translation scratch files into `he.json` (check each Hebrew string reads naturally; flag ones for a
   native reviewer in `app/src/i18n/locales/notes.json`). Then run `node scripts/i18n-catalog.mjs`.
3. Run the full pipeline: `npx tsc -b && npm run lint && npm run test:coverage && npm run test:e2e && npm run build`.
4. Update each agent's handoff file (Status, Files, Log) and `lead.md`.
5. Update [docs/feedback/](../feedback/README.md) with what each feedback item became.
6. Add release notes in `app/src/releases/` if the change is user-visible (see `docs/RELEASES.md`).
7. Commit only when the user asks. Push only when the user asks.

## 5. Relaying
Agents can't see each other. When one agent's finding matters to another (a changed function signature, a new
`providerId`), forward it with `SendMessage` while both are alive, or note it in the receiving agent's handoff file.
