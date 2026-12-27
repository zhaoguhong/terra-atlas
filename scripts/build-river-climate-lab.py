"""Rebuild the five river maps from the locked local archives. No network access."""

import argparse
import hashlib
import json
import math
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import numpy as np
import rasterio
import shapefile
from shapely import contains_xy, make_valid, union_all
from shapely.geometry import box, shape


ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = "data/raw/learning/climate_data_0p5.zip"
BECK = "40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71"
LOCK = "scripts/basin-atlas-inputs.lock.json"
STORY = "data/reading/explore/river-climate.json"
OUTPUT = "src/components/reading-labs/riverClimateData.json"
ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+,-/:;=?@[]^_{|}~"
FIELDS = ["HYBAS_ID", "PFAF_ID", "NEXT_DOWN", "SUB_AREA", "ENDO"]

# Half-degree-aligned map frame, selected Natural Earth reaches and lakes.
LAYOUT = {
    1030034260: ((11, -6, 52, 34), """
        nile rosetta-branch damietta-branch blue-nile-73 blue-nile-85 atbara
        white-nile-16 white-nile-17 mountain-nile albert-nile victoria-nile sobat
    """, [1159113191, 1159113145, 1159113595, 1159114279, 1159113265, 1159125095]),
    6030007000: ((-82, -22, -48, 7), """
        amazon madeira tapajos xingu purus maranon ucayali napo negro-78 branco
    """, []),
    4030025450: ((71, 18, 100, 36), """
        ganges yamuna brahmaputra damqogkanbab gandak tista
    """, []),
    7030047060: ((-115, 27, -76, 53), """
        mississippi missouri ohio arkansas tennessee north-platte south-platte platte
    """, []),
    1030020040: ((9, -15, 37, 11), """
        congo-41 congo-43 congo-45 lualaba kasai sankuru sangha ubangi uele
    """, [1159113185, 1159113405, 1159113577, 1159113531, 1159117255]),
}


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def sha(path):
    with (ROOT / path).open("rb") as f:
        digest = hashlib.sha256()
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
        return digest.hexdigest()


def climate():
    assert sha(ARCHIVE) == BECK
    with TemporaryDirectory() as tmp, ZipFile(ROOT / ARCHIVE) as archive:
        path = archive.extract("1991_2020/ensemble_mean_0p5.nc", tmp)
        with rasterio.open(f'netcdf:"{path}":precipitation') as ds:
            assert ds.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
            assert (ds.count, ds.height, ds.width) == (12, 360, 720)
            assert ds.tags()["NETCDF_DIM_time_VALUES"] == "{1,2,3,4,5,6,7,8,9,10,11,12}"
            assert all(ds.tags(i)["units"] == "mm month-1" for i in range(1, 13))
            return ds.read()


def unpack_shapes(geom):
    if hasattr(geom, "geoms"):
        for part in geom.geoms:
            yield from unpack_shapes(part)
    elif not geom.is_empty:
        yield geom


def basins(inputs):
    lock = read(LOCK)
    assert lock["version"] == "1.0" and lock["selectedFields"] == FIELDS
    for part in lock["members"]:
        assert sha(part["path"]) == part["sha256"]
        inputs[part["path"]] = part["sha256"]
    filename = next(p["path"] for p in lock["members"] if p["path"].endswith(".shp"))
    result = {}
    with shapefile.Reader(str(ROOT / filename)) as reader:
        assert len(reader) == lock["expectedFeatures"] == 292
        for feature in reader.iterShapeRecords(fields=FIELDS):
            bid = feature.record.HYBAS_ID
            if bid not in LAYOUT:
                continue
            geom = shape(feature.shape.__geo_interface__)
            poly = union_all([p for p in unpack_shapes(make_valid(geom)) if p.geom_type == "Polygon"])
            assert poly.is_valid and abs(poly.area - geom.area) < 1e-8
            result[bid] = poly
    assert set(result) == set(LAYOUT)
    return result


def pair(value):
    base = len(ALPHABET)
    i, j = divmod(value, base)
    return ALPHABET[i] + ALPHABET[j]


