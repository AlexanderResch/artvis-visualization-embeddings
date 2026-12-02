# Micro-entry capture verification, 2026-12-02

This is the historical verification of the foreign-object implementation. A later
participant screenshot exposed wrapping and overlapping labels at another scale.
That renderer has been replaced; see [the layout regression checks](layout-regression.md)
for the current implementation and its verification.

At this stage the capture used html2canvas's foreign-object renderer so the browser rendered
text, controls, and SVG content. The previous Canvas renderer omitted the header
logo and the text in the Artist sidebar's Noise status chip. Visible image assets
are embedded as bitmaps. Missing or unreadable visible image/Canvas assets stop
the capture. Only the cloned document is adjusted for page/panel scroll positions
and hidden input placeholders.

## Browser checks

The live application and enlarged micro-entry preview were compared visually in
the local Chromium in-app browser, at a 1280 by 720 viewport and capture scale 1.5.
These are visual regression checks, not an automated pixel-equality comparison or
an exhaustive test of every browser, interaction state, or viewport size.

| View or case | Content compared | Result |
| --- | --- | --- |
| Artist Inspection, Klimt Gustav | Noise status text, name, filter labels, 2D embedding map | Present |
| Scrolled Artist Inspection | Sticky sidebar, grouped network edges, node shapes/counts, exhibition timeline bars/axes | Present at the current page scroll position |
| Internally scrolled Artist sidebar | Network controls, similarity sliders, expanded map/timeline controls | Same visible control section retained |
| Selected recorded connection | Artist to Exhibition arrow, node labels/shapes, relationship direction | Present |
| Cluster Inspection, Cluster 46 | Map outline/labels, gender chips, member names, numerical columns, location chips | Present |
| Internally scrolled cluster member table | Later member rows and sticky column headers | Same rows and headers retained |
| Cluster Comparison, Clusters 46 and 47 | A/B statistics, counts, percentages, category bars and differences | Present |
| Artist Comparison, Klimt Gustav and Moll Carl | Connecting-path nodes, Artist names and CO_EXHIBITED edge label; path controls | Present |
| Overview in 3D | Header logo, histogram, filter/count labels, 3D point map, mode controls | Present |

The final 3D preview was saved through the normal form. Its JPEG was opened from
disk and checked again. The entry records the original capture time, viewport,
and `context.screenshot_renderer = "browser-foreign-object"`. Its readable filename
is `QA-Screenshot-Fix_ME-001_v001.jpg`.

All preceding application previews were canceled. Only this one test entry was
written. Its participant folder was moved out of the study data into the workspace
QA archive at `tmp/MicroEntry_Rendering_QA_2026-12-02/QA-Screenshot-Fix/`.

## Failure and recovery checks

The development fixture at
`/embedding-explorer/tests/fixtures/captureApplication.html` imports the production
capture utility. No study API requests are made by this fixture.

- A loaded SVG logo and a Canvas containing the text 42 were captured successfully.
- Adding a broken visible image blocked capture.
- Drawing a local image from another origin into the Canvas made it unreadable;
  capture was blocked instead of producing an image with that visualization missing.
- Resetting the fixture restored successful capture.

The frontend production build, ESLint, and all 19 existing frontend tests passed.
The build still reports the existing large-chunk advisory.
