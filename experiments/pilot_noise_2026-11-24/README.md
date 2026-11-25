# Post-pilot improvements and Noise diagnostics — 24 November 2026

**Current follow-up:** at the user's request, the graph context now uses a [compact Artist network](../compact_network_2026-11-25/README.md) with complete aggregate counts and inline paginated selection. The preceding [audit fixes](../application_fixes_2026-11-25/README.md) corrected paths, detail counts and local reloads. The statements below describe earlier pilot and rollback revisions.

The ego-network redesign documented below was reverted at the user's request. The original Canvas network with hover highlighting, sidebar filters, original two-hop default and original backend sampling is restored. The other post-pilot changes remain in place. New journal context identifies this combination as `original-ego-2026-11-24`. Verification details below describe the earlier pilot revision; the restored network is verified separately in the local rollback artifacts.

The two pilot transcripts were reviewed alongside the current implementation. Changes are implemented locally; no deployment or study-record migration was performed.

## Implemented changes

- **Cluster colours:** a deterministic HCL palette with variation in hue and lightness. Colours are allocated using the four nearest cluster centres in the complete 2D projection, then improved by pair swaps to reduce small colour distances between neighbours. The same model-specific mapping is used across the linked views, including 3D. Filtering and zooming do not recolour clusters. Noise remains grey.
- **Noise exploration:** Artist details show three nearby clusters, their distances, their nearest member, and an inspection action. This is an exploratory ranking; the Artist's HDBSCAN label remains unchanged. Assigned Artists are never relabelled by this endpoint.
- **Browser navigation:** selections, inspection modes, pending/completed comparisons, model changes, and 2D/3D changes create history steps. Global Artist filters are stored in each history entry; filter-only updates are debounced by 250 ms. Back/Forward restores and clears filters as appropriate. Map pan/zoom and transient graph controls are not recorded as navigation steps. Repeated effects cannot create duplicate entries while a router update is pending.
- **Micro-entry field 2:** 17 options grouped by map, cluster inspection, Artist inspection, graph/activity, comparison, and exploration controls. Multiple selections and custom labels are supported. Previously recorded labels remain valid. Entries now include `interface_version: pilot-feedback-2026-11-24` in their context. No exact Google Forms option list was available in the repository, so the options follow the actual application views.
- **Viewport legend:** compact labels such as `Cluster 39 · 40 artists` distinguish cluster ID from the number of visible Artists.
- **Ego network:** one hop and 50 nodes initially; radial overview or optional force layout; sparse labels with overlap rejection; a connecting tree initially and other actual incident links on focus; optional all-connections/relationship-label switches. Two-hop subsets reserve space for the second level and preserve connecting paths. Display settings survive hop requests. Type/relation filters and hop selection are beside the graph; timeline aggregation is beside the timeline. Counts explicitly describe the loaded sample. Backend sampling deduplicates repeated neighbours before its limits and distributes second-hop rows between branches. The display does not imply that the sample is the complete graph.

## Famous Artists: what was tested

`evaluate.py` uses the fixed published embeddings and **validation** group memberships, never the held-out test memberships. The comparison uses one published seed per embedding model. The 16 RotatE variants vary minimum cluster size (10–75), minimum samples (1–10), and merge epsilon (0–0.1) in the stored 10-dimensional clustering representation. No embedding retraining was performed.

| Published model | Validation pair F1 | Noise fraction | Clusters | Kandinsky | Klimt | Picasso |
| --- | ---: | ---: | ---: | --- | --- | --- |
| RotatE | 0.1642 | 34.54% | 48 | Noise | Noise | Noise |
| TransE | 0.1059 | 53.57% | 28 | Noise | Noise | Noise |
| DistMult | 0.0725 | 77.33% | 3 | Noise | Noise | Noise |
| ComplEx | 0.1052 | 58.57% | 4 | Noise | Noise | Cluster 3 |

All three remain Noise in all 16 RotatE variants. The published setting (minimum size 50, minimum samples 5) is reproduced by the diagnostic run. Minimum size 50/minimum samples 1 produces a higher validation F1 of 0.2179, 55 clusters, and 29.49% Noise, but still leaves all three unassigned. This is an exploratory result on one fixed seed and reused validation data, not a new model-selection or generalisation result. It would require the existing multi-seed evaluation protocol before changing the published configuration.

**Decision:** retain the current published models and assignments, and add transparent proximity suggestions. ComplEx assigning Picasso is insufficient grounds to prefer it: it does not resolve Kandinsky or Klimt and has a lower validation score here. Fame was not an optimisation target, and no causal claim that fame causes Noise is supported by these tests. The experiment does not establish that every possible embedding or clustering method would fail.

## How nearby clusters are ranked

The API reconstructs the clustering input from each model's own normalisation settings and fitted PCA. For the currently published models this is L2 normalisation followed by PCA to 10 dimensions. For each assigned cluster, it computes the mean Euclidean distance to its five nearest members (or all members if fewer than five), then returns the three smallest distances. A per-cluster `cKDTree` avoids rebuilding neighbour searches per request. Cache keys include the model directory and artifact modification times.

Using local members avoids making a cluster centroid the sole reference, including for non-convex clusters. This is a design choice rather than a validated historical affiliation measure. A unit test covers a non-convex example where centroid ranking is misleading. Distances are not calibrated membership probabilities, and they should not be compared between embedding models. The ranking uses the clustering representation rather than visible UMAP distance or raw-embedding cosine similarity.

