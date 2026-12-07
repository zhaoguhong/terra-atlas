"""Build the 2024 monthly snow maps from NASA GIBS and the bundled land geometry.

Run from the repository root with Python, Pillow and NumPy. Raw inputs are cached
in data/raw. Existing source manifests pin the responses used for this release.
"""
import hashlib
import json
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlencode

import numpy as np
from PIL import Image, ImageDraw

CACHE = Path("data/raw/season-snow")
OUTPUT = Path("public/season-snow")
MANIFEST = Path("public/data/season-snow.json")
COLORS_URL = "https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_NDSI_Snow_Cover.xml"
WMS_URL = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
LAYER = "MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct"
LAND = Path("public/data/land.geojson")
SIZE = (1440, 720)
PALETTE = ["#c1d1d2", "#eee8d7", "#c1daeb", "#87b9d7", "#5399bd", "#296c99", "#133f72"]
CACHE.mkdir(parents=True, exist_ok=True)
OUTPUT.mkdir(parents=True, exist_ok=True)
previous = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
pinned = {record["url"]: record["sha256"] for record in previous.get("inputs", [])}
inputs = []


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fetch(name, url):
    path = CACHE / name
    if not path.exists():
        temp = path.with_suffix(".part")
        for attempt in range(4):
            subprocess.run(["curl", "-fsSL", "--retry", "3", "--max-time", "60", url, "-o", temp], check=True)
            if name.endswith(".xml") or temp.read_bytes().startswith(b"\x89PNG"):
                temp.replace(path)
                break
            time.sleep(attempt + 1)
        else:
            raise ValueError(f"No image returned for {url}")
    digest = sha(path)
    if url in pinned and pinned[url] != digest:
        raise ValueError(f"Source changed: {url}")
    inputs.append({"url": url, "sha256": digest})
    return path


def basemap():
    image = Image.new("P", SIZE, 0)
    image.putpalette(bytes.fromhex("".join(c[1:] for c in PALETTE)))
    draw = ImageDraw.Draw(image)
    for feature in json.loads(LAND.read_text())["features"]:
        geometry = feature["geometry"]
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        for rings in polygons:
            for index, ring in enumerate(rings):
                pixels = [((lon + 180) * 4, (90 - lat) * 4) for lon, lat in ring]
                draw.polygon(pixels, fill=int(index == 0))
    return image


def rgb_code(values):
    return (values[..., 0] << 16) | (values[..., 1] << 8) | values[..., 2]


# The GIBS rendering collapses zero and masked values to transparent pixels.
# Decode only exact, nontransparent, positive percentage color codes.
colormap = ET.parse(fetch("color.xml", COLORS_URL))
lookup = {}
for item in colormap.findall(".//ColorMapEntry"):
    if item.get("transparent") == "true":
        continue
    value = int(item.attrib["sourceValue"].strip("[]"))
    if 1 <= value <= 100:
        rgb = np.array(list(map(int, item.attrib["rgb"].split(","))), dtype=np.uint32)
        lookup[int(rgb_code(rgb))] = 2 + (value - 1) // 20
base = basemap()
months = []
for month in range(1, 13):
    date = f"2024-{month:02d}-01"
    url = WMS_URL + "?" + urlencode(dict(
        SERVICE="WMS", REQUEST="GetMap", VERSION="1.1.1", LAYERS=LAYER, STYLES="",
        FORMAT="image/png", TRANSPARENT="TRUE", SRS="EPSG:4326", BBOX="-180,-90,180,90",
        WIDTH=SIZE[0], HEIGHT=SIZE[1], TIME=date,
    ), safe="/:,")
    with Image.open(fetch(date + ".png", url)) as source:
        assert source.size == SIZE
        pixels = np.asarray(source.convert("RGBA")).astype(np.uint32)
    codes = rgb_code(pixels)
    visible = pixels[..., 3] != 0
    if not visible.any() or not set(np.unique(codes[visible])).issubset(lookup):
        raise ValueError("Empty month or unexpected palette: " + date)
    unique, inverse = np.unique(codes[visible], return_inverse=True)
    bins = np.array([lookup[code] for code in unique], dtype=np.uint8)
    result = np.array(base)
    result[visible] = bins[inverse].reshape(-1)
    image = Image.frombytes("P", SIZE, result.tobytes())
    image.putpalette(base.getpalette())
    path = OUTPUT / (date[:7] + ".png")
    image.save(path, optimize=True)
    months.append({"month": month, "path": str(path.relative_to("public")), "sha256": sha(path)})
assert len({m["sha256"] for m in months}) == 12
city_names = {"拉萨", "哈尔滨", "东京", "芝加哥", "温哥华", "布宜诺斯艾利斯", "圣地亚哥"}
city_labels = [{"name": p["name"], "coordinates": p["coordinates"]}
               for p in json.loads(Path("public/data/learning-climate.json").read_text())["places"]
               if p["name"] in city_names]
assert len(city_labels) == len(city_names)
manifest = {
    "layer": LAYER, "year": 2024, "version": "MOD10CM.061",
    "citation": "Hall, D. K. & Riggs, G. A. (2021). MODIS/Terra Snow Cover Monthly L3 Global 0.05Deg CMG, Version 61. NASA NSIDC DAAC. Global, January–December 2024. Accessed 2026-12-02.",
    "doi": "https://doi.org/10.5067/MODIS/MOD10CM.061",
    "license": "NASA Earth Science open data; NSIDC requests attribution to the data creators.",
    "policy": "https://nsidc.org/data/data-programs/nsidc-daac/citing-nsidc-daac",
    "processing": "以 EPSG:4326 从 NASA GIBS 获取每月全球 1440×720 显示图。按原色表识别有积雪的像元并分为五档；0% 和无有效观测在 GIBS 渲染中同为透明，叠加 Natural Earth 海陆底图。等经纬投影视图按地区裁切。",
    "nativeResolutionDegrees": 0.05, "displayResolutionDegrees": 0.25,
    "palette": PALETTE, "basemap": {"path": str(LAND), "sha256": sha(LAND)},
    "inputs": inputs, "months": months, "cityLabels": city_labels,
}
MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
print("Verified and wrote 12 distinct global monthly snow maps.")
