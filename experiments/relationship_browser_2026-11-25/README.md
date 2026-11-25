# Complete relationship browser — 25 November 2026

**Superseded interface:** the user rejected the large two-column view. The current interface is the [compact Artist network](../compact_network_2026-11-25/README.md), which reuses this exhaustive paginated endpoint and adds exact aggregate counts. The remaining text records the preceding revision.

The active Artist inspection now replaces the sampled ego-network drawing and sample-based Top connections chart with two coordinated relationship lists and a compact selected-connection diagram. This follows the user's request for an alternative that keeps records accessible without an unreadable drawing of thousands of overlapping edges. Its usability has not yet been evaluated with study participants.

## Behaviour and scope

The first column lists the selected Artist's complete direct neighbourhood. Selecting any entry opens its complete incident neighbourhood in the second column. Both columns provide independent search, entity-type and relationship-type filters, direction selection, name/relationship-count sorting, and pagination. Type chips and header totals describe the unfiltered neighbourhood; the result caption reports the currently matching entities and relationships. The sort by relationship count measures records linking the listed entity to the column's source, not global graph centrality.

The interface requests 40 entities per page. The API permits page sizes from 1 to 100, with no 350-entity cut-off or other total-neighbour sample limit. Search and filters apply before pagination to all neighbours. Stable ordering includes the element ID as a tie-breaker. New page results reset the list scroll position. Superseded requests use the existing abort/stale-response handling.

Every stored incident relationship contributes to its count. Opposite directions remain separate; parallel records of the same type and direction have an explicit multiplicity. Self-loops are classified separately and counted once. An entity occurs once per result set even when several relationships connect it to the source. Entities without an embedding remain browsable; only opening their embedding inspection is unavailable. Colours and inspection actions use the complete current-model Artist catalogue rather than the globally filtered map subset.

Selecting an entry in either column updates the diagram above the lists. It displays the chosen sequence, directions and multiplicities from those entries. It is descriptive recorded context, not necessarily a shortest path or evidence of personal contact. Entry relationships reflect the filters applied when selected. Clear connection removes the sequence; Reset Artist analysis also resets both lists.

The scope is the complete direct neighbourhood and complete individual branches reached through a selected direct neighbour. The interface does not materialise or claim to display a single deduplicated union of every two-hop entity and every induced edge. Connections between direct neighbours can be inspected by selecting either neighbour and finding the other in the second column. The second-column target completes the displayed sequence; arbitrary deeper traversal is not provided by this two-column view.

Each column has its own controls because its entity types and source differ. The obsolete hop and sample-filter controls were removed from the sidebar; similarity, map and timeline controls remain there. Existing Artist details, comparison paths and exhibition activity are retained. The help text and micro-entry choices now name the relationship browser and selected recorded connection. New entry context uses `relationship-browser-2026-11-25`; old labels and existing entries remain valid.

## Implementation

`GET /artist-inspection/{artist_id}/relationships` returns exact totals, facets and one page. Its optional `source_key` must identify the selected Artist or one of its actual direct neighbours. User filters are query parameters, never interpolated Cypher. The database performs relationship grouping, filtering, ordering and pagination; Python does not truncate an already sampled network.

The original inspection endpoint retains its default graph response for compatibility. The active interface requests `include_graph=false`, so it no longer builds, counts or transfers the old bounded ego sample. The old frontend renderer is no longer mounted. No database records, embedding artifacts, production dependency constraints or study records were changed. No deployment was performed.

## Verification

`verify.py` compares every returned entity and every `(neighbour, relationship type, direction)` multiplicity against separate read-only Neo4j queries. It traverses every page for Kandinsky, an Exhibition and Picasso as a second-column source:

| Column source | Distinct entities | Stored relationships | Verified pages at size 100 |
| --- | ---: | ---: | ---: |
| Kandinsky Vassily | 3,300 | 8,391 | 33 |
| 2. Deutsche Künstlerbund Ausstellung | 339 | 339 | 4 |
| Picasso Pablo | 1,529 | 3,816 | 16 |

The check also covers search, empty results, filtered totals, last-page Items, sorting, direction totals, invalid query values, unavailable/unrelated sources, and the inspection-details response without sampled graph data. Results are in `results.json`. Run with the configured Neo4j connection and a local API; `ARTVIS_API_URL` overrides the default `http://127.0.0.1:8011`. Queries are read-only. Recorded duration includes all requests and reference queries and is not an isolated API benchmark.

The existing 20 backend tests pass; the additional regression test confirms that details loading never builds or counts the sampled graph. All 13 frontend regression tests, TypeScript, ESLint and the production build pass. Some frontend tests cover retained legacy helpers rather than the new relationship browser. The build retains its existing large-main-bundle warning (about 1.07 MB / 309 kB gzip).

Local browser checks at the default viewport verify: full totals; page 83 reaching entities 3,281–3,300; all 589 Items including the last page; independent column filters; Exhibition-to-Location traversal; name search; incoming/outgoing parallel counts for Picasso (five each); empty-result recovery; filter reset; selected-connection clearing; Artist inspection and Back navigation; and Reset Artist analysis. New pages start at the top of their lists. The final browser console contains no errors or warnings. No journal entries were saved.

Testing used the existing temporary environment described in the [audit-fixes report](../application_fixes_2026-11-25/README.md), including its pandas and stored-PCA/scikit-learn version differences. No new dependencies were added for this feature. These checks do not establish exact production-environment reproducibility, cross-browser/mobile behaviour, full accessibility compliance or sustained-load performance.
