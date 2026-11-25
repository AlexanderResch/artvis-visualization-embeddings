# Compact Artist network — 25 November 2026

Follow-up QA and corrections are documented in the [QA report](../compact_network_qa_2026-11-25/README.md). It records the current 19-test frontend result, responsive path fixes and error recovery checks; the verification below describes the initial compact-view revision.

This revision replaces the two large relationship columns with a bounded network card. The card is **410 px high and at most 520 px wide**; its width shrinks with its grid column. The overview, inline entity selection and selected connection all occupy the same space. The exhibition timeline sits alongside it on desktop and stacks below it on narrow layouts. The Artist results now precede the long details panel at intermediate widths. Desktop Artist filters remain in a scrollable, sticky sidebar.

## Interaction and completeness

The focal entity is surrounded by labelled entity-type aggregates. Every matching neighbour contributes to its group's count. Hover/focus reveals the complete relationship-type, direction and parallel-record counts. Group positions encode entity type, not embedding distance, historical affiliation or relationship strength.

Selecting a group opens an eight-entry page inside the card. Search, entity type, relationship type, direction and ordering are controlled in the sidebar. First/previous/next/last controls reach every matching record; there is no total-neighbour sampling limit. A category chosen inside the drawing is temporary navigation and does not silently restrict the overview when closed. If there are more than eight entity types, the overview explicitly pages through the types rather than dropping them.

Selecting an entry shows the actual recorded connection. Explore opens that direct neighbour's complete incident neighbourhood in the same card. A second selection produces a two-step connection. Full names and all relationship records remain available in tooltips; opposite directions remain separate and parallel records are counted explicitly. Eligible Artists can be opened in embedding inspection. Root and branch filters are independent. Back to Artist returns to the root; Reset Artist analysis clears the network state and filters.

The overview is an aggregate, not thousands of individual dots or a drawing of every edge at once. Its scope is the complete direct neighbourhood and complete selected second-hop branches, not a materialised union of the entire two-hop induced graph. Neighbour-to-neighbour connections can be inspected through their incident neighbourhoods. Selected paths reflect the filters active when the entries were chosen; they need not be shortest paths or evidence of personal contact.

## Implementation

- The existing read-only relationship endpoint now also returns `groups`: exact matching entity totals, relationship totals, and counts by relationship type/direction. These are computed over the whole matching neighbourhood before page limits. Global type facets remain unfiltered for navigation.
- `useArtistNetwork` shares query and selection state between the sidebar and card. The existing asynchronous resource hook cancels superseded requests and excludes stale responses. Previous metadata is reused only within the same Artist/source context while loading; result selection is disabled during updates.
- A pure state reducer preserves root filters while exploring a branch, resets paging on query changes and preserves relationship multiplicities in selections. Screen positions are deterministic and bounded; the drawing has no ongoing force simulation.
- The legacy sampled ego API remains compatible but is not used by this interface. Details still request `include_graph=false`.
- New micro-entry context uses `compact-network-2026-11-25`; the current view label is Artist network. Old study labels and entries remain valid. Help text describes the new interaction.

Browser verification exposed a rapid Back race: the browser could return to an entry before React had rendered the intervening pushed entry, leaving the old handled key unchanged. Navigation now explicitly observes native `popstate` revisions, forces restoration even when the key repeats, clears write deduplication and invalidates queued pre-pop writes. Three immediate Artist-inspection/Back cycles and Forward restoration pass after this correction.

## Verification

- **17 frontend tests pass**, including four new state/layout regressions. TypeScript, ESLint and the production build pass. Some retained tests cover legacy helpers. The existing bundle warning remains (about 1.07 MB uncompressed / 309 kB gzip).
- **11 relevant backend regression tests pass** (Artist graph, relationship-details bypass, nearby clusters and model catalogue). Unchanged ML training tests were not rerun for this revision.
- The [read-only verifier](../relationship_browser_2026-11-25/verify.py) now also compares aggregate entity counts and every aggregate relationship type/direction count against independently enumerated records. All **53 pages at size 100** pass: Kandinsky 3,300 entities / 8,391 records; an Exhibition 339 / 339; Picasso as a branch 1,529 / 3,816. Filtered CREATED aggregates correctly contain only 589 Items / 589 records. Numeric results are copied to `results.json`; request/reference-query duration is not an isolated performance benchmark.
- Browser checks at the default 1265 × 720 viewport measure a **472.5 × 410 px card**, with a computed maximum width of 520 px and zero content overflow. Overview, selection, one-step and two-step connection states remain 410 px high.
- Browser checks reach the final Artist (2,649), Item (589) and Picasso-neighbour (1,529) entries, verify category closing, full filtered aggregates, empty-result recovery, independent branch controls, Artist–Exhibition–Location traversal, keyboard tooltips with both Picasso directions (five records each), reset behaviour, inspection actions, rapid Back and Forward. The final fresh browser session records no console errors or warnings.

No database records, published model artifacts, production dependency constraints or study entries were changed. Nine protected manifest/embedding/cluster artifacts are checked separately for preservation. No deployment was performed. The temporary verification environment retains the previously documented pandas/scikit-learn version differences; see the [audit report](../application_fixes_2026-11-25/README.md). New user-study evaluation, broad cross-browser/mobile testing, full accessibility compliance and sustained-load benchmarks are outside these checks.
