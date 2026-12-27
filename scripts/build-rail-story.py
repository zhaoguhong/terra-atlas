#!/usr/bin/env python3
"""Prepare an ODbL-only layer for the high-speed rail comparison.

Requires the site's pinned rail geometry from scripts/transport/build-rail.py,
numpy, Pillow with WebP, shapely >= 2.1 and pyproj. Run with --check to reproduce the output,
compare distances to unrounded linework and verify the editorial examples.
The terrain subtask reuses cached Terrarium tiles. Missing tiles are downloaded
when regenerating without --check. Static site builds only use the generated layers.
"""
import argparse
import gzip
from hashlib import sha256
import json
from io import BytesIO
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
import shapely


ROOT = Path(__file__).resolve().parents[1]
RAW = 'data/raw/transport/rail.json.gz'
INDEX = 'public/data/transport/sources.json'
RAIL = 'public/data/transport/rail-sources.json'
CITIES = 'public/data/auxiliary-cities.geojson'
POP = 'src/explore/population/'
LOCK = 'data/reading/explore/rail-sources.json'
OUTPUT = 'public/explore-data/rail/tracks.json.gz'
LABELS = 'src/explore/rail/cities.json'
PROJ = '+proj=aea +lat_1=25 +lat_2=47 +lat_0=35 +lon_0=105 +datum=WGS84 +units=m +no_defs'
TRANSFORM = Transformer.from_crs('EPSG:4326', PROJ, always_xy=True)
W, H, STEP, LEFT, TOP = 476, 368, 12000, -3060000, 2376000


def read(file):
    return json.loads((ROOT / file).read_bytes())


def digest(file):
    return sha256((ROOT / file).read_bytes()).hexdigest()


def pack(file, data, check, pretty=False):
    content = json.dumps(data, ensure_ascii=False, indent=2 if pretty else None,
                         separators=None if pretty else (',', ':')) + '\n'
    raw = content.encode('utf-8')
    if file.endswith('.gz'):
        stream = BytesIO()
        with gzip.GzipFile(filename='', mode='wb', fileobj=stream, mtime=0, compresslevel=9) as packed:
            packed.write(raw)
        raw = stream.getvalue()
    if check:
        assert (ROOT / file).read_bytes() == raw, file
    else:
        (ROOT / file).parent.mkdir(exist_ok=True, parents=True)
        (ROOT / file).write_bytes(raw)


def xy(coords):
    x, y = TRANSFORM.transform(*np.array(coords).T)
    return np.column_stack((x - LEFT, TOP - y))


def rail_layer(manifest, check):
    with gzip.open(ROOT / RAW, 'rt', encoding='utf-8') as archive:
        features = [f for f in json.load(archive)['features'] if f['properties']['kind'] == 'highspeed']
    assert len(features) == 557 and len(set(f['properties']['id'] for f in features)) == 557
    row, column = np.indices((H, W))
    centers = shapely.points((column.ravel() + .5) * STEP, (row.ravel() + .5) * STEP)
    tree = shapely.STRtree(centers)
    records, originals = [], []
    vertex_count = part_count = 0
    for feature in features:
        props = feature['properties']
        assert feature['geometry']['type'] == 'MultiLineString'
        paths, cells = [], {}
        for line in feature['geometry']['coordinates']:
            coordinates = xy(line)
            if check:
                originals.append(shapely.LineString(coordinates))
            vertices = np.rint(coordinates).astype(np.int64)
            assert len(vertices) >= 2 and np.any(np.diff(vertices, axis=0), axis=1).all()
            vertex_count += len(vertices)
            part_count += 1
            paths.append(np.diff(vertices, prepend=[[0, 0]], axis=0).ravel().tolist())
            geometry = shapely.LineString(vertices)
            candidates = tree.query(geometry, predicate='dwithin', distance=3 * STEP)
            distances = shapely.distance(centers[candidates], geometry)
            for index, tier in zip(candidates, np.ceil(distances / STEP).astype(int)):
                # All pieces and parallel tracks of one feature vote only once.
                cells[index] = min(max(1, int(tier)), cells.get(index, 4))
        bands = []
        for tier in (1, 2, 3):
            cells_here = sorted(k for k, value in cells.items() if value == tier)
            bands.append(np.diff([0] + cells_here).tolist())
        records.append([props['id'].removeprefix('transport-rail-'), props['name'], paths, bands])
    assert (part_count, vertex_count) == (956, 68989)
    result = {
        'title': '山河图 · 高铁图线及各线附近的方格',
        'attribution': manifest['attribution'], 'copyright': manifest['copyrightUrl'],
        'license': manifest['license'], 'licenseUrl': manifest['licenseUrl'],
        'snapshot': manifest['snapshot'], 'projection': PROJ,
        'grid': {'width': W, 'height': H, 'west': LEFT, 'north': TOP, 'cellMeters': STEP},
        'format': [
            '每项依次为本站 transport-rail- 之后的标识、名称、各段折线、三组格号。简化图线不表示列车运营状态。',
            '各段单独解码。首对数字为相对左上角向东、向南的米数，此后每对为相对前一点的米数增量。',
            '格心与该要素各段的最小平面距离分别在 [0,12]、(12,24]、(24,36] 千米。每组从零累加差分格号，左上角为 0，自西向东逐行编号。'
        ],
        'tracks': records,
    }
    return result, originals, centers


