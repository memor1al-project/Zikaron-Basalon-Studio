# products-i18n

## Goal
Hebrew users get a fully Hebrew, RTL presentation deck and an article they can actually open (a self-contained `.html`
download instead of `.md`). Example stories' fixed strings follow the example's language.

## Tasks
- [x] summaryDeck / summaryArticle / storyDeck / exampleDeck / exampleArticle take a translator `t` (default identity) and `rtl`
- [x] Deck sets `rtl`, tree slide title translated and right-aligned, title footer `rtlMode`
- [x] Structured article model (`products/articleModel.ts`) with `toMarkdown` and `toHtml` (escaped, lang/dir, CSS)
- [x] `downloadHtml` / `downloadText(mime)`: anchor appended to the DOM, async revoke (30 s)
- [x] SummaryPage and ExampleStoryPage download `.html`; labels/hints via `t`; ProductsCard error translated
- [x] Tests (12) and translations scratch file
- [ ] Lead: merge translations into he.json (see Status)

## Status
Code and tests done; `npx tsc -b` and lint clean for my files.
**Exact next step:** the lead merges `/private/tmp/claude-501/s/616460164849/scratchpad/i18n-products.json` into
`app/src/i18n/locales/he.json`, then deletes the test-only copy `app/src/features/collection/__fixtures__/productsHe.json`
and changes `summary.test.ts` to read only he.json (the test merges both, so it passes either way).
Note: `ExampleStoryPage` imports he.json directly so the fixed strings follow the example's language, not the page's.

## Discoveries
- Section titles and field labels were already in he.json; the mix came from using the English source and hard-coded strings.
- `describeRelations` already accepts `t`; `lifespan()` ("b. 1920") is translated by `products/localize.ts#localLifespan`, so familyTree.ts is untouched.
- Revoking the object URL right after `click()` and clicking a detached anchor are unreliable on Safari/Firefox.
- Ruled out: a markdown-to-HTML converter (fragile with family-entered text); the structured model is safer.
- Unrelated failing tests seen in the full run: quoteLocator.test.ts, storySections.test.ts (not mine).

## Files
`collection/summaryDeck.ts`, `collection/summaryArticle.ts`, `collection/SummaryPage.tsx`, `collection/summary.test.ts`,
`collection/__fixtures__/productsHe.json`, `products/articleModel.ts`, `products/localize.ts`, `products/storyDeck.ts`,
`products/storyProducts.ts`, `products/ProductsCard.tsx`, `products/products.test.ts`, `presentation/exampleArticle.ts`,
`presentation/exampleDeck.ts`, `presentation/ExampleStoryPage.tsx`, `presentation/exampleArticle.test.ts`.

## Log
- 2026-12-16: diagnosed mixed-language deck and .md download; built article model and html download.
- 2026-12-16: wired `t`/`rtl` through deck, article, example pages; wrote tests (12 pass) and translations file.
