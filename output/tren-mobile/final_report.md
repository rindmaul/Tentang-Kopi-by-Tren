# TREN mobile - final report

Created in Blender 5.2.2 LTS with deterministic source ../tren-products/build.py and model_tools.py. Product meshes, packed texture maps and GLB included; editable text/curves are retained in the studio file.

- Triangles: 6999
- Mesh parts: 11
- Used materials: 9
- GLB bytes: 1425772
- Authored/fresh-import hard gates: True / True
- Matching bounds: True
- Matching triangle counts and material names: True / True
- Degenerate faces, zero-length edges, missing materials, invalid vertices: zero.

Reviewed graybox, hero/rear and six-view GLB contact sheet. Router socket backplates and Boolean shading corrected after visual review. Overlapping router top cap resolved and fresh-import views inspected. Mobile typography and rear print contrast corrected. Open decal/text surfaces and glTF normal/UV splits are expected; this is a visualization asset, not a watertight manufacturing solid.

Browser: all three product selections load; rear view and orbit inspected, reset/depan controls supplied; no console errors observed. Preview uses local Three.js, capped DPR, event-driven rendering and image fallback. Physical mobile-device performance has not been benchmarked.

Limitations: dimensions inferred from photographs. Hidden faces simplified. Plastic normal/roughness synthesized rather than scanned. Screen artwork recreated. Color varies with lighting. See ../tren-products/modeling-contract.md and README.md.
