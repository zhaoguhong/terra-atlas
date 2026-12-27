"""Rebuild the three offline route checks. Requires numpy, Pillow, pyproj and rasterio."""
import argparse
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
GLO_CELLS = 1200  # Three arc seconds along both axes at these routes' latitudes.
lock_path = FIXTURES / "inputs.sha256.json"
locked = json.loads(lock_path.read_text()) if lock_path.exists() else {}
inputs = {}


def fetch(url, *, offline=False, checksums=locked):
    path = CACHE / url.split("/", 3)[-1]
    if url.startswith(COPERNICUS):
        path = CACHE / path.name
    if offline and (not path.exists() or url not in checksums):
        raise ValueError(f"Comparison requires a locked local input: {url}")
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        subprocess.run(["curl", "-fsSL", "--retry", "3", "--max-time", "120", url, "-o", tmp], check=True)
        tmp.replace(path)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if url in checksums and digest != checksums[url]:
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


def pixel_xy(lon, lat, zoom):
    scale = 256 * 2**zoom
    return (scale * (lon + 180) / 360,
            scale * (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2)


def pixels(coords, zoom):
    result = []
    for lon, lat in coords:
        x, y = map(math.floor, pixel_xy(lon, lat, zoom))
        result.append((f"{zoom}/{x//256}/{y//256}", x % 256, y % 256))
    return result


def cop_key(coord):
    # Each COG keeps the north and west grid points. Its east and south
    # neighbours own the shared column and row, including half a cell on
    # this side of the degree line.
    half = 0.5 / GLO_CELLS
    lon = math.floor(coord[0] + half)
    lat = math.ceil(coord[1] - half) - 1
    return f"Copernicus_DSM_COG_30_N{lat:02}_00_E{lon:03}_00_DEM"


@lru_cache(maxsize=6)
def cop_raster(key):
    with rasterio.open(CACHE / (key + ".tif")) as ds:
        if ds.shape != (GLO_CELLS, GLO_CELLS) or not all(math.isclose(r, 1/GLO_CELLS) for r in ds.res):
            raise ValueError(f"Unexpected GLO-90 grid spacing in {key}")
        return ds.read(1), ~ds.transform, ds.nodata


def cop_heights(coords):
    result = []
    for coord in coords:
        data, inverse, nodata = cop_raster(cop_key(coord))
        col, row = map(math.floor, inverse * coord)
        if not (0 <= row < data.shape[0] and 0 <= col < data.shape[1]):
            raise ValueError(f"Reference cell outside its tile at {coord}")
        value = float(data[row, col])
        if value == nodata or not math.isfinite(value):
            raise ValueError(f"Reference grid missing at {coord}")
        result.append(value)
    return np.array(result)


def gain(heights):
    return round(float(np.maximum(0, np.diff(heights)).sum()))


def terrain_heights(locations, originals):
    heights = []
    for tile, x, y in locations:
        r, g, b, alpha = map(int, originals[tile][y, x])
        if alpha != 255:
            raise ValueError(f"Terrain missing in {tile} at {x}, {y}")
        heights.append(256*r + g + b/256 - 32768)
    return heights


def compare_sampling(coords, zoom, originals, nearest, reference):
    """Use only the budgeted tiles. A missing neighbour keeps the original value."""
    estimates = []
    fallback = 0
    for (lon, lat), original in zip(coords, nearest):
        # The projection gives pixel edges. The observations are at the centres.
        x, y = (v - .5 for v in pixel_xy(lon, lat, zoom))
        col, row = math.floor(x), math.floor(y)
        total = 0
        for u, v in [(col, row), (col+1, row), (col, row+1), (col+1, row+1)]:
            tile = originals.get(f"{zoom}/{u//256}/{v//256}")
            if tile is None or tile[v % 256, u % 256, 3] != 255:
                fallback += 1
                total = original
                break
            r, g, b, _ = map(int, tile[v % 256, u % 256])
            total += (1-abs(x-u)) * (1-abs(y-v)) * (256*r + g + b/256 - 32768)
        estimates.append(total)

    def metrics(values):
        errors = np.abs(np.asarray(values) - reference)
        return dict(mae=round(float(errors.mean()), 1), p95=round(float(np.percentile(errors, 95)), 1),
                    maxAbs=round(float(errors.max()), 1), worstIndex=int(np.argmax(errors)), gain=gain(values))

    return dict(samples=len(coords), zoom=zoom, tiles=len(originals), fallback=fallback,
                current=metrics(nearest), bilinear=metrics(estimates))


def route_geometry(stops):
    points = [p["coordinate"] for p in stops]
    lengths = [SPHERE.inv(*a, *b)[2] / 1000 for a, b in zip(points, points[1:])]
    return points, lengths


def route_steps(lengths, legacy=False):
    km = sum(lengths)
    intervals = 200 if legacy else min(800, max(200, math.ceil(km/.4)))
    return [max(1, math.floor(intervals*d/km+.5)) for d in lengths]


def refine(stops):
    """Vary sample spacing and tile zoom independently around the pinned outlier."""
    expected = json.loads((FIXTURES / "expected.json").read_text())["chuanzang"]["adaptive"]
    target = expected["worstPoint"]["coordinate"]
    points, lengths = route_geometry(stops)
    coords = profile(points, route_steps(lengths))
    matches = [i for i, c in enumerate(coords) if [round(v, 6) for v in c] == target]
    radius, subdivisions = 8, 16
    if len(matches) != 1 or not radius <= matches[0] < len(coords) - radius:
        raise ValueError("Expected one interior anchor on the original profile")
    anchor = matches[0]
    # Subdivide each original interval independently. All three grids retain
    # the original points exactly, even where the arc turns at a waypoint.
    window = coords[anchor-radius:anchor+radius+1]
    dense = profile(window, [subdivisions]*(len(window)-1))
    middle = radius*subdivisions
    extra = json.loads((FIXTURES / "refinement.sha256.json").read_text())
    if extra.keys() & locked.keys():
        raise ValueError("Refinement must not replace a baseline input")
    checksums = {**locked, **extra}

    def load(url):
        if url not in checksums:
            raise ValueError(f"Unpinned refinement input: {url}")
        return fetch(url, checksums=checksums)

    for k in sorted(set(map(cop_key, dense))):
        load(f"{COPERNICUS}/{k}/{k}.tif")
    reference = cop_heights(dense)
    report = dict(anchor=anchor, coordinate=target, copernicus=round(float(reference[middle]), 1),
                  first=anchor-radius, last=anchor+radius, km=round(SPHERE.line_length(*zip(*window))/1000, 3), levels=[])
    for zoom in range(expected["zoom"], 13):
        locations = pixels(dense, zoom)
        tiles = sorted({tile for tile, _, _ in locations})
        with ThreadPoolExecutor(4) as pool:
            paths = list(pool.map(load, [f"{TERRARIUM}/{t}.png" for t in tiles]))
        originals = {t: np.asarray(Image.open(p).convert("RGBA")) for t, p in zip(tiles, paths)}
        heights = terrain_heights(locations, originals)
        table = []
        for stride in [subdivisions, 2, 1]:
            values = heights[::stride]
            comparison = compare_sampling(dense[::stride], zoom, originals, values, reference[::stride])
            table.append(dict(**comparison, low=min(values), high=max(values), referenceGain=gain(reference[::stride])))
        report["levels"].append(dict(zoom=zoom, anchorHeight=heights[middle], tileIds=tiles,
                                     bytes=sum(p.stat().st_size for p in paths),
                                     additionalTiles=len(set(tiles)-set(expected["tiles"])), results=table))
    return report


def audit(stops, staging, *, offline=False):
    points, lengths = route_geometry(stops)
    km = sum(lengths)
    compare = staging is None

    def load(url):
        return fetch(url, offline=compare or offline)

    def prepare_reference(coords):
        keys = sorted(set(map(cop_key, coords)))
        with ThreadPoolExecutor(6) as pool:
            list(pool.map(load, [f"{COPERNICUS}/{k}/{k}.tif" for k in keys]))

    if not compare:
        dense = profile(points, [math.ceil(d / .2) for d in lengths])
        prepare_reference(dense + points)
        output = {"km": round(km, 3), "ellipsoidKm": round(Geod(ellps="WGS84").line_length(*zip(*points))/1000, 3),
                  "denseCopernicusGain": gain(cop_heights(dense)), "denseSamples": len(dense)}
    for name in ["legacy", "adaptive"]:
        if compare and name != "adaptive":
            continue
        steps = route_steps(lengths, legacy=name == "legacy")
        coords = profile(points, steps)
        for zoom in range(12, -1, -1):
            locations = pixels(coords, zoom)
            tiles = sorted({t for t, _, _ in locations})
            if len(tiles) <= 32:
                break
        with ThreadPoolExecutor(6) as pool:
            paths = list(pool.map(load, [f"{TERRARIUM}/{t}.png" for t in tiles]))
        originals = {t: np.asarray(Image.open(p).convert("RGBA")) for t, p in zip(tiles, paths)}
        heights = terrain_heights(locations, originals)
        if compare:
            prepare_reference(coords)
            return compare_sampling(coords, zoom, originals, heights, cop_heights(coords))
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


def check_fixtures(staging, results):
    if inputs != locked:
        raise ValueError("The set of terrain input hashes has changed")
    if results != json.loads((FIXTURES / "expected.json").read_text()):
        raise ValueError("Route metrics differ from expected.json")
    generated = {p.relative_to(staging) for p in staging.glob("tiles/*/*/*.png")}
    existing = {p.relative_to(FIXTURES) for p in FIXTURES.glob("tiles/*/*/*.png")}
    if generated != existing:
        raise ValueError(f"Unexpected or missing terrain tiles: {sorted(generated ^ existing)}")
    for rel in sorted(generated):
        # Pillow versions can encode identical RGBA grids differently.
        with Image.open(staging / rel) as new, Image.open(FIXTURES / rel) as old:
            if new.mode != old.mode or not np.array_equal(new, old):
                raise ValueError(f"Terrain pixels differ in {rel}")
    print(f"Verified {len(inputs)} locked inputs, {len(generated)} cropped tiles and {len(results)} routes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify hashes, route metrics and cropped pixels offline, leaving fixtures untouched")
    mode.add_argument("--compare", action="store_true", help="Compare current and bilinear sampling from locked cached inputs without writing fixtures")
    mode.add_argument("--refine", action="store_true", help="Check the Chuanzang outlier at fixed sample spacings and zooms, caching only missing locked inputs")
    args = parser.parse_args()
    routes = json.loads((FIXTURES / "routes.json").read_text())
    if args.refine:
        print(json.dumps(refine(routes["chuanzang"]), indent=2))
        raise SystemExit
    if args.compare:
        print(json.dumps({name: audit(stops, None) for name, stops in routes.items()}, indent=2))
        raise SystemExit
    with TemporaryDirectory(dir=None if args.check else FIXTURES) as tmp:
        staging = Path(tmp)
        results = {name: audit(stops, staging, offline=args.check) for name, stops in routes.items()}
        if args.check:
            check_fixtures(staging, results)
            raise SystemExit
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
