#!/usr/bin/env python3
"""Rebuild the small, equal-area GHS-POP sample used by the Hu Line experiment.

Uses the same pinned 2020 30" TIFF and Natural Earth relief download as the
main map. Published site builds only need the precomputed files. Run with
--check to independently compare the Hu split to the source-pixel result.
Requires NumPy, Rasterio, Shapely >= 2.1 and pyproj.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import warnings

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.errors import NotGeoreferencedWarning
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject
from rasterio.windows import Window
import shapely
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src/explore/population"
POP = ROOT / "data/raw/learning/GHS_POP_E2020_GLOBE_R2023A_4326_30ss_V1_0.tif"
RELIEF = ROOT / "data/raw/NE1_50M_SR.zip"
SHAPES = ROOT / "public/data/countries.geojson"
CITIES = ROOT / "public/data/auxiliary-cities.geojson"
LAND = ROOT / "public/data/land.geojson"
LEGEND = ROOT / "public/population/source.json"
INPUTS = {
    POP: "b6eec24c613d0787c14166214865a3e0578b419ceebbaff00e46904e6a61e708",
    RELIEF: "ae930744c0cf3d10e73c292726b74c81a40490a75829f8299dec9069e5d0e934",
    SHAPES: "09373a29de9cbd8fa4fabb01ac9efc73eb886bfa8abd72db5fe11b52815e9a6a",
    CITIES: "374009f0ffec6388b4cda21b677d8cd2a1a1756decaafe199b4cd8e2e9136707",
    LAND: "578d334808a642121e3bbf4f4373d00acc266a02a16dd34b2aa853e54f8dd524",
    LEGEND: "674dcbb3b372e1c0f2bde9cf64a6c0a329e5ebff794bfd0a13f34c654a8b4197",
}
CRS = "+proj=aea +lat_1=25 +lat_2=47 +lat_0=35 +lon_0=105 +datum=WGS84 +units=m +no_defs"
PROJECT = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
WEST, NORTH, CELL, WIDTH, HEIGHT = -3060000, 2376000, 12000, 476, 368
LANDMARKS = {
    "黑河": 1159147141, "腾冲": 1159130165, "乌鲁木齐": 1159151531, "喀什": 1159150885,
    "拉萨": 1159150879, "北京": 1159151595, "上海": 1159151605, "武汉": 1159151367,
    "成都": 1159151533, "广州": 1159151331, "兰州": 1159151321, "西安": 1159151363,
    "哈尔滨": 1159151397, "昆明": 1159151371, "重庆": 1159151327, "丹巴": 1159140827,
    "雅安": 1159140817, "张掖": 1159149767, "嘉峪关": 1159150817, "格尔木": 1159149779,
    "敦煌": 1159149773, "西宁": 1159150819, "苏州": 1159149145, "南京": 1159151385,
    "杭州": 1159151387, "金华": 1159147113, "丽水": 1159141003, "合肥": 1159149793,
}


def digest(path):
    with path.open("rb") as stream:
        h = sha256()
        for data in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(data)
        return h.hexdigest()


def points(longitude, latitude):
    easting, northing = PROJECT.transform(longitude, latitude)
    return (easting - WEST) / CELL, (NORTH - northing) / CELL


def geometry():
    features = json.loads(SHAPES.read_text())["features"]
    country = next(f for f in features if f["properties"]["id"] == "country-chn")
    assert set(country["properties"]["geometrySourceIds"]) == {
        "country-chn", "country-hkg", "country-mac", "country-twn"
    }
    outline = shapely.segmentize(shape(country["geometry"]), max_segment_length=.05)
    projected = shapely.transform(outline, points, interleaved=False)
    assert projected.is_valid and shapely.box(0, 0, WIDTH, HEIGHT).contains(projected)
    shapely.prepare(projected)
    cities = {f["properties"]["id"]: f for f in json.loads(CITIES.read_text())["features"]}
    labels = {}
    for name, key in LANDMARKS.items():
        feature = cities[f"city-ne-{key}"]
        assert feature["properties"]["country"] == "China"
        x, y = points(*feature["geometry"]["coordinates"])
        labels[name] = [round(x, 5), round(y, 5)]
    return projected, labels


def grid_areas(outline):
    """Areas are measured on the projected study footprint, not pixel counts."""
    y, x = np.indices((HEIGHT, WIDTH))
    squares = shapely.box(x, y, x + 1, y + 1)
    inside = shapely.contains(outline, squares)
    edge = ~inside & shapely.intersects(outline, squares)
    areas = inside.astype(float)
    areas[edge] = shapely.area(shapely.intersection(squares[edge], outline))
    assert abs(areas.sum() - outline.area) < 1e-7
    return areas * (CELL / 1000) ** 2


def aggregate(outline, labels):
    """Accumulate each source cell once, in the bin containing its centre."""
    x0, y0 = labels["腾冲"]
    x1, y1 = labels["黑河"]
    bins = np.zeros(WIDTH * HEIGHT * 16)
    reference = 0.
    total = 0.
    with rasterio.open(POP) as src:
        assert src.width == 43202 and src.height == 21384 and src.crs.to_epsg() == 4326
        # These limits extend beyond the full multi-polygon including islands.
        start, left = src.index(72, 55)
        stop, right = src.index(136, 17)
        xs = src.transform.c + src.transform.a * (np.arange(left, right) + .5)
        for row in range(start, stop, 48):
            rows = min(48, stop - row)
            ys = src.transform.f + src.transform.e * (np.arange(row, row + rows) + .5)
            raw = src.read(1, window=Window(left, row, right - left, rows))
            assert np.isfinite(raw).all() and (raw >= 0).all()
            # Valid zeroes contribute to the area via the footprint above.
            ry, rx = np.where(raw > 0)
            if not len(rx):
                continue
            x, y = points(xs[rx], ys[ry])
            keep = shapely.contains_xy(outline, x, y)
            people = raw[ry[keep], rx[keep]].astype(float)
            x, y = x[keep], y[keep]
            ids = np.floor(y * 4).astype(int) * WIDTH * 4 + np.floor(x * 4).astype(int)
            np.add.at(bins, ids, people)
            total += people.sum()
            reference += people[(x - x0) * (y0 - y1) + (y - y0) * (x1 - x0) >= 0].sum()
    assert abs(bins.sum() - total) / total < 1e-10
    return bins.reshape((HEIGHT * 4, WIDTH * 4)), reference / total


def sample(outline, labels):
    area = grid_areas(outline)
    bins, detailed = aggregate(outline, labels)
    raw = bins.reshape(HEIGHT, 4, WIDTH, 4).sum(axis=(1, 3))
    assert not np.any((area == 0) & (raw > 0))
    pop = np.rint(raw).astype(int)
    assert abs(pop.sum() - raw.sum()) / raw.sum() < 1e-5
    y, x = np.where(area > 0)
    index = y * WIDTH + x
    runs = [int(k) for k in np.flatnonzero(np.diff(index) > 1) + 1]
    # The first number in a run is its position in the flattened grid.
    cells = [[int(ids[0]), *pop.ravel()[ids].tolist()] for ids in np.split(index, runs)]
    partial = [[int(i), round(float(area.flat[i]), 6)] for i in index if area.flat[i] < (CELL / 1000) ** 2]
    assert all(a > 0 for _, a in partial)
    x0, y0 = labels["腾冲"]
    x1, y1 = labels["黑河"]
    se = (x + .5 - x0) * (y0 - y1) + (y + .5 - y0) * (x1 - x0) >= 0
    observed = pop[y[se], x[se]].sum() / pop.sum()
    share = area[y[se], x[se]].sum() / area.sum()
    assert abs(observed - detailed) < .001
    print(f"Hu Line · SE population at 30 arcseconds {detailed:.4%}, 12 km {observed:.4%}, SE area {share:.4%}")
    print(f"{len(index)} cells, {len(partial)} partial cells, footprint {area.sum():,.1f} km²")
    legend = json.loads(LEGEND.read_text())["legend"]
    grid = dict(width=WIDTH, height=HEIGHT, km=CELL // 1000, places=labels, legend=legend, partial=partial, runs=cells)
    return grid, density_tile(bins, area, outline, legend)


def density_tile(bins, area, outline, legend):
    """Render a denser 3 km map; the statistical bins group 4×4 of these."""
    y, x = np.where(bins > 0)
    edge = area[y // 4, x // 4] < (CELL / 1000) ** 2
    cells = shapely.box(x[edge]/4, y[edge]/4, (x[edge]+1)/4, (y[edge]+1)/4)
    km2 = np.full(len(y), (CELL / 4000) ** 2)
    km2[edge] = shapely.area(shapely.intersection(cells, outline)) * (CELL / 1000) ** 2
    assert (km2 > 0).all()
    classes = np.zeros(bins.shape, dtype=np.uint8)
    classes[y, x] = np.searchsorted([key["min"] for key in legend], bins[y, x] / km2, side="right")
    with rasterio.io.MemoryFile() as mem:
        with mem.open(driver="PNG", width=WIDTH * 4, height=HEIGHT * 4, count=1,
                      dtype="uint8", nbits=4, zlevel=9, transform=from_origin(WEST, NORTH, CELL / 4, CELL / 4)) as dst:
            dst.write(classes, 1)
            palette = {0:(0, 0, 0, 0)}
            for i, key in enumerate(legend, 1):
                palette[i] = (*bytes.fromhex(key["color"].lstrip("#")), 255)
            dst.write_colormap(1, palette)
        return mem.read()


def relief():
    """Reproject Natural Earth relief to the same affine grid, four pixels per bin."""
    with rasterio.open(f"zip://{RELIEF}!NE1_50M_SR/NE1_50M_SR.tif") as src:
        raster = np.zeros((3, HEIGHT * 4, WIDTH * 4), dtype=np.uint8)
        reproject(
            source=rasterio.band(src, [1, 2, 3]), destination=raster,
            src_transform=src.transform, src_crs="EPSG:4326",
            dst_transform=from_origin(WEST, NORTH, CELL / 4, CELL / 4),
            dst_crs=CRS, resampling=Resampling.bilinear,
        )
    # The background raster leaves square-edged fill pixels outside the
    # shoreline. Apply the same true coastline as the main Natural Earth map.
    clip = shapely.box(30, -5, 170, 75)
    land = [shape(f["geometry"]) for f in json.loads(LAND.read_text())["features"]]
    coast = [shapely.transform(shapely.segmentize(clip.intersection(p), .05),
                               PROJECT.transform, interleaved=False)
             for p in land if clip.intersects(p)]
    transform = from_origin(WEST, NORTH, CELL / 4, CELL / 4)
    land_mask = rasterize(coast, out_shape=raster.shape[1:], transform=transform)
    raster[:, land_mask == 0] = np.array([184, 214, 220])[:, None]
    with rasterio.io.MemoryFile() as mem:
        with mem.open(driver="WEBP", width=WIDTH * 4, height=HEIGHT * 4,
                      count=3, dtype="uint8", quality=85, transform=transform) as dst:
            dst.write(raster)
        return mem.read()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify the sample without writing files")
    check = parser.parse_args().check
    for path, expected in INPUTS.items():
        assert digest(path) == expected, f"Input changed: {path.relative_to(ROOT)}"
    outline, labels = geometry()
    grid, tile = sample(outline, labels)
    serialized = json.dumps(grid, ensure_ascii=False, separators=(",", ":")) + "\n"
    if check:
        assert (OUTPUT / "sample.json").read_text() == serialized
        # Web images carry no geotransform. Compare pixels, not PNG headers
        # or compression settings. Allow minor codec differences in the WebP.
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", NotGeoreferencedWarning)
            with rasterio.io.MemoryFile(tile) as mem, mem.open() as new, rasterio.open(OUTPUT / "density.png") as image:
                assert image.colormap(1) == new.colormap(1)
                assert np.array_equal(image.read(), new.read())
            with rasterio.io.MemoryFile(relief()) as mem, mem.open() as new, rasterio.open(OUTPUT / "relief.webp") as image:
                assert image.shape == (HEIGHT * 4, WIDTH * 4)
                assert np.abs(image.read().astype(float) - new.read()).mean() < 0.25
    else:
        OUTPUT.mkdir(parents=True, exist_ok=True)
        (OUTPUT / "sample.json").write_text(serialized)
        (OUTPUT / "density.png").write_bytes(tile)
        (OUTPUT / "relief.webp").write_bytes(relief())
    for path in [SHAPES, CITIES, LAND, LEGEND, OUTPUT / "sample.json", OUTPUT / "relief.webp", OUTPUT / "density.png"]:
        print(path.relative_to(ROOT), digest(path))


if __name__ == "__main__":
    main()