| RotatE Noise Artist | Nearby cluster 1 | Nearby cluster 2 | Nearby cluster 3 |
| --- | --- | --- | --- |
| Kandinsky Vassily | 29 (0.543) | 36 (0.545) | 37 (0.580) |
| Klimt Gustav | 46 (0.517) | 44 (0.564) | 45 (0.604) |
| Picasso Pablo | 29 (0.306) | 46 (0.534) | 33 (0.606) |

HDBSCAN's soft membership vectors were also examined. Their largest individual weights for these Artists are only about 0.034–0.040 across the 48 clusters; the total assigned mass is spread across many alternatives. These values were therefore not presented as a single confident reassignment. See the official [soft-clustering documentation](https://hdbscan.readthedocs.io/en/latest/soft_clustering.html) and [parameter-selection documentation](https://hdbscan.readthedocs.io/en/latest/parameter_selection.html). The nearest-member ranking can differ from the soft-vector ranking; its method is displayed explicitly in the UI.

## Colour diagnostics

`color_diagnostics.mjs` compares the previous and updated colours on actual map coordinates. `color_results.json` contains all four models. In RotatE's 192 directed four-neighbour relationships, the minimum CIELAB distance rises from **8.16 to 33.68**, and the count below the diagnostic threshold 30 falls from **19 to 0**. TransE's minimum rises from 8.44 to 39.91. The mean distance decreases: the objective is to remove the worst local ambiguities, not maximise the average. The threshold is an engineering diagnostic, not a perceptual or accessibility guarantee. The allocation is based on 2D centres and does not optimise every pair of intermingled points or every 3D neighbourhood. Cluster identifiers remain available in labels/tooltips. [D3 colour documentation](https://d3js.org/d3-color) describes the colour spaces used.

## Verification and reproduction

- `cd frontend; npm test`: ten targeted tests pass (five pilot-feedback tests and five 3D-orbit tests).
- `npm run build`: passes; Vite still reports a bundle larger than 500 kB. `npm run lint`: passes without warnings after the final hook changes.
- `cd backend; python -m unittest tests.test_nearby_clusters tests.test_model_catalog`: seven tests pass.
- `python experiments/pilot_noise_2026-11-24/smoke_api.py`: read-only API checks cover all four models, all three named Artists, missing Artists, and both graph depths against the configured database. Final Kandinsky samples contain 161 nodes/160 links at one hop and 198 nodes/343 links at two hops; Artist, Exhibition, Group, and Item are represented.
- Browser checks use a local API and an isolated temporary journal with participant `pilot-ui-check`; no pilot participant records are changed. The checks cover nearby-cluster inspection, Back/Forward, pending/completed comparisons, model restoration, graph depth/layout/filters, and micro-entry options and persistence.
- The existing `test_model_api.py` passes its model-isolation and endpoint assertions with the configured database; its Windows temporary-directory cleanup reports a file-lock error. The broader ML test suite cannot complete in the lightweight verification environment because Torch and UMAP are absent. No training code or production dependency constraints were changed.

For reproducibility, the diagnostic environment uses Python 3.12, NumPy 2.3.5, SciPy 1.18.1, scikit-learn 1.7.2, HDBSCAN 0.8.40, and joblib 1.6.0. HDBSCAN 0.8.40 fitting is incompatible with scikit-learn 1.9.1's removed `force_all_finite` argument, so the temporary environment uses 1.7.2. Stored PCA models identify scikit-learn 1.9.1 and emit a version warning; the reconstructed RotatE values agree with stored HDBSCAN input to about 2e-7. Reclustering diagnostics use that stored input directly. This environment limitation is not a claim of production-environment reproducibility.

Run `evaluate.py` from an environment with the ML dependencies to reproduce `results.json`; it takes several minutes. The script checks SHA-256 digests of the published manifest, embeddings, and cluster labels before and after execution. Those files were unchanged. Run the colour and API scripts with the local API available at `127.0.0.1:8000` (or `ARTVIS_API_URL`).

## Follow-up: 3D rotation

The 3D canvas now uses upright orbit-style controls: near-side points follow the drag direction, vertical rotation stops just before either pole, and horizontal turns wrap continuously. Sensitivity depends on canvas size and zoom. The current focus bounds define the pivot (one Artist, a cluster, or a comparison); the overview uses the map origin. Shift/pan mode is chosen at drag start, tooltips are suppressed during dragging, and pending animation frames are reused rather than repeatedly cancelled. No new rendering dependency was added. The fixed-up interaction follows the approach described by the official [OrbitControls documentation](https://threejs.org/docs/pages/OrbitControls.html), implemented in the existing Canvas renderer.

`frontend/tests/orbit3D.test.ts` covers drag direction, vertical limits and immediate reversal, a stationary focused Artist, focus-bound pivots, zoom sensitivity, and continuous repeated turns. Local browser checks cover overview rotation, the vertical stop, focused-Artist rotation, Move mode, wheel zoom, Reset view, and point selection. The test uses participant `rotation-ui-check` and an isolated journal.

## Follow-up: selection autofocus

Artist selections now centre the Artist in the overview and inspection workspaces, including Artists with an assigned cluster. Single-Artist focus uses a moderate zoom of 2.6 in both renderers. Cluster selection fits the complete selected cluster; comparison views continue to fit both selections. Explicit focus requests also handle selecting the same Artist or cluster again after manually panning. Mouse and Enter selection were checked locally, alongside Noise and assigned Artists, cluster selection, Back navigation, and 2D/3D switching. A cancelled-animation-frame reference is cleared during 3D cleanup so development StrictMode remounts cannot leave a permanently pending draw and a blank map. These checks use participant `autofocus-ui-check`; no study entries were saved.