def labels():
    items = []
    for f in read(CITIES)['features']:
        p = f['properties']
        if p['country'] != 'China':
            continue
        x, y = np.rint(xy(f['geometry']['coordinates'])[0]).astype(int)
        items.append([p['name'], int(x), int(y), p['rank']])
    assert len(set(row[0] for row in items)) == len(items) == 400
    return sorted(items, key=lambda r: (r[3], r[0]))


def audit(layer, originals, points, cities):
    # Independent nearest-line check on projected input, before metre rounding.
    indexes, distance = shapely.STRtree(originals).query_nearest(
        points, all_matches=False, return_distance=True)
    raw = np.empty(len(points))
    raw[indexes[0]] = distance
    counts = np.zeros((3, W * H), dtype=int)
    for _, name, paths, bands in layer['tracks']:
        assert paths and name
        ids = np.array([], dtype=np.int64)
        for tier, differences in enumerate(bands):
            ids = np.concatenate((ids, np.cumsum(differences, dtype=np.int64)))
            assert len(set(ids)) == len(ids)
            counts[tier, ids] += 1
    for k, values in enumerate(counts):
        threshold = (k + 1) * STEP
        changed = (raw <= threshold) != (values > 0)
        assert np.all(np.abs(raw[changed] - threshold) <= .708)
        print(f'{threshold // 1000} km: {np.count_nonzero(values)} grid centres, {changed.sum()} rounding changes')

    sample = read(POP + 'sample.json')
    assert (sample['width'], sample['height'], sample['km']) == (W, H, STEP / 1000)
    people = np.full(W * H, -1, dtype=np.int64)
    for start, *numbers in sample['runs']:
        people[start:start+len(numbers)] = numbers
    for index, _area in sample['partial']:
        people[index] = -1
    positions = []
    for name, x, y, _rank in cities:
        i, j = x // STEP, y // STEP
        if not (7 <= i < W - 7 and 7 <= j < H - 7):
            continue
        ids = np.arange(W * H).reshape(H, W)[j-7:j+8, i-7:i+8].ravel()
        if np.min(people[ids]) < 0:
            continue
        positions.append(j * W + i)
        if name in ['郑州', '张掖', '贵阳', '兴义', '成都', '乌鲁木齐', '喀什']:
            selected = counts[1, ids] > 0
            shares = people[ids[selected]].sum() / people[ids].sum()
            print(f'{name} {j * W + i} {selected.sum()} of 225 cells, {shares:.2%} of population')
            if name in ('郑州', '张掖'):
                assert (selected.sum(), round(shares * 100)) == ((172, 83) if name == '郑州' else (76, 84))
    print(len(positions), 'city presets,', len(set(positions)), 'distinct valid windows')


TILE_SOURCES = ('data/reading/province-relief-tiles.json', 'data/reading/explore/terrain-tiles.json')
TILE_BASE = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'
RANGE = 'public/explore-data/rail/relief.bin'
RELIEF = 'public/explore-data/rail/detail.webp'
CENTERS = [94091, 76382, 113535, 131645, 138294]
ZOOM, PIXELS = 7, 240
M = 6378137 * np.pi
SCALE = (2 ** ZOOM * 256) / (2 * M)
MERCATOR = Transformer.from_crs(PROJ, 'EPSG:3857', always_xy=True)


