# Working on Story Studio with Claude

Zikaron BaSalon Story Studio: a React 19 + Vite + TypeScript web app (`app/`), Firebase Auth/Firestore/Hosting,
optional AI Cloud Functions (`functions/`). Bilingual: English at `/`, Hebrew (RTL) at `/he`. Families' materials
never leave their device (see README).

## Before any task
1. Read [docs/agents/README.md](docs/agents/README.md). If you are resuming, read
   [docs/agents/lead.md](docs/agents/lead.md) and continue from its **Resume here**.
2. Post a short estimate before you start: size (S / M / L), the steps, which model runs each, and any cheaper or
   parallel alternative. Ask first only if the alternative saves about 25% or more, or the request is ambiguous
   enough that a wrong guess means redoing work.

## Models
- **Opus:** design, debugging, the coordinator (lead) session, privacy/auth/storage changes, anything that decides
  what the family sees about a survivor.
- **Sonnet:** work against a written spec: feature slices with a clear brief, tests to a spec, e2e cases, docs.
- **Haiku:** searching, inventories, CI and log watching.

Keep one model per session and hand other work to subagents. Brief them with the template in
[docs/agents/COORDINATOR.md](docs/agents/COORDINATOR.md).

## Where things are
- **Plan:** [docs/plan/](docs/plan/00-overview.md) (roadmap in `04-roadmap.md`).
- **User feedback and what was done about it:** [docs/feedback/](docs/feedback/README.md).
- **Agent handoff files:** [docs/agents/](docs/agents/README.md).
- **Translations:** [docs/i18n/README.md](docs/i18n/README.md). Keys are the English text; Hebrew lives in
  `app/src/i18n/locales/he.json`.
- **Releases:** [docs/RELEASES.md](docs/RELEASES.md), notes in `app/src/releases/`.
- **AI code patterns** reused from the sibling `website` project: `.claude/skills/memorial-*`.

## Rules
- **Git:** never push or merge without the user saying so. Commits end with the Co-Authored-By line from the
  session's instructions.
- **Tests:** every change adds or updates tests for each use case it touches, including existing code it changes.
  No coverage yet? Write characterization tests first, then change it. Report the coverage delta
  (`cd app && npm run test:coverage`, compare `coverage/coverage-summary.json`).
  - Unit and component tests: Vitest + Testing Library, `*.test.ts(x)` beside the code. Import `describe/it/expect/vi`
    from `vitest` explicitly (tests are type-checked by `npm run build`).
  - End to end: Playwright in `app/e2e/`. Block external network in specs so they are hermetic.
- **Every user-visible string goes through `t()`** (`useT()` from `app/src/i18n`) and gets a Hebrew entry in
  `he.json`. Then run `node scripts/i18n-catalog.mjs`: CI fails if `docs/i18n/TRANSLATION.md` is stale.
- **Privacy:** no upload of family material. Links and embeds use `youtube-nocookie.com`. Don't widen the CSP in
  `firebase.json` without saying why.
- **Hebrew/RTL:** anything exported (deck, article, booklet) follows the interface language and direction.
  Mixed-language output is a bug.
- **Breakage:** flag breakage unrelated to your task (in `docs/agents/lead.md` → Discoveries) instead of fixing it.
- **Before handing back:** `cd app && npx tsc -b && npm run lint && npm test` all green.
