# Menu page source and design

The names and prices come from the user-supplied `MENU LENGKAP UNTUK BUKU MENU GRAB.xlsx`, sheet **Daftar Menu**. No workbook changes were made.

| Category | Name cells | Price cells | Items |
| --- | --- | --- | --- |
| Ice Coffee | C4:C17 | D4:D17 | 14 |
| Hot Drinks | C21:C36 | D21:D36 | 16 |
| Non Coffee | H4:H13 | I4:I13 | 10 |
| Makanan | H18:H26 | I18:I26 | 9 |
| Snacks | H30:H37 | I30:I37 | 8 |
| Additional Menu | C40:C54 | D40:D54 | 15 |

Total: **72 items**. `Daftar Menu` is authoritative because the separate food sheet omits Doubel Indomie Varian + Telur. Names, including source spelling, are preserved apart from trimming surrounding whitespace. Numeric and text prices are normalized to rupiah integers. The pastry range remains Rp10.000 to Rp25.000. The workbook filename refers to Grab; these prices have not been independently confirmed as dine-in prices.

Re-import with `python scripts/import-menu.py "path/to/MENU LENGKAP UNTUK BUKU MENU GRAB.xlsx"`. The script reads the first worksheet, expected to be Daftar Menu, and writes `backend/internal/catalog/data/menu.json` while preserving the reviewed descriptions, tags, and photo mappings. A new ID without editorial metadata fails explicitly so it can be reviewed before entering the API. Review any changed workbook structure before importing a later version.

The existing cream `#f2ece2`, Georgia display type, local Outfit body font, global navigation and gallery photos establish the brand baseline. The menu is redesigned as a visual editorial page, with four columns on desktop, two on tablet and one on mobile. Design dials: variance 6, motion 3, density 3. User-requested cream, serif, numbered category titles and product cards take precedence over generic skill defaults.

Descriptions and tags are editorial additions inferred from menu names, not confirmed recipes. Best Seller and Signature claims were omitted because the workbook does not establish them. The featured item is the existing Palm Sugar Coffee Latte at Rp20.000.

## Image assets

`public/images/menu/` contains seven generated WebP assets. Generated with the built-in imagegen tool, then encoded to WebP without retouching. Six are 3 × 3 equal-tile photographic atlases displayed using CSS crops, and one is the featured image. Product visuals are illustrations, disclosed on the page. Actual serving size, ingredients and presentation may differ. The espresso-machine and seating lifestyle images are existing gallery photos.

Prompt set: professional photorealistic Indonesian cafe product photography, consistent warm cream travertine tabletop, beige plaster background, natural directional morning light, realistic material detail, generous margins, no captions, borders or watermarks. For each atlas, request exactly three columns and three rows of equal square independent photographs with no gutters. Tile order is left to right, top to bottom:

- `iced.webp`: iced americano; cafe latte; cappuccino; dolce latte; affogato; hazelnut latte; caramel latte; coconut latte; vanilla latte. Clear glasses except affogato in a dessert bowl.
- `hot.webp`: espresso; double espresso; americano; cafe latte; cappuccino; hazelnut latte; caramel latte; coconut latte; vanilla latte. Cream ceramic cups, camera slightly above the table.
- `flavors.webp`: iced tiramisu; iced pandan; iced coconut sugar; iced mochaccino; hot chocolate; hot red velvet; hot matcha; hot tiramisu; hot pandan.
- `non-coffee.webp`: orange squash; strawberry squash; melon squash; lychee squash; cocopandan squash; iced tea; orange juice; iced chocolate; iced red velvet.
- `food.webp`: noodles with egg; noodles; nasi goreng Jawa; rice with fried chicken; rice with green chili chicken; rice with red chili chicken; chicken katsu with rice; fries; fried sausages.
- `snacks.webp`: iced matcha; chicken wings; fries and sausage platter; dimsum; croissant; fried banana; vanilla ice cream; chocolate ice cream; strawberry ice cream.
- `signature.webp`: landscape editorial hero, iced palm sugar latte in a large clear glass centered slightly right, visible palm sugar and milk layers, espresso, ice and condensation. Cream stone pedestal and beige plaster wall, soft warm afternoon light, subtle leaf shadows, a few coffee beans and palm sugar beside the glass. Small text on the glass: “Kopi” / “by TREN”. No graphical interface or other text.

Variants with the same overall presentation share representative photos; the source workbook contains no product photographs.
