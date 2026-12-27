#!/usr/bin/env python3
"""Reproduce the data layers and samples for three geographic comparisons.

Use --check to recompute from local inputs without changing the tracked file.
Only numeric grids are encoded here. SVG text and geography are composed in
field-maps.mjs. Dependencies: NumPy, rasterio, Shapely 2.
"""
import argparse
import base64
import csv
import hashlib
import json
from pathlib import Path
import struct
import tempfile
from zipfile import ZipFile
import zlib

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.windows import from_bounds
import shapely
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'data/reading/field-studies/grids.json'
SST = 'data/raw/sea-temperature/sst.mon.ltm.1991-2020.nc'
QUAKES = 'data/raw/field-maps/tohoku-2015-2024.csv'
RELIEF = 'data/raw/etopo/ETOPO_2022_v1_60s_N90W180_surface.tif'
RAIN = 'data/raw/learning/climate_data_0p5.zip'
AUS = 'data/raw/learning/ne_10m_admin_1_states_provinces.geojson'
POP = 'public/data/learning-population.json'
LOCKS = {
    SST: '5bcb7c974b5e440466d477d209b02fa538a41f173cebe9611ab6e729c130c346',
    QUAKES: '6f24784a4041b6376ab79dd878b9c141ba0305504913b4cdd82a072b3c25e31b',
    RELIEF: '9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e',
    RAIN: '40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71',
    AUS: '22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5',
    POP: 'b186c30382efc6a62bfb370a8c0e88dafd595b2355d02509e2f0273f8251a4d0',
}


def verify():
    for path, expected in LOCKS.items():
        digest = hashlib.sha256()
        with (ROOT / path).open('rb') as f:
            for block in iter(lambda: f.read(1048576), b''):
                digest.update(block)
        if digest.hexdigest() != expected:
            raise ValueError(f'Changed input: {path}')


def indexed_png(a, palette):
    def chunk(tag, block):
        return struct.pack('>I', len(block)) + tag + block + struct.pack('>I', zlib.crc32(tag + block))
    assert a.ndim == 2 and 0 <= a.min() and a.max() < len(palette) <= 256
    h, w = a.shape
    pixels = b''.join(b'\0' + row.tobytes() for row in a.astype('uint8'))
    image = (b'\x89PNG\r\n\x1a\n'
             + chunk(b'IHDR', struct.pack('>2I5B', w, h, 8, 3, 0, 0, 0))
             + chunk(b'PLTE', bytes.fromhex(''.join(palette)))
             + chunk(b'IDAT', zlib.compress(pixels, 9)) + chunk(b'IEND', b''))
    return base64.b64encode(image).decode('ascii')


def classify(values, breaks, palette, blank, mask=None):
    assert len(breaks) + 1 == len(palette)
    idx = np.digitize(values, breaks) + 1
    idx[~np.isfinite(values)] = 0
    if mask is not None:
        idx[~mask] = 0
    return dict(png=indexed_png(idx, [blank] + palette), breaks=breaks, colors=palette,
                categories=np.bincount(idx.ravel(), minlength=len(palette) + 1).tolist())


def atlantic():
    bounds = [-80, 29, 12, 67]
    samples = [[-50.125, 47.875], [-10.125, 47.875]]
    months = []
    with rasterio.open(f'netcdf:"{ROOT / SST}":sst') as f:
        assert f.transform == from_origin(0, 90, .25, .25) and f.shape == (720, 1440)
        assert f.count == 12 and f.tags(1)['units'] == 'degC'
        for month in (1, 7):
            band = f.read(month, masked=True).filled(np.nan)
            grid = np.roll(band, 720, axis=1)[92:244, 400:768]
            assert grid.shape == (152, 368) and -2 < np.nanmin(grid) < np.nanmax(grid) < 34
            temps = []
            for x, y in samples:
                val = float(band[f.index(x % 360, y)])
                assert val == grid[int((bounds[3] - y) * 4), int((x - bounds[0]) * 4)]
                temps.append(round(val, 1))
            layer = classify(grid, [0, 4, 8, 12, 16, 20, 24, 28],
                             ['2a396d', '305d9e', '388cba', '69b9c8', 'a7d9ca',
                              'f0e5ad', 'fac780', 'ed8855', 'c64b3f'], 'e5e1d5')
            months.append(dict(month=month, temps=temps, **layer))
    assert [m['temps'] for m in months] == [[0.5, 12.1], [9.2, 16.8]]
    return dict(bounds=bounds, samples=samples, months=months, inputs=[SST])


