# Application audit fixes — 25 November 2026

**Subsequent revision:** the sampled Canvas ego view described here was replaced at the user's request by the [complete paginated relationship browser](../relationship_browser_2026-11-25/README.md). This report records the preceding audit-fix revision. The path, detail-list, reload and Windows-cleanup fixes remain in place.

These local changes address the findings from the read-only audit of 25 November. The original Canvas ego network, hover interaction, sidebar filters and two-hop default are retained. No deployment, production model replacement or study-record migration was performed.

## Corrected behaviour

- **Connecting paths:** enumeration includes direct, one-relationship paths. The main comparison uses the actual shortest available graph path, rather than preferring a longer explanatory path. Each length from one to five retains its own quota of 100 results. Truncation warnings in shortest-path mode describe only the displayed shortest length. Kandinsky (5) and Picasso (301) now correctly show a direct `CO_EXHIBITED` path.
- **Ego data:** unique neighbours are selected before limits, balancing entity types and second-hop branches. Second-hop entities exclude all actual direct neighbours, including those outside the selected first-hop subset. The API loads every directed relationship between included entities, including self-loops and reverse connections. Parallel relationships with identical source, target and type are represented by one curve with an explicit count. Relationship counts and connection degrees use those multiplicities.
- **Ego scope:** this remains a bounded preview, normally 350 entities including the selected Artist, with API limits from 40 to 800. The caption states the preview limit, loaded relationship count and the full number of direct neighbours. It explicitly states that entities and connections outside the preview are not displayed. The full two-hop neighbourhood is not claimed to be enumerated. A spanning forest is used only for positioning; all included connections are drawn. Faint edges and hover highlighting preserve the existing interaction. The settled layout is fitted to the Canvas, and Reset network restores this fit.
- **Artist details:** Created items and Exhibition locations no longer silently stop at 500 and 20. Kandinsky now returns all 589 created Items and 31 Location entities in both the API and detail panel. The separately labelled Exhibited artworks list keeps its existing explicit first-500-of-589 note.
- **Filter preferences:** empty selections and explicit exclusions survive hop changes, including a type temporarily disappearing. Reset Artist analysis restores the available types; selecting another Artist initializes its own filters.
- **Local reload:** the router preserves the configured trailing slash. Vite development and preview middleware redirect the slashless base path while retaining query parameters. This fixes the observed local reload error; production hosting was not independently tested. Middleware placement follows the official [Vite plugin API](https://vite.dev/guide/api-plugin#configureserver).
- **Windows test cleanup:** the API integration test terminates its own server process tree, including the virtual-environment interpreter child, before deleting temporary model files. This resolves the observed locked-file cleanup failure.

New micro-entry context uses `interface_version: audit-fixes-2026-11-25`. Existing entries are unchanged.

## Verification

- Backend unittest discovery: **20 tests passed**, including the three previously blocked ML tests and three new graph regression tests. Synthetic pipeline tests write into temporary output directories.
- Frontend: **13 tests passed**, covering existing history, orbit and colour behaviour plus filter persistence and fitting a dense layout into a small Canvas. TypeScript, ESLint and the production build pass. The existing large-main-bundle warning remains (about 1.07 MB uncompressed / 311 kB gzip); no sustained performance benchmark was performed.
- The existing model API integration test passes all eight concurrent/reversed model-isolation scenarios, endpoint checks and final Windows cleanup, exiting successfully.
- Independent read-only Neo4j queries confirm that the sum of returned relationship multiplicities equals the raw directed induced-subgraph relationship count. All selected endpoints are present; second-hop entities are not direct neighbours. The complete item/location counts and one-hop shortest path are independently verified. Numeric results are in `results.json`; timings include the separate reference queries and are not isolated API benchmarks.
- The existing four-model smoke check passes for Kandinsky, Klimt and Picasso, nearby-cluster ordering, missing Artists, and both graph depths.
- Local browser checks confirm the canonical URL and reload, sidebar controls, all four direct entity types, retained exclusions and empty entity selection across hops, restored defaults, hover incoming/outgoing counts, fitted graph/reset, 589/31 detail counts, direct shortest path, separate longer paths, path paging, maximum length one, and Back/Forward between pending and completed comparisons. No browser console errors were recorded. No study entries were saved.

For Kandinsky, the one-hop preview contains 350 entities and 4,324 original relationships represented by 3,494 directed connection curves; its neighbours include 144 Artists, 143 Items, 57 Exhibitions and 5 Groups. The database contains 3,300 direct neighbours, so this is explicitly not the full neighbourhood. The two-hop preview also contains 350 entities, with 1,099 original relationships represented by 987 curves.

## Verification environment and limits

The temporary Python 3.12 verification environment was extended with CPU PyTorch 2.15.0, PyKEEN 1.11.1 and UMAP 0.5.12 from their official distribution channels. Application dependency constraints and training code were not changed. The environment inherits pandas 3.0.1 despite the project's pandas-below-3 constraint. Its scikit-learn 1.7.2 also differs from the stored PCA version 1.9.1 and emits a version warning. Passing local tests therefore do not establish exact production-environment reproducibility.

Production deployment, cross-browser/mobile behaviour, full accessibility compliance and sustained-load performance remain outside this verification. The historical pilot report describes earlier states; this report supersedes its sampling and verification-status statements for the current local revision.