def encode(value):
    # NetCDF stores multiples of 1/16 mm. Two printable characters normally
    # suffice. The last pair is a continuation marker for very wet cells.
    assert value >= 0 and (value * 16).is_integer()
    extra, tail = divmod(int(value * 16), len(ALPHABET) ** 2 - 1)
    return ALPHABET[-1] * (2 * extra) + pair(tail)


def build_map(geo, climate, features, item):
    (west, south, east, north), rivers, lakes = LAYOUT[item["hybas"]]
    frame = box(west, south, east, north)
    assert frame.covers(geo)
    lon, lat = np.meshgrid(np.arange(west + .25, east, .5), np.arange(north - .25, south, -.5))
    mask = contains_xy(geo, lon, lat)
    raw = climate[:, (90 - north) * 2:(90 - south) * 2, (180 + west) * 2:(180 + east) * 2]
    samples = iter(raw[:, mask].T.tolist())
    packed = "".join("".join(map(encode, next(samples))) if yes else "." for yes in mask.flat)
    packed = re.sub(r"\.+", lambda m: "." + pair(len(m.group())), packed)
    width = round((east - west) * 24 * math.cos(math.radians((north + south) / 2)))
    height = (north - south) * 24

    def path(geom, tolerance):
        def coords(ring):
            points = [f"{round((x-west)*width/(east-west))} {round((north-y)*24)}"
                      for x, y in ring.coords]
            return "M" + " ".join(points[:-1] if ring.is_ring else points) + ("Z" if ring.is_ring else "")
        parts = []
        for part in unpack_shapes(geom.simplify(tolerance)):
            if part.geom_type == "Polygon":
                if part.area > .02:
                    parts.append(coords(part.exterior))
                    parts.extend(coords(hole) for hole in part.interiors if hole.length > .6)
            elif part.geom_type == "LineString":
                parts.append(coords(part))
        return "".join(parts)

    points = []
    for city in item["sites"]:
        pos = features[city["id"]]
        assert city["reach"].removeprefix("river-") in rivers.split()
        assert features[city["reach"]].distance(pos) < .06 and geo.contains(pos)
        i, j = math.floor((north - pos.y) * 2), math.floor((pos.x - west) * 2)
        assert mask[i, j]
        points.append(dict(lon=pos.x, lat=pos.y, cell=i * mask.shape[1] + j))
    coast = [p.intersection(frame) for key, p in features.items() if key.startswith("land-") and p.intersects(frame)]
    return dict(id=item["id"], west=west, north=north, width=width, height=height,
                cols=mask.shape[1], rows=mask.shape[0], count=int(mask.sum()), points=points,
                land="".join(path(g, .13) for g in coast), outline=path(geo, .095),
                rivers="".join(path(features["river-" + key], .065) for key in rivers.split()),
                lakes="".join(path(features["lake-" + str(key)], .055) for key in lakes),
                data=packed)


def main(check):
    story = read(STORY)
    inputs = {LOCK: sha(LOCK), ARCHIVE: BECK}
    features = {}
    wanted = {city["id"] for item in story["rivers"] for city in item["sites"]}
    for name in ["land", "rivers", "lakes", "auxiliary-cities"]:
        path = f"public/data/{name}.geojson"
        inputs[path] = sha(path)
        for f in read(path)["features"]:
            key = f["properties"]["id"]
            if name != "auxiliary-cities" or key in wanted:
                features[key] = shape(f["geometry"])
    geo, rain = basins(inputs), climate()
    maps = [build_map(geo[item["hybas"]], rain, features, item) for item in story["rivers"]]
    assert sum(item["count"] for item in maps) == 6119
    output = json.dumps(dict(alphabet=ALPHABET, maps=maps), separators=(",", ":")) + "\n"
    story.update(inputs=inputs, outputs={OUTPUT: hashlib.sha256(output.encode()).hexdigest()})
    for path, text in [(OUTPUT, output), (STORY, json.dumps(story, ensure_ascii=False, indent=2) + "\n")]:
        if check:
            assert (ROOT / path).read_bytes() == text.encode(), path
        else:
            (ROOT / path).write_bytes(text.encode())
        print(path, len(text.encode()), "bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    main(parser.parse_args().check)