def tohoku():
    bounds = [138, 38, 146, 40]
    with rasterio.open(ROOT / RELIEF) as f:
        grid = f.read(1, window=from_bounds(*bounds, transform=f.transform))
        assert grid.shape == (120, 480) and grid.min() > -10000
    layer = classify(grid, [-6000, -4000, -2000, -200, 0, 200, 500, 1000],
                     ['37769c', '639dbc', '89b7cf', 'a7cddd', 'd5e7ee', 'e6eac8',
                      'c9d9ae', 'a3c2a6', '789e8e'], 'ffffff')
    events = []
    with (ROOT / QUAKES).open(newline='', encoding='utf8') as file:
        catalogue = list(csv.DictReader(file))
        assert len(catalogue) == len(set(q['id'] for q in catalogue)) == 379
        for q in catalogue:
            if q['locationSource'] != 'us' or q['magSource'] != 'us':
                continue
            assert q['status'] == 'reviewed' and q['type'] == 'earthquake'
            assert 2015 <= int(q['time'][:4]) <= 2024 and float(q['mag']) >= 4.5
            assert q['magType'] in {'mb', 'mww', 'mwr'}
            lon, lat, depth = (float(q[v]) for v in ['longitude', 'latitude', 'depth'])
            assert 138 <= lon <= 146 and 38 <= lat <= 40 and 0 <= depth < 160
            events.append([lon, lat, depth])
    assert len(events) == 378
    bins = []
    for left in [141, 143]:
        values = [depth for lon, _, depth in events if left <= lon < left + 1]
        bins.append(dict(left=left, count=len(values), median=round(float(np.median(values)), 1)))
    assert [(b['count'], b['median']) for b in bins] == [(109, 57.2), (96, 21.9)]
    return dict(bounds=bounds, events=events, bins=bins, inputs=[RELIEF, QUAKES], **layer)


def australia():
    bounds = [111, -45, 155, -10]
    features = json.loads((ROOT / AUS).read_text())['features']
    land = shapely.union_all([shape(f['geometry']) for f in features if f['properties']['adm0_a3'] == 'AUS'])
    shapes = sorted(land.geoms, key=lambda p: -p.area)[:2]
    assert shapes[0].contains(shapely.Point(134, -25)) and shapes[1].contains(shapely.Point(147, -42))
    mask = rasterize(shapes, out_shape=(70, 88), transform=from_origin(111, -10, .5, .5)).astype(bool)
    with tempfile.TemporaryDirectory() as tmp, ZipFile(ROOT / RAIN) as z:
        path = z.extract('1991_2020/ensemble_mean_0p5.nc', tmp)
        with rasterio.open(f'netcdf:"{path}":precipitation') as f:
            assert f.transform == from_origin(-180, 90, .5, .5)
            assert f.count == 12 and f.tags(1)['units'] == 'mm month-1'
            rain = f.read(window=from_bounds(*bounds, transform=f.transform), masked=True).filled(np.nan)
            assert rain.shape == (12, 70, 88) and np.nanmin(rain) >= 0
    source = json.loads((ROOT / POP).read_text())
    assert [source[k] for k in ['west', 'north', 'resolutionDegrees', 'year']] == [-180, 90, .5, 2020]
    people = np.asarray(source['values'], dtype=float)[200:270, 582:670]
    assert people.shape == mask.shape and np.nanmin(people) >= 0
    # Separate missing values from zero. Share the ocean mask between both views.
    layers = []
    for data, breaks, colors in [
        (rain.sum(axis=0), [250, 500, 750, 1000, 1500],
         ['c68c56', 'ecd49a', 'e6e9be', '9bcfbb', '489eb0', '22578a']),
        (people, [1, 5, 20, 100, 500],
         ['f2ebd6', 'f5cf9c', 'ee9c65', 'd56452', '9f3c51', '582a51']),
    ]:
        valid = mask & np.isfinite(data)
        assert valid.sum() > 2500
        layer = classify(data, breaks, colors, 'e1edf0', mask)
        layers.append(dict(missing=int((mask & ~valid).sum()), **layer))
    return dict(bounds=bounds, rain=layers[0], population=layers[1], inputs=[AUS, RAIN, POP])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    verify()
    obj = dict(locks=LOCKS, atlantic=atlantic(), japan=tohoku(), australia=australia())
    out = (json.dumps(obj, separators=(',', ':'), ensure_ascii=False, allow_nan=False) + '\n').encode()
    if args.check:
        if out != OUTPUT.read_bytes():
            raise SystemExit('Stale ' + str(OUTPUT.relative_to(ROOT)))
    else:
        OUTPUT.write_bytes(out)
    print('Checked 2 ocean months, 378 Japanese earthquakes and 2 Australian grids')


if __name__ == '__main__':
    main()
