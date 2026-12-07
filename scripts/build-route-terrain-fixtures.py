"""Rebuild the three offline route checks. Requires numpy, Pillow, pyproj and rasterio."""
import hashlib
import json
import math
import subprocess
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import rasterio
from PIL import Image
from pyproj import Geod

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests/fixtures/route-terrain"
CACHE = ROOT / "data/raw/route-audit"
SPHERE = Geod(a=6371008.8, f=0)
TERRARIUM = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium"
COPERNICUS = "https://copernicus-dem-90m.s3.amazonaws.com"
lock_path = FIXTURES / "inputs.sha256.json"
locked = json.loads(lock_path.read_text()) if lock_path.exists() else {}
inputs = {}


def fetch(url):
    path = CACHE / url.split("/", 3)[-1]
    if url.startswith(COPERNICUS):
        path = CACHE / path.name
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        tmp = path.with_suffix(".tmp")
        subprocess.run(["curl", "-fsSL", "--retry", "3", "--max-time", "120", url, "-o", tmp], check=True)
        tmp.replace(path)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if url in locked and digest != locked[url]:
        raise ValueError(f"Upstream input changed: {url}")
    inputs[url] = digest
    return path


def profile(points, steps):
    coords = [points[0]]
    for start, end, count in zip(points, points[1:], steps):
        if count > 1:
            coords.extend(SPHERE.npts(*start, *end, count - 1))
        coords.append(end)
    return coords


def pixels(coords, zoom):
    scale = 256 * 2**zoom
    result = []
    for lon, lat in coords:
        x = math.floor(scale * (lon + 180) / 360)
        y = math.floor(scale * (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2)
        result.append((f"{zoom}/{x//256}/{y//256}", x % 256, y % 256))
    return result


def cop_key(coord):
    lon, lat = map(math.floor, coord)
    return f"Copernicus_DSM_COG_30_N{lat:02}_00_E{lon:03}_00_DEM"


@lru_cache(maxsize=6)
def cop_raster(key):
    with rasterio.open(CACHE / (key + ".tif")) as ds:
        return ds.read(1), ~ds.transform, ds.nodata


def cop_heights(coords):
    # COGs are point grids. Clamp the half cell at a one-degree tile edge.
    result = []
    for coord in coords:
        data, inverse, nodata = cop_raster(cop_key(coord))
        col, row = inverse * coord
        value = float(data[min(data.shape[0]-1, max(0, math.floor(row))),
                           min(data.shape[1]-1, max(0, math.floor(col)))])
        if value == nodata or not math.isfinite(value):
            raise ValueError(f"Reference grid missing at {coord}")
        result.append(value)
    return np.array(result)


def gain(heights):
    return round(float(np.maximum(0, np.diff(heights)).sum()))


def audit(stops, staging):
    points = [p["coordinate"] for p in stops]
    lengths = [SPHERE.inv(*a, *b)[2] / 1000 for a, b in zip(points, points[1:])]
    km = sum(lengths)
    dense = profile(points, [math.ceil(d / .2) for d in lengths])
    keys = sorted(set(map(cop_key, dense + points)))
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(fetch, [f"{COPERNICUS}/{k}/{k}.tif" for k in keys]))
    dense_gain = gain(cop_heights(dense))
    output = {"km": round(km, 3), "ellipsoidKm": round(Geod(ellps="WGS84").line_length(*zip(*points))/1000, 3),
              "denseCopernicusGain": dense_gain, "denseSamples": len(dense)}
    for name, intervals in [("legacy", 200), ("adaptive", min(800, max(200, math.ceil(km/.4))))]:
        steps = [max(1, math.floor(intervals*d/km+.5)) for d in lengths]
        coords = profile(points, steps)
        for zoom in range(12, -1, -1):
            locations = pixels(coords, zoom)
            tiles = sorted({t for t, _, _ in locations})
            if len(tiles) <= 32:
                break
        with ThreadPoolExecutor(6) as pool:
            paths = list(pool.map(fetch, [f"{TERRARIUM}/{t}.png" for t in tiles]))
        originals = {t: np.asarray(Image.open(p).convert("RGBA")) for t, p in zip(tiles, paths)}
        heights = []
        for tile, x, y in locations:
            r, g, b, alpha = map(int, originals[tile][y, x])
            assert alpha == 255
            heights.append(256*r + g + b/256 - 32768)
        if name == "adaptive":
            # Keep only the actual samples and a one-pixel collar for roundoff.
            for tile in tiles:
                sparse = np.zeros_like(originals[tile])
                for t, x, y in locations:
                    if t == tile:
                        region = np.s_[max(0,y-1):y+2, max(0,x-1):x+2]
                        sparse[region] = originals[tile][region]
                path = staging / "tiles" / (tile+".png")
                path.parent.mkdir(parents=True, exist_ok=True)
                if path.exists():
                    previous = np.asarray(Image.open(path))
                    sparse = np.where(sparse[:,:,3:4] > 0, sparse, previous)
                Image.fromarray(sparse).save(path)
        reference = cop_heights(coords)
        errors = np.abs(np.array(heights) - reference)
        worst = int(np.argmax(errors))
        output[name] = {"samples": len(coords), "zoom": zoom, "tiles": tiles, "stepKm": round(max(d/n for d,n in zip(lengths,steps)), 3),
                        "min": round(min(heights)), "max": round(max(heights)), "gain": gain(heights),
                        "copernicusGain": gain(reference), "mae": round(float(errors.mean()),1),
                        "p95": round(float(np.percentile(errors,95)),1), "maxAbs": round(float(errors.max()),1),
                        "worstPoint": {"coordinate": [round(v,6) for v in coords[worst]],
                                       "terrarium": round(heights[worst]), "copernicus": round(reference[worst])},
                        "stops": [[round(heights[i]), round(reference[i])] for i in [0,*np.cumsum(steps)]]}
    return output


if __name__ == "__main__":
    routes = json.loads((FIXTURES / "routes.json").read_text())
    with TemporaryDirectory(dir=FIXTURES) as tmp:
        staging = Path(tmp)
        results = {name: audit(stops, staging) for name, stops in routes.items()}
        (staging / "expected.json").write_text(json.dumps(results, indent=2) + "\n")
        (staging / lock_path.name).write_text(json.dumps(inputs, sort_keys=True, indent=2) + "\n")
        obsolete = set((FIXTURES / "tiles").glob("*/*/*.png"))
        for src in staging.rglob("*"):
            if src.is_file():
                dst = FIXTURES / src.relative_to(staging)
                dst.parent.mkdir(parents=True, exist_ok=True)
                src.replace(dst)
                obsolete.discard(dst)
        for path in obsolete:
            path.unlink()
