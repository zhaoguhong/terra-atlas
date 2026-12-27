"""Recreate the static Hexi comparison from source rasters and OpenStreetMap.

Run from the repository root with numpy, scipy, Pillow (WebP), rasterio, osmium
and shapely. Put the dated Geofabrik PBF and the climate archive in their usual
atlas caches. The remaining public tiles are fetched only if missing. Site builds
validate the small derived files and never need the original imagery or network.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import argparse
import hashlib
import json
import math
import subprocess

import numpy as np
from PIL import Image
import rasterio
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely import line_merge
from shapely.geometry import LineString, MultiLineString, box

OUT = Path('public/explore-data/hexi')
LOCK = Path('data/reading/explore/hexi-sources.json')
GRID = Path('src/explore/hexi/grid.json')
ROUTE = Path('src/data/route-examples.json')
RAW = Path('data/raw/hexi')
OSM = Path('data/raw/transport/china-261130.osm.pbf')
BECK = Path('data/raw/learning/climate_data_0p5.zip')
WORLD = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
DEM = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'
CC = 'https://creativecommons.org/licenses/by/4.0/'
WEST, SOUTH, EAST, NORTH = (93.5, 36.5, 104.5, 41.5)
COLS, ROWS = round((EAST - WEST) * 2), round((NORTH - SOUTH) * 2)
CELLS = COLS * ROWS
INPUTS = {}
EXPECTED = json.loads(LOCK.read_text())['inputs'] if LOCK.exists() else {
    str(OSM): '7a064bd45f4ba95367243b13649817c6574a2090c48a6d1df44b3f40daee0a45',
    str(BECK): '40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71'
}


def digest(path):
    with path.open('rb') as file:
        return hashlib.file_digest(file, 'sha256').hexdigest()


def check(path, canonical=None):
    key = str(canonical or path)
    checksum = digest(path)
    if key in EXPECTED and EXPECTED[key] != checksum:
        raise ValueError(f'Unexpected input {key}')
    INPUTS[key] = checksum
    return path


def fetch(cache, directory, name, base):
    path = cache / directory / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        partial = path.with_suffix(path.suffix + '.part')
        subprocess.run(['curl', '-fLsS', '--retry', '3', base + name, '-o', str(partial)], check=True)
        partial.replace(path)
    return check(path, RAW / directory / name)


def blocks(values):
    h, w = values.shape
    return values.reshape(ROWS, h // ROWS, COLS, w // COLS)


def terrain(cache):
    # Plate carrée with the east-west scale fixed at the central parallel (39°N).
    # Keep an integer number of screen pixels per half-degree cell on both axes.
    height, width = ROWS * 129, COLS * 100
    lon = WEST + (np.arange(width) + .5) / 200
    lat = NORTH - (np.arange(height) + .5) / 258
    z = 2**9 * 256
    u = (lon + 180) * z / 360 - .5
    v = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) * z / 2 - .5
    x0, x1 = int(u.min() // 256), math.ceil(u.max()) // 256
    y0, y1 = int(v.min() // 256), math.ceil(v.max()) // 256

    def tile(key):
        with Image.open(fetch(cache, 'terrain', key, DEM)) as f:
            c = np.asarray(f, dtype=np.float32)
        assert c.shape == (256, 256, 3)
        return c[:, :, 0] * 256 + c[:, :, 1] + c[:, :, 2] / 256 - 32768

    keys = [f'9/{x}/{y}.png' for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    with ThreadPoolExecutor(4) as pool:
        tiles = list(pool.map(tile, keys))
    step = x1 - x0 + 1
    mosaic = np.vstack([np.hstack(tiles[i:i + step]) for i in range(0, len(tiles), step)])
    h = map_coordinates(mosaic, np.meshgrid(v - y0 * 256, u - x0 * 256, indexing='ij'), order=1)
    assert 0 < h.min() and 5000 < h.max() < 6500
    # Two scales of hill shade, illuminating the relief from the north-west.
    # The tint denotes elevation only, never vegetation or a permanent ice line.
    palette = [(600, 'e7d1a2'), (1200, 'efdcb8'), (1550, 'ead1ac'), (2100, 'd6b284'),
               (2750, 'bd9470'), (3500, 'ad8a78'), (4000, 'bda89d'),
               (4650, 'd2cbc6'), (5300, 'fdf8ef')]
    colors = np.array([list(bytes.fromhex(c)) for _, c in palette])
    base = np.stack([np.interp(h, [z for z, _ in palette], ch) for ch in colors.T], axis=2)
    dy, dx = np.gradient(gaussian_filter(h, .57) * .0072)
    light = (.71 + .46 * dx + .54 * dy) / np.sqrt(1 + dx * dx + dy * dy)
    shadows = np.clip((h - gaussian_filter(h, 10)) * .00041, -.24, .17)
    shade = np.clip((light - .71) * .94 + shadows, -.78, .52)[:, :, None]
    rgb = np.where(shade > 0, base + (255 - base) * shade, base + (base - [6, 30, 44]) * shade)
    image = Image.fromarray(np.uint8(np.clip(rgb, 0, 255)))
    image.save(OUT / 'relief.webp', quality=80, method=6)
    return np.rint(np.median(blocks(h), axis=(1, 3))).astype(int)


def rain():
    with TemporaryDirectory() as work, ZipFile(check(BECK)) as archive:
        member = archive.extract('1991_2020/ensemble_mean_0p5.nc', work)
        with rasterio.open(f'netcdf:"{member}":precipitation') as f:
            assert f.count == 12 and f.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
            assert f.tags()['NETCDF_DIM_time_VALUES'] == '{1,2,3,4,5,6,7,8,9,10,11,12}'
            bounds = rasterio.windows.from_bounds(WEST, SOUTH, EAST, NORTH, f.transform)
            values = f.read(window=bounds)
    assert values.shape == (12, ROWS, COLS) and 0 <= values.min() and values.max() < 1000
    return np.rint(values.astype(float).sum(axis=0)).astype(int)


# Each group is a set of selected reaches, not a catchment outline. Keep the
# tributaries singled out in the text distinct from the two larger systems.
RIVERS = {
    'shiyang': ['石羊河', '黄羊河', '杂木河', '金塔河', '西营河', '古浪河', '东大河', '西大河'],
    'heihe': ['黑河', '梨园河', '山丹河'],
    'taolai': ['讨赖河', '北大河'],
    'shule': ['疏勒河'],
    'dang': ['党河']
}
TOWNS = {244082766: '玉门市', 779207268: '瓜州县', 1601621650: '酒泉市'}


def rivers():
    import osmium

    # Keep the exact audited OSM IDs, including named intermittent reaches.
    filters = osmium.filter.TagFilter(('waterway', 'river'), ('waterway', 'stream'))
    names = {n: key for key, subset in RIVERS.items() for n in subset}
    waterways = osmium.FileProcessor(str(check(OSM)), osmium.osm.WAY).with_filter(filters)
    ways = {w.id: (names[w.tags['name']], [n.ref for n in w.nodes])
            for w in waterways if w.tags.get('name') in names}
    ids = {n for _, nodes in ways.values() for n in nodes} | set(TOWNS)
    nodes = osmium.FileProcessor(str(OSM), osmium.osm.NODE).with_filter(osmium.filter.IdFilter(ids))
    coords = {}
    for node in nodes:
        if node.id in TOWNS:
            assert node.tags.get('name') == TOWNS[node.id]
        coords[node.id] = (node.location.lon, node.location.lat)
    extent = box(WEST, SOUTH, EAST, NORTH)
    features = []
    included = {}
    for key in RIVERS:
        lines = {}
        for osm_id, (river, members) in ways.items():
            if river != key or not all(n in coords for n in members):
                continue
            line = LineString([coords[n] for n in members])
            if extent.intersects(line):
                lines[osm_id] = line
        included[key] = sorted(lines)
        group = line_merge(MultiLineString(list(lines.values()))).intersection(extent)
        segments = [group] if group.geom_type == 'LineString' else group.geoms
        # Consolidate exact node joins only. No missing links across gaps.
        display = [[[round(x, 4), round(y, 4)] for x, y in line.simplify(.0016).coords]
                   for line in segments if line.geom_type == 'LineString' and line.length > .002]
        features.append({'type': 'Feature', 'properties': {'id': key},
                         'geometry': {'type': 'MultiLineString', 'coordinates': display}})
    for node, name in TOWNS.items():
        features.append({'type': 'Feature', 'properties': {'id': str(node), 'name': name},
                         'geometry': {'type': 'Point', 'coordinates': [round(c, 5) for c in coords[node]]}})
    path = OUT / 'rivers.geojson'
    path.write_text(json.dumps({'type': 'FeatureCollection', 'features': features},
                               ensure_ascii=False, separators=(',', ':')) + '\n')
    return included


def aggregate(cache):
    # Read the native categorical samples, not the resampled COG overviews.
    # One climate cell contains exactly 6000 x 6000 WorldCover pixels.
    crop, grass = [np.zeros((ROWS * 200, COLS * 200), dtype=np.uint16) for _ in range(2)]
    done = np.zeros((ROWS, COLS), bool)
    for northing in (39, 36):
        for easting in (93, 96, 99, 102):
            name = f'ESA_WorldCover_10m_2021_v200_N{northing}E{easting:03d}_Map.tif'
            with rasterio.open(fetch(cache, 'worldcover', name, WORLD)) as ds:
                assert ds.shape == (36000, 36000) and ds.crs.to_epsg() == 4326
                assert ds.bounds == (easting, northing, easting + 3, northing + 3)
                for y in range(6):
                    row = int((NORTH - northing - 3) * 2) + y
                    for x in range(6):
                        col = int((easting - WEST) * 2) + x
                        if not (0 <= row < ROWS and 0 <= col < COLS):
                            continue
                        assert not done[row, col]
                        done[row, col] = True
                        window = rasterio.windows.Window(x * 6000, y * 6000, 6000, 6000)
                        pixels = ds.read(1, window=window)
                        assert pixels.min() > 0
                        for code, result in [(40, crop), (30, grass)]:
                            counts = (pixels == code).reshape(200, 30, 200, 30).sum(axis=(1, 3), dtype=np.uint16)
                            result[row*200:row*200+200, col*200:col*200+200] = counts
            print('Aggregated', name, flush=True)
    assert done.all()
    return crop, grass


def layer(name, counts, color, factor):
    # Density shading is for reading the map. All numeric values are calculated
    # separately from the complete source counts, before palette quantization.
    height, width = counts.shape
    density = counts.reshape(height // factor, factor, width // factor, factor).mean(axis=(1, 3)) / 900
    pixels = np.rint(15 * density ** .55).astype('uint8')
    image = Image.fromarray(pixels)
    image.putpalette(list(bytes.fromhex(color)) * 16)
    image.info['transparency'] = bytes(np.rint(np.arange(16) * 17).astype('uint8'))
    image.save(OUT / f'{name}.png', optimize=True, bits=4)


def vegetation(crop, grass):
    layer('crops', crop, '00613e', 1)
    layer('grass', grass, '6b742b', 4)
    return [blocks(grid).sum(axis=(1, 3)).astype(int) for grid in (crop, grass)]


def build(cache):
    OUT.mkdir(parents=True, exist_ok=True)
    GRID.parent.mkdir(parents=True, exist_ok=True)
    check(ROUTE)
    included = rivers()
    terrain_height, rainfall = terrain(cache), rain()
    crops, grass = vegetation(*aggregate(cache))
    cells = [{'crop': int(c), 'grass': int(g), 'rain': int(r), 'altitude': int(h)}
             for c, g, r, h in zip(crops.flat, grass.flat, rainfall.flat, terrain_height.flat)]
    assert len(cells) == CELLS and all(q['crop'] + q['grass'] <= 36_000_000 for q in cells)
    data = {'bounds': [WEST, SOUTH, EAST, NORTH], 'columns': COLS, 'rows': ROWS,
            'pixelCount': 36_000_000, 'cells': cells}
    GRID.write_text(json.dumps(data, separators=(',', ':')) + '\n')
    sources = [
        {
            'title': 'Zanaga 等 · ESA WorldCover 2021 v200',
            'url': 'https://doi.org/10.5281/zenodo.7254221',
            'license': 'CC BY 4.0', 'licenseUrl': CC,
            'attribution': '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
            'processing': '采用 2021 年约 10 米分辨率的分类图。按原始像元分别统计 40（耕地）、30（草地）两类，每个 0.5° 格含 6000 × 6000 个像元。制图时耕地每 30 × 30 个像元合成一点，草地每 120 × 120 个像元合成一点，透明度按占比的 0.55 次幂分 16 级。'
        },
        {
            'title': 'Mapzen / Tilezen Terrain Tiles · Terrarium',
            'url': 'https://registry.opendata.aws/terrain-tiles/',
            'license': '各原始高程源分别署名，详见 Tilezen 说明',
            'licenseUrl': 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
            'processing': '取第 9 级 Terrarium 高程，双线性重采样为 2200 × 1290，以北纬 39° 附近为标准纬线作等距圆柱投影，按海拔设色并模拟西北来光。每格统计重采样后 100 × 129 个点的海拔中位数。'
        },
        {
            'title': 'Beck 等（2023）· 1991–2020 年月降水量',
            'url': 'https://doi.org/10.1038/s41597-023-02549-6',
            'license': 'CC BY 4.0', 'licenseUrl': CC,
            'processing': 'V3，2026 年 1 月修正版，0.5° 格网，1991–2020 年各月平均降水量相加，作为多年平均年降水量，四舍五入至整毫米。'
        },
        {
            'title': '© OpenStreetMap 贡献者 · 河西走廊部分河道与三处城镇位置',
            'url': 'https://www.openstreetmap.org/copyright',
            'license': 'ODbL 1.0', 'licenseUrl': 'https://opendatacommons.org/licenses/odbl/1-0/',
            'processing': 'Geofabrik 中国 2026-11-30 快照。选取标注为 river 或 stream 的有名河段，按五组归并相接节点，在地图边缘裁切，剔除长度不超过 0.002° 的短段，以 0.0016° 容差简化并保留四位小数。城镇点保留五位小数。单独提供的 rivers.geojson 按 ODbL 1.0 发布，未填补河道缺口。'
        }
    ]
    outputs = [GRID, *(OUT / name for name in ('relief.webp', 'crops.png', 'grass.png', 'rivers.geojson'))]
    manifest = {
        'sources': sources,
        'archives': {'terrain': DEM, 'worldcover': WORLD,
                     'climate': '1991_2020/ensemble_mean_0p5.nc',
                     'osm': 'https://download.geofabrik.de/asia/china/china-261130.osm.pbf'},
        'waterways': included, 'towns': TOWNS,
        'inputs': dict(sorted(INPUTS.items())), 'outputs': {str(path): digest(path) for path in outputs}
    }
    LOCK.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    for path in outputs:
        print(path, path.stat().st_size, digest(path))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cache', type=Path, default=RAW, help='Directory for DEM and ESA tile caches')
    build(cli.parse_args().cache)
