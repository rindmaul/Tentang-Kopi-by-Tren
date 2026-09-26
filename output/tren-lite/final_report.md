# TREN Lite blue — model handoff

Status: finished visual reconstruction with explicit reference limitations. All seven modeling stages completed. The primary website has not been modified; the standalone preview is at http://127.0.0.1:4176 while its server is running.

## Files

- `tren-lite.blend`: packed product asset, named meshes, reference cameras and studio lights; stage floor excluded from the scene.
- `tren-lite-studio.blend`: editable construction with text/curves, studio floor and authored cameras.
- `tren-lite.glb`: embedded textures, nine mesh parts, six used product materials, 5,280 triangles, 1,298,076 bytes (1.30 MB decimal).
- `build.py`: deterministic geometry, materials, textures, export and hero/rear renders.
- `validate.py`: fresh-import inspection and standardized multiview rendering using installed Blender Agent Studio scripts.
- `hero.png`, `rear.png`: authored Cycles renders.
- `evidence/contact_sheet.png`: fresh-imported GLB perspective/front/back/left/right/top views.
- `authored-metrics.json`, `exported-metrics.json`, `validation.json`: independent measurements and gates.
- `preview.html`, `preview-server.cjs`: interactive local Three.js viewer. Run `node output/tren-lite/preview-server.cjs` from project root.

## Review and verification

Graybox front and perspective images were opened and compared visually with the supplied product photographs. The wide landscape body, small corner radii and shallow depth read consistently. The final hero and exported six-view contact sheet were opened; front branding, top button, diagonal indicator area, reverse sticker and seams are visible. Hidden port geometry has not been invented.

The first material pass looked too pale; base color and contrast were corrected in source. The sticker's tiny bevel produced degenerate faces; it was replaced with a flat thin sticker body, preserving its dimensions. Final authored and exported geometry contain no reported invalid vertices, missing material faces, degenerate faces or zero-length edges. Triangle counts, bounds, required object names and used material names agree after fresh import. Two unused studio/default material datablocks in the source are excluded from the product-material comparison. Open boundaries on printed geometry and export seam splits are expected for this visualization and do not establish a watertight printing mesh.

The final GLB was loaded in Three.js in the Codex browser. Rear view, mouse drag and reset were exercised and visually checked. No browser error was returned by the console check. The GPU shader compiler emitted a floating-point precision warning; no visible rendering failure was observed. Physical-phone performance and other browser/GPU combinations were not benchmarked.

## Render settings

Blender 5.2.2 LTS, Cycles CPU, 32 samples and denoising; AgX with Medium High Contrast. Hero 1400 x 1000; rear 1100 x 800. Final build/export/two-render run took 26.81 seconds on this machine. Diagnostic GLB views use the skill's independent neutral studio preset, 640 px each; full settings are in evidence/evidence.json. No animation sequence or additional render passes were requested.

## Approximation limits

Case working dimensions are 140 x 76 x 17 mm; these are inferred, not measured. Overall bounds include the raised button and surface markings. Side/top/bottom geometry and thickness need more photographs to establish manufacturing accuracy. The existing project logo is used as a white mask and is not a traced replica of the photographed pad printing. The label is reconstructed with unit-identifying fields blank and a nonfunctional barcode. Plastic micrograin is a deterministic procedural PBR approximation, not a scan of the physical product. No calibrated reference overlay or similarity percentage is claimed.

The GLB carries geometry, UVs and supported material textures. Blender's studio lighting is not embedded in it; the viewer supplies its own environment and lights. Surface color can therefore differ across renderers.
