# Compact Artist network follow-up QA — 25 November 2026

The compact view was tested locally against the actual read-only graph API. Its design, 410 px card height, maximum 520 px width, and sidebar filters are retained. No deployment was performed.

## Findings and corrections

1. At a 390 × 844 viewport, a two-step relationship caption could overlap Explore, and the Inspect Artist button could wrap into the caption. The path nodes, labels and action now occupy separate vertical regions. Captions are bounded to two lines, with full relationship information retained in tooltips. Inspecting the original Artist from its own selected branch now returns to the root overview instead of doing nothing.
2. An initial Artist-context request failure offered no retry action. Retry now invokes the existing resource reload, restoring the context, network and timeline without a page reload.
3. A failed or updating network search could show the previous search's totals. The footer now displays an explicit loading or unavailable status until current results are available. Two regression tests cover this behavior and successful recovery.

All corrections were rechecked in the browser. The intermediate browser log includes deliberately reproduced failures **before correction**; those entries are retained as evidence, not outstanding findings. See `browser-followup-results.json` for their successful follow-up checks.

## Automated checks

- **19 frontend tests passed**, including the two added summary-state regressions. TypeScript, ESLint and the production build passed after the changes. The existing main-bundle size warning remains (approximately 1.07 MB uncompressed / 309 kB gzip).
- **11 relevant backend tests passed**: Artist graph, relationship browser, nearby clusters and model catalogue. Production backend code was unchanged during this follow-up. Unchanged ML training tests were not rerun.
- The independent read-only verifier checked **53 complete API pages at page size 100** against database records: Kandinsky 3,300 distinct neighbours / 8,391 relationship records; the selected Exhibition 339 / 339; Picasso as a selected branch 1,529 / 3,816. It compares neighbour identities, relationship types, directions, parallel-record counts and complete aggregate counts. See `results.json` and the [verifier](../relationship_browser_2026-11-25/verify.py).
- Additional checks passed for eight compound filter combinations, incoming/outgoing counts, empty intersections, five eight-entry page slices including the final page, all four embedding models, and five search cases. See `extended-api-results.json`. Numeric search is substring search across entity types; an exact Artist ID may appear on a later alphabetically ordered result page.
- `git diff --check` passed.

## Browser checks

The walkthrough covered category opening/closing, first/previous/next/last paging, a single-page category, text and ID search, sidebar entity/relationship/direction/order filters, most-relationships sorting, empty-result recovery, root and branch controls, two-step Artist–Exhibition–Location traversal, reset, Artist inspection and browser Back/Forward. Switching among RotatE, TransE, DistMult and ComplEx restores the expected model context.

Responsive checks included the default 1265 × 720, wide 1920 × 1080 and narrow 390 × 844 viewports. The final default card measures **472.5 × 410 px**, with no horizontal content overflow; the wide card is capped at 520 px. In the narrow two-step path, the second caption ends at y=611.41 and Explore starts at y=617.05. The Inspect Artist action ends at y=567.30, above its caption at y=582.61. These are viewport-relative measurements for the checked state, not universal layout guarantees.

Controlled local failures covered initial context loading and network search; both recover through Retry. A delayed Picasso search could not overwrite the subsequently entered Der Blaue Reiter search (eight matches, no Picasso row). No study entry was submitted. The failure/delay middleware existed only in a temporary local QA server, not in production source.

During the final navigation check, an existing remote database connection failed after an idle period. The application displayed its database-unavailable message and Retry. After reconnecting the local test API, Retry restored the result without a page reload; selecting Picasso, Back to Kandinsky and Forward to Picasso then passed. This was an observed external connection interruption, not an unresolved rendering failure. A fresh normal browser tab loaded the full root view with **no console errors or warnings** (`final-browser-result.json`). Temporary viewport overrides were reset and test tabs closed.

## Preservation and limits

The pre-QA snapshot covered 481 project files. Exactly five existing source/test files changed during QA; their before/after hashes are recorded in `preservation-audit.json`. This report and its evidence are additional files. All nine protected manifest, embedding and cluster artifact hashes match the preserved originals. No database writes, model retraining, study entries or production dependency changes were made. The temporary QA journal has zero entries. Test servers were stopped after verification.

The temporary Python environment still has the previously documented pandas/scikit-learn version differences; see the [earlier audit](../application_fixes_2026-11-25/README.md). These checks establish no remaining failure in the exercised cases, not a guarantee of absolute error freedom. They are not a full cross-browser, accessibility, sustained-load or user-study evaluation.

The view aggregates every matching direct neighbour and exposes every entry through paging, then explores complete selected branches. It does not draw all individual nodes and all edges of the entire two-hop union simultaneously. This scope is unchanged from the accepted compact design.

![Final compact network](final-network.jpg)

![Narrow two-step path after correction](narrow-path-after.jpg)
