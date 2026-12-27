#!/usr/bin/env python3
"""Sample each displayed province transect from the existing, locked relief inputs.

Run from the root after preparing the raw files for build-province-relief.py.
Use --check to compare without writing. Requires the relief builder and pyproj.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from pyproj import Geod
import rasterio
import shapely

sys.dont_write_bytecode = True
BUILD = Path("scripts/build-province-relief.py")
LOCK = json.loads(Path("data/reading/province-relief-build.json").read_text())
ITEMS = json.loads(Path("data/reading/explore/provinces.json").read_text())["items"]
LABELS = json.loads(Path("data/reading/province-relief-labels.json").read_text())
OUT = Path("src/explore/provinces/profiles.json")
GEOD = Geod(ellps="WGS84")
for source, digest in LOCK["inputs"].items():
    assert hashlib.sha256(Path(source).read_bytes()).hexdigest() == digest, source
spec = importlib.util.spec_from_file_location("relief", BUILD)
relief = importlib.util.module_from_spec(spec)
spec.loader.exec_module(relief)
TILES = json.loads(relief.LOCK.read_text())


def sample(task, record):
    place, feature, geom, width, height, left, top, step, tiles = task
    labels = {name: relief.mercator(lon, lat) for lon, lat, name, *_ in LABELS[place]}
    start, end = [np.array(labels[name]) for name in record["line"]]
    endpoints = (np.array([start, end]) - (left, top)) / step
    assert np.all(endpoints >= 0) and np.all(endpoints < (width, height))
    z = tiles[0][0]
    world = 256 * 2**z
    count = min(161, round(np.linalg.norm(end-start) * world) + 1)
    x, y = np.linspace(start, end, count).T
    lon = x * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2*y))))
    _, _, distances = GEOD.inv(lon[:-1], lat[:-1], lon[1:], lat[1:])
    meters = np.rint(np.r_[0, np.cumsum(distances)]).astype(int)
    assert np.all(np.diff(meters) > 0)
    heights = np.full(count, np.nan)
    sx, sy = (x * world).astype(int), (y * world).astype(int)
    for tile in tiles:
        _, tx, ty = tile
        hit = (sx // 256 == tx) & (sy // 256 == ty)
        if not hit.any():
            continue
        name = relief.key(tile)
        path = relief.CACHE / name
        assert name in LOCK["figures"][place]["tiles"]
        assert hashlib.sha256(path.read_bytes()).hexdigest() == TILES[name], name
        with Image.open(path) as im:
            rgb = np.asarray(im.convert("RGB"), dtype=float)[sy[hit] % 256, sx[hit] % 256]
            heights[hit] = rgb[:, 0]*256 + rgb[:, 1] + rgb[:, 2]/256 - 32768
    assert np.isfinite(heights).all()
    # For these three coastal scenes, use the exact same WorldCover source
    # as the figure. Do not interpolate an elevation across observed water.
    water = np.zeros(count, dtype=bool)
    for tile in relief.COASTS.get(place, []):
        path = relief.CACHE / "coasts" / (tile + ".tif")
        assert hashlib.sha256(path.read_bytes()).hexdigest() == LOCK["coasts"][tile], tile
        with rasterio.open(path) as src:
            water |= np.fromiter((value[0] == 80 for value in src.sample(zip(lon, lat))), dtype=bool)
    values = [None if sea or (place in relief.COASTS and elev < 0) else round(float(elev)) for sea, elev in zip(water, heights)]
    inner = shapely.contains_xy(geom, lon, lat).sum()
    assert place in relief.COASTS or (inner == count and heights.min() >= 0), place
    print(f"{place:18} {inner:3}/{count} in reference, {water.sum():2} coastal water, "
          f"{meters[-1]/1000:6.1f} km, {heights.min():5.0f}…{heights.max():5.0f} m")
    return dict(points=endpoints.round(2).tolist(), meters=meters.tolist(), heights=values)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check = parser.parse_args().check
    tasks = {task[0]:task for task in relief.map_tasks() if task[3] == relief.WIDTH}
    assert set(tasks) == set(LABELS) == {r["id"] for r in ITEMS}
    profiles = {r["id"]:sample(tasks[r["id"]], r) for r in ITEMS}
    data = json.dumps(profiles, separators=(",", ":")) + "\n"
    if check:
        assert OUT.read_text() == data
    else:
        OUT.write_text(data)
    print(OUT, hashlib.sha256(data.encode()).hexdigest())


if __name__ == "__main__":
    main()
