# Agent handoff files: how to resume

**New session? Read [COORDINATOR.md](COORDINATOR.md) first, then [lead.md](lead.md).**

Every agent that works on this repo keeps a handoff file here, so the work can continue from the same point after a
session, machine or agent restart. `lead.md` is the one-page view; the other files hold the detail.

| File | Agent | Model | Owns (files) | State |
|---|---|---|---|---|
| [lead.md](lead.md) | lead (main session) | Opus | coordination, `index.css`, `he.json` merge, docs | active |
| [drive-connect.md](drive-connect.md) | `drive-connect` | Sonnet | Drive API, Drive picker, connect step, story persistence | done |
| [link-materials.md](link-materials.md) | `link-materials` | Sonnet | link/YouTube materials, materials grid, material detail | done |
| [products-i18n.md](products-i18n.md) | `products-i18n` | Sonnet | deck, article, booklet, products card | done |
| [test-coverage.md](test-coverage.md) | `test-coverage` | Sonnet | unit tests for untouched modules, coverage, Playwright e2e, CI | done |
| [small-fixes.md](small-fixes.md) | `small-fixes` | Sonnet | GEDCOM CONC, `selectorFor`, `AppSidebar` links, "Saved." | done |

## Every file has the same sections
1. **Goal**: what "done" means for this agent.
2. **Tasks**: a checklist.
3. **Status**: the current state and the **exact next step**, specific enough that a fresh agent can do it without
   asking.
4. **Discoveries**: root causes, dead ends ruled out, gotchas. Write down what you *ruled out* too.
5. **Files**: what it changed.
6. **Log**: dated one-line entries, newest last.

## Rules
- **Update your file at every milestone:** root cause found, test written, blocker, and before you report.
- **Tests for every use case you touch**, including existing code you change. Your report states the test count and
  coverage.
- **Stay inside your files.** If a fix needs a file another agent owns, describe the change in your report. The lead
  makes it or reassigns it.
- **Translations:** don't edit `he.json` in parallel. Write new strings to the scratch file named in your brief, as a
  flat `{ "English": "עברית" }` object. The lead merges them into `app/src/i18n/locales/he.json` in one pass.

## Resuming
- **Same Claude session still alive:** message the agent with `SendMessage`; it keeps its context.
- **New session, or the agent is gone:** start a fresh agent with the brief template in COORDINATOR.md §3. Paste the
  agent's handoff file in as its context, and tell it to continue from **Status → exact next step**.