def pixel(x, y):
    easting, northing = MERCATOR.transform(x, y)
    return (easting + M) * SCALE - .5, (M - northing) * SCALE - .5


def terrain(ids, cache, check):
    # Keep a 2 km collar for bilinear interpolation at edge pixels.
    x, y = LEFT + STEP * (ids % W + .5), TOP - STEP * (ids // W + .5)
    keys = set()
    for dx, dy in [(-8000, 8000), (-8000, -8000), (8000, 8000), (8000, -8000)]:
        u, v = pixel(x + dx, y + dy)
        keys.update(zip(((u + .5) // 256).astype(int), ((v + .5) // 256).astype(int)))
    i0, j0 = np.min(list(keys), axis=0)
    i1, j1 = np.max(list(keys), axis=0)
    grid = np.full(((j1 - j0 + 1) * 256, (i1 - i0 + 1) * 256), np.nan, dtype=np.float32)
    locks = read(TILE_SOURCES[0]) | read(TILE_SOURCES[1])
    if (ROOT / LOCK).exists():
        locks.update(read(LOCK).get('terrainTiles', {}))
    tiles = {}
    for i, j in sorted(keys):
        key = f'{ZOOM}/{i}/{j}.png'
        tile = ROOT / 'data/raw/province-relief' / key
        if not tile.exists():
            tile = ROOT / 'data/raw/exploration-dem' / key
        if not tile.exists():
            tile = cache / key
        if not tile.exists() and not check:
            tile.parent.mkdir(exist_ok=True, parents=True)
            subprocess.run(['curl', '-fsSL', '--retry', '3', TILE_BASE + key, '-o', str(tile)], check=True)
        tiles[key] = sha256(tile.read_bytes()).hexdigest()
        if key in locks:
            assert locks[key] == tiles[key], key
        with Image.open(tile) as source:
            rgb = np.asarray(source.convert('RGB'), dtype=np.float32)
        a, b = (i - i0) * 256, (j - j0) * 256
        grid[b:b+256, a:a+256] = rgb[:, :, 0]*256 + rgb[:, :, 1] + rgb[:, :, 2]/256 - 32768

    def elevation(x, y):
        col, row = pixel(x, y)
        u, v = col - 256*i0, row - 256*j0
        i, j = u.astype(int), v.astype(int)
        fx, fy = u - i, v - j
        a = (1 - fx) * grid[j, i] + fx * grid[j, i+1]
        b = (1 - fx) * grid[j+1, i] + fx * grid[j+1, i+1]
        result = a * (1 - fy) + b * fy
        assert np.isfinite(result).all()
        return result

    return tiles, elevation


def build_terrain(cities, cache, check):
    sample = read(POP + 'sample.json')
    partial = {i for i, _ in sample['partial']}
    ids = np.asarray([i for start, *numbers in sample['runs'] for i in range(start, start+len(numbers))
                      if i not in partial])
    assert len(ids) == len(set(ids)) == 63982 and np.all(np.diff(ids) > 0)
    tiles, elevation = terrain(ids, cache, check)
    # Same 144 samples at 1 km spacing in every complete cell, independent of rail and population.
    d = (np.arange(12) + .5) * 1000
    dx, dy = np.meshgrid(d, d)
    ranges = []
    for batch in np.array_split(ids, 48):
        x = LEFT + STEP * (batch[:, None] % W) + dx.ravel()
        y = TOP - STEP * (batch[:, None] // W) - dy.ravel()
        ranges.extend(np.ptp(elevation(x, y), axis=1))
    delta = np.array(ranges)
    assert (0 <= delta).all() and delta.max() < 7000
    print(f'{len(tiles)} terrain tiles, largest sampled height difference {delta.max():.0f} m')
    readings = np.rint(delta).astype('<u2')
    values = np.full(W * H, -1, dtype=int)
    values[ids] = readings

    # Shade the five fixed 180 x 180 km squares. Both views are aligned with
    # the 15 x 15 statistical grid, regardless of the source tile projection.
    frames = []
    levels = [0, 200, 500, 1000, 1500, 2500, 4000, 6000]
    colors = np.array([[129, 179, 134], [175, 202, 145], [211, 222, 161], [235, 219, 165],
                       [225, 199, 151], [199, 164, 123], [171, 144, 127], [244, 239, 224]])
    d = (np.arange(PIXELS) + .5 - PIXELS/2) * 180000 / PIXELS
    sx, sy = np.meshgrid(d, d)
    for index in CENTERS:
        name = next(row[0] for row in cities if row[2] // STEP * W + row[1] // STEP == index)
        frame = index + np.arange(-7, 8)[:, None]*W + np.arange(-7, 8)
        assert np.all(values[frame] >= 0)
        print(f'{name} mean within-cell height difference {values[frame].mean():.1f} m')
        x = LEFT + (index % W + .5) * STEP + sx
        y = TOP - (index // W + .5) * STEP - sy
        z = elevation(x, y)
        gy, gx = np.gradient(z, 180000/PIXELS)
        shade = 1 + .46 * np.tanh((gx - gy) * 5)
        rgb = np.stack([np.interp(z, levels, channel) for channel in colors.T], axis=-1)
        frames.append(np.clip(rgb * shade[:, :, None], 0, 255).astype(np.uint8))
    image = Image.fromarray(np.concatenate(frames, axis=1))
    stream = BytesIO()
    image.save(stream, format='WEBP', quality=72, method=6)
    for name, data in [(RANGE, readings.tobytes()), (RELIEF, stream.getvalue())]:
        if check:
            assert (ROOT / name).read_bytes() == data, name
        else:
            (ROOT / name).write_bytes(data)
    return tiles


def build(check, cache):
    inputs = {file: digest(file) for file in [
        INDEX, RAIL, CITIES, *TILE_SOURCES, POP + 'sample.json', POP + 'density.png', POP + 'relief.webp'
    ]}
    source = read(INDEX)['inputs']['rail']
    assert inputs[RAIL] == source['manifestSha256'] and digest(RAW) == source['geometrySha256']
    assert source['snapshot'] == '2026-11-30'
    manifest = read(RAIL)
    layer, originals, points = rail_layer(manifest, check)
    cities = labels()
    if check:
        audit(layer, originals, points, cities)
    pack(OUTPUT, layer, check)
    pack(LABELS, cities, check)
    tiles = build_terrain(cities, cache, check)
    sources = [
        dict(title='Mapzen / Tilezen · 地形高程（USGS 等）', url='https://registry.opendata.aws/terrain-tiles/',
             license='各高程源的署名与许可见 Tilezen 说明', licenseUrl='https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
             processing='用第 7 级 Terrarium 在等积格网内按 1 千米间距双线性采样，计算 144 个样点中的最大高差。五个案例框按海拔设色、模拟西北来光。'),
        dict(title='© OpenStreetMap contributors · 本站高铁图层', url=manifest['copyrightUrl'],
             license=manifest['license'], licenseUrl=manifest['licenseUrl'],
             processing='沿用本站 2026 年 11 月 30 日 Geofabrik 快照的高铁分类与简化几何。557 个制图要素逐段重投影，平面坐标取整到米。保留复线、不同标识和间断，记录每个要素附近 12、24、36 千米内的格心。'),
        dict(title='European Commission, Joint Research Centre (JRC) · Schiavina, Freire & MacManus, GHS-POP R2023A · 2020',
             url='https://human-settlement.emergency.copernicus.eu/ghs_pop2023.php',
             license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
             processing='复用胡焕庸线作品的 3 千米人口密度图与 12 千米等积统计格网，仅选用完整方格。'),
        dict(title='Natural Earth · 城市定位点、地形晕渲与参考轮廓', url='https://www.naturalearthdata.com/downloads/',
             license='Public domain', processing='采用本站城市辅助图层的 400 个定位点，投影至同一格网。地形、人口图沿用胡焕庸线作品的参考范围。')
    ]
    pack(LOCK, dict(sources=sources, inputs=inputs,
                    outputs={file: digest(file) for file in (OUTPUT, LABELS, RANGE, RELIEF)},
                    terrainTiles=tiles, tileBase=TILE_BASE, detailCenters=CENTERS,
                    reliefFormat='按人口样本 runs 排序，跳过 partial。每格一个小端序无符号 16 位整数，单位米。',
                    snapshot=source['snapshot'], geometrySha256=source['geometrySha256']), check, True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--cache', type=Path, default=ROOT / 'data/raw/exploration-dem')
    args = parser.parse_args()
    build(args.check, args.cache)
