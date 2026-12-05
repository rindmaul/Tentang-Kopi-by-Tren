"""Import the supplied menu workbook without modifying it (Python standard library).

Usage: python scripts/import-menu.py path/to/menu.xlsx
The most complete sheet, Daftar Menu, is the authoritative source.
"""

import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def read_menu(path):
    with zipfile.ZipFile(path) as archive:
        strings = [
            "".join(node.itertext())
            for node in ET.fromstring(archive.read("xl/sharedStrings.xml")).findall("m:si", NS)
        ]
        sheet = ET.fromstring(archive.read("xl/worksheets/sheet1.xml"))
        cells = {}
        for cell in sheet.findall(".//m:c", NS):
            value = cell.find("m:v", NS)
            if value is not None:
                cells[cell.attrib["r"]] = strings[int(value.text)] if cell.get("t") == "s" else value.text

    groups = [
        ("kopi-dingin", "Ice Coffee", "C", "D", 4, 17),
        ("minuman-panas", "Hot Drinks", "C", "D", 21, 36),
        ("non-kopi", "Non Coffee", "H", "I", 4, 13),
        ("makanan", "Makanan", "H", "I", 18, 26),
        ("camilan", "Snacks", "H", "I", 30, 37),
        ("tambahan", "Additional Menu", "C", "D", 40, 54),
    ]
    result = []
    for category_id, label, name_col, price_col, start, end in groups:
        items = []
        for row in range(start, end + 1):
            name = cells[f"{name_col}{row}"].strip()
            amounts = [int(value.replace(".", "")) for value in re.findall(r"\d[\d.]*", cells[f"{price_col}{row}"])]
            slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
            item = {"id": f"{category_id}-{slug}", "name": name, "price": amounts[0]}
            if len(amounts) > 1:
                item["maxPrice"] = amounts[1]
            items.append(item)
        result.append({"id": category_id, "label": label, "items": items})
    return result


if __name__ == "__main__":
    data = read_menu(sys.argv[1])
    destination = (
        Path(__file__).resolve().parents[1]
        / "backend/internal/catalog/data/menu.json"
    )
    current = json.loads(destination.read_text(encoding="utf-8"))
    current_categories = {category["id"]: category for category in current}
    current_items = {
        item["id"]: item for category in current for item in category["items"]
    }
    for category in data:
        existing_category = current_categories[category["id"]]
        category["description"] = existing_category["description"]
        for item in category["items"]:
            existing_item = current_items.get(item["id"])
            if existing_item is None:
                raise ValueError(f"metadata editorial belum ada: {item['id']}")
            item["categoryId"] = category["id"]
            for key in ("description", "tags", "photo"):
                if key in existing_item:
                    item[key] = existing_item[key]
    destination.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {sum(len(category['items']) for category in data)} items in {len(data)} categories.")
