# Micro-entry layout regression checks, 2026-12-02

The supplied `b_ME-001_v001.jpg` contains wrapped button captions and overlapping
Artist detail rows. Its entry metadata records a 2160 × 1096 viewport, scale
1.3333333730697632, RotatE, Artist 9995 (Wery Emile Auguste), Cluster 9, and the
foreign-object renderer. The original study files were left unchanged.

The capture now uses html2canvas's Canvas renderer. It embeds visible image assets
and draws chip text into bitmap backgrounds in the cloned document. This preserves
white status labels without serializing and reflowing the entire interface through
an SVG foreign object. Hidden native range inputs are excluded from the copy so
their values do not paint over the visible slider thumbs. The application uses
nonwrapping button captions, header buttons that wrap as whole controls, and a
grid for Artist statistics with a separate nonwrapping value column.

## Browser checks

The production capture utility was exercised in the local Chromium in-app browser.
The development harness at
`/embedding-explorer/tests/fixtures/captureLayout.html` renders the real application
and provides a scale selector and an in-memory capture preview. It compares header
button and Artist-detail text bounds and inline styles before and after capture.
Checks were performed after the application data finished loading; changing data
during initial loading can also change the measured layout.

| Case | Observation |
| --- | --- |
| Wery Emile Auguste overview, 2160 × 1096, scale 4/3 | Logo, action captions, accordion titles/counts, Artist statistics, map and slider thumbs present; no overlapping text in the preview; measured live layout unchanged |
| Overview at scale 1.5 | Action captions and statistics remain readable; measured live layout unchanged |
| Klimt Gustav inspection, 1280 × 900 | Header controls fit; Noise text retained after embedding it in the chip background; measured live layout unchanged |
| Capture scale 1 | Inspection layout retains button positions and text alignment |
| Scrolled Artist inspection | Current scroll position, sticky sidebar, compact network nodes/edges/counts and timeline bars/axes retained |
| Actual new-entry action followed by Cancel | Capture precedes the form; preview is available; Cancel returns to the application with zero journal entries |
| Visible broken image | Capture blocked with an error |
| Canvas tainted by an image from another local origin | Capture blocked with an error |
| Loaded SVG and Canvas in the asset fixture | Capture succeeds; live layout unchanged |

The asset checks use `/embedding-explorer/tests/fixtures/captureApplication.html`.
The fixtures do not save captures through the study API. No new study entries were
saved during these checks. These are visual and DOM-bound checks, not automated
pixel-equality tests or a verification of every browser and application state.

## Code and comments

The added capture code and changed application code contain no new explanatory or
AI-style comments. The frontend production build, ESLint, and all 19 existing
frontend tests passed. The build retains its existing large-chunk advisory.
