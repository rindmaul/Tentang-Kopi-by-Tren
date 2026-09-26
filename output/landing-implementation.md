# Landing revision: Tentang Kopi cup and expanded TREN

Latest brief: replace conceptual pouch with the clear Tentang Kopi iced-coffee cup from Downloads/kopi 2.png. Use Downloads/kopi 3.png as art direction for the coffee chapter: pixel-art plantation, flowing coffee, realistic cup and splash, dark chocolate background. Preserve black TREN identity and opening storefront pixel art.

Implemented:
- TREN Mobile Three.js conceptual device, lazy-loaded near viewport, rotation linked to scroll, demand rendering, static fallback and reduced-motion support.
- Expanded partnership sequence Product / Partnership / Community / Opportunity, then member information linked to official TREN source. No speculative specifications or benefits.
- Pixel-art landscape followed by a scroll sequence: stream, cup arrival/scale/rotation, beans, then cup shift and live HTML text reveal.
- AI-adapted Tentang Kopi cup identity from user reference; not an exact photograph cutout. Cup and splash are one raster layer, so their motion is coupled; extra beans animate separately.
- Dark brown taste, process, and menu sections follow the new reference. Existing menu/address/hours retained.

Image assets use built-in image_gen:
- public/images/tentang-kopi-splash.png: image 1 exact product identity, image 2 composition reference; clear open iced-coffee cup, Tentang kopi logo, clockwise tilt, glossy coffee splash around base, beans/droplets, alpha background, no lid and no TREN cup text.
- public/images/coffee-landscape.png: upper landscape from kopi 3 reimagined in wide 16:9 pixel art; Indonesian coffee plantation, mountains, houses, train on viaduct, open sky, no text or product.
- Original generated assets remain in the Codex generated_images directory. A subsequent background-removal experiment was not selected for integration.

Validation completed September 17, 2026:
- Production build and TypeScript passed, lint passed, two menu-data tests passed.
- Revision browser check: Three.js canvas present; no runtime errors; no horizontal overflow at 320/390/768/1440; zero axe WCAG A/AA violations; reduced-motion scene height 844px.
- Existing complete browser suite passed: all four routes, 58 menu items, clipboard, six viewport widths, mobile navigation, no-JS and reduced motion.
- Explicit vertical bounds checks at 320/390/768 confirm coffee copy and CTA fit inside the scene.

Preview http://127.0.0.1:3100. Preview remains noindex. TREN device is conceptual, official product model and detailed specifications are still pending. Site has not been published.

## Transition polish (September 17)

The garden and cup now share one sticky stage and one stream. The pour starts while the garden remains fully visible, then the garden fades into the brown scene as the cup arrives. There is no second stream or reset at a section boundary. Mobile uses a shorter timeline. Without JavaScript or with reduced motion, the garden and cup remain readable in normal document flow.

Hero lower edge fades to the intro's exact cream color. The intro fades to true black below its copy. TREN remains pure black; the garden's top fades from the same black and its lower edge from the same coffee brown. Coffee scene edges match the following taste section.

Validated: build, lint, focused scroll-state assertions (pour visible in garden; final cup state), mobile widths 320/390/768/1440, live reduced-motion change, zero runtime errors and axe violations. Full browser suite passed for routes/menu/clipboard/six viewport widths/no-JS/reduced motion. Visually inspected desktop boundary screenshots and mobile garden/cup screenshots. Preview remains http://127.0.0.1:3100.
