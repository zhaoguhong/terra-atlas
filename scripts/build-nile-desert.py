"""Prepare the Nile station comparison from RivDIS 1.1 and the atlas data.

Run at the repository root with NumPy, Rasterio and Shapely 2. Use --fetch
for missing PANGAEA text files and --check to verify without writing. Other
inputs come from the existing climate, ETOPO and Natural Earth data builds.
"""
import argparse
import base64
import hashlib
import json
import math
from pathlib import Path
import re
import struct
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile
import zlib

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.windows import Window
from shapely.geometry import shape
from shapely import get_parts

OUT = Path('data/reading/explore/nile-desert.json')
URL = 'https://doi.pangaea.de/10.1594/PANGAEA.{}?format=textfile'
STATIONS = [
    # id, citation number, station name, river, country, original number of rows
    ('blue', 219385, '喀土穆', '青尼罗河', '苏丹', 852),
    ('white', 218698, '杰贝勒奥利亚坝', '白尼罗河', '苏丹', 120),
    ('dongola', 218558, '栋古拉', '尼罗河', '苏丹', 876),
    ('aswan', 218345, '阿斯旺坝', '尼罗河', '埃及', 1382),
]
RAIN = Path('data/raw/learning/climate_data_0p5.zip')
ETOPO = Path('data/raw/etopo/ETOPO_2022_v1_60s_N90W180_surface.tif')
CITIES = Path('public/data/auxiliary-cities.geojson')
LAND = Path('public/data/land.geojson')
LAKES = Path('public/data/lakes.geojson')
RIVERS = Path('public/data/rivers.geojson')
# The same equirectangular frame underlies both the relief and all the lines.
WEST, SOUTH, EAST, NORTH = 23, -4, 43, 34
SCALE = 20
WIDTH, HEIGHT = (EAST-WEST)*SCALE, (NORTH-SOUTH)*SCALE


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def features(path):
    return {f['properties']['id']: f for f in read(path)['features']}


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as fp:
        for chunk in iter(lambda: fp.read(1048576), b''):
            h.update(chunk)
    return h.hexdigest()


def series(folder, fetch, inputs):
    result = {}
    for key, code, name, river, country, count in STATIONS:
        path, url = folder / f'{code}.tsv', URL.format(code)
        if fetch and not path.exists():
            folder.mkdir(parents=True, exist_ok=True)
            with urlopen(url, timeout=60) as response:
                content = response.read()
            if b'CC-BY-3.0' not in content or b'Q month mean [m**3/s]' not in content:
                raise ValueError('Unexpected data or license for ' + url)
            path.write_bytes(content)
        inputs[url] = digest(path)
        meta, body = path.read_text(encoding='utf-8').split('*/\n')
        assert 'CC-BY-3.0' in meta and 'PANGAEA.'+str(code) in meta and 'RivDIS' in meta
        lat, lon = (float(v) for v in re.search(r'LATITUDE: ([\d.]+) \* LONGITUDE: ([\d.]+)', meta).groups())
        header, *entries = body.splitlines()
        assert header == 'Date/Time\tQ month mean [m**3/s]' and len(entries) == count
        values = {}
        for line in entries:
            date, q = line.split('\t')
            assert re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])-15', date)
            month = date[:7]
            assert month not in values and 0 < float(q) < 20000
            values[month] = float(q) if not float(q).is_integer() else int(float(q))
        # Only complete, common calendar decades are compared. The two
        # tributaries are paired only in 1973–82, when both gauges exist.
        years = list(range(1973, 1983))
        if key in ('dongola', 'aswan'):
            years = list(range(1954, 1964)) + years
        records = {str(y): [values[f'{y}-{m:02d}'] for m in range(1, 13)] for y in years}
        result[key] = dict(name=name, country=country, river=river, pangaea=code,
                           point=[lon, lat], years=records)
    return result


def rainfall():
    cities = features(CITIES)
    with TemporaryDirectory() as tmp, ZipFile(RAIN) as z:
        nc = z.extract('1991_2020/ensemble_mean_0p5.nc', tmp)
        with rasterio.open(f'netcdf:"{nc}":precipitation') as src:
            assert src.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
            assert [int(src.tags(i)['NETCDF_DIM_time']) for i in range(1, 13)] == list(range(1, 13))
            rain = src.read(masked=True)
    cells = []
    for number in (1159149449, 1159150091, 1159151275, 1159147975, 1159149859):
        city = cities['city-ne-' + str(number)]['properties']
        lng, lat = city['center']
        r, c = math.floor((90-lat)*2), math.floor((lng+180)*2)
        values = rain[:, r, c].astype('float64')
        assert values.count() == 12 and np.all(np.isfinite(values)) and np.min(values) >= 0
        cells.append(dict(city=city['name'], cityId=city['id'], centre=[c/2-179.75, 89.75-r/2],
                          point=city['center'], mm=values.tolist()))
    return cells


def path(coords, closed=False):
    points = []
    for lng, lat in coords:
        x, y = round((lng-WEST)*SCALE), round((NORTH-lat)*SCALE)
        assert 0 <= x <= WIDTH and 0 <= y <= HEIGHT
        if not points or points[-1] != (x, y):
            points.append((x, y))
    if len(set(points)) < (3 if closed else 2):
        return ''
    return 'M'+' '.join(f'{x},{y}' for x, y in points)+('Z' if closed else '')


def water():
    rivers, lakes = features(RIVERS), features(LAKES)
    routes = {
        'main': ['nile', 'damietta-branch', 'rosetta-branch'],
        'white': ['white-nile-17'],
        'upper': ['white-nile-16', 'mountain-nile', 'albert-nile', 'victoria-nile'],
        'blue': ['blue-nile-73', 'blue-nile-85', 'abay'],
        'eastern': ['atbara', 'setit', 'tekeze'],
        'sobat': ['sobat', 'pibor', 'akobo', 'bahr-el-zeraf'],
    }
    result = {}
    for name, keys in routes.items():
        lines = [shape(rivers['river-'+key]['geometry']).simplify(.02) for key in keys]
        result[name] = ''.join(path(part.coords) for line in lines for part in get_parts(line))
    outlines = []
    for number in (1159113145, 1159113191, 1159113265, 1159125095):
        geom = shape(lakes['lake-'+str(number)]['geometry']).simplify(.025)
        for poly in get_parts(geom):
            for ring in [poly.exterior, *poly.interiors]:
                outlines.append(path(list(ring.coords)[:-1], True))
    return dict(**result, lakes=''.join(outlines))


def relief():
    """Index elevation and local slope in a 16-colour shaded relief PNG."""
    with rasterio.open(ETOPO) as src:
        assert (src.width, src.height) == (21600, 10800)
        assert src.transform.almost_equals(rasterio.Affine(1/60, 0, -180, 0, -1/60, 90))
        win = Window((WEST+180)*60, (90-NORTH)*60, WIDTH*3, HEIGHT*3)
        z = src.read(1, window=win, masked=True).astype('float64')
        assert z.count() == WIDTH*HEIGHT*9
        z = z.data.reshape(HEIGHT, 3, WIDTH, 3).mean(axis=(1, 3))
    # Do not turn low-lying land (e.g. the Qattara Depression) into ocean.
    land = rasterize([(f['geometry'], 1) for f in read(LAND)['features']], (HEIGHT, WIDTH),
                     transform=rasterio.Affine(1/SCALE, 0, WEST, 0, -1/SCALE, NORTH))
    dy, dx = np.gradient(z)
    shade = np.clip(np.rint((dx+dy)/70), -2, 2).astype('int16')
    heights = np.digitize(z, [60, 160, 270, 400, 550, 700, 930, 1250, 1600, 2100, 2700, 3400])
    pixels = np.where(land, np.clip(3+heights+shade, 3, 15), np.digitize(z, [-1000, -120]))
    palette = '8fc5cc a9d2d6 c2e1dc f3efda f2e6c9 eddfbe e8d7af e1cba4 d4bb92 ' \
              'c7ab83 b69572 9f8667 927861 806e61 756053 65534a'
    pairs = (pixels[:, ::2]*16+pixels[:, 1::2]).astype('uint8')
    raw = b''.join(b'\0'+line.tobytes() for line in pairs)

    def chunk(tag, payload):
        return (struct.pack('>I', len(payload))+tag+payload+struct.pack('>I', zlib.crc32(tag+payload)))

    image = (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>2I5B', WIDTH, HEIGHT, 4, 3, 0, 0, 0))
             + chunk(b'PLTE', bytes.fromhex(palette))+chunk(b'IDAT', zlib.compress(raw, 9))+chunk(b'IEND', b''))
    return base64.b64encode(image).decode('ascii')


def main():
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('--cache', type=Path, default=Path('data/raw/nile-desert'))
    cmd.add_argument('--fetch', action='store_true', help='Fetch missing RivDIS inputs')
    cmd.add_argument('--check', action='store_true', help='Check the current publication')
    args = cmd.parse_args()
    current = read(OUT)
    inputs = {str(p): digest(p) for p in (RAIN, ETOPO, CITIES, LAND, LAKES, RIVERS)}
    stations = series(args.cache, args.fetch, inputs)
    if 'inputs' in current and current['inputs'] != inputs:
        raise ValueError('Review changed sources: '+str([k for k in inputs if inputs[k] != current['inputs'].get(k)]))
    payload = dict(inputs=inputs, stations=stations, rain=rainfall(), water=water(),
                   bounds=[WEST, SOUTH, EAST, NORTH], relief=relief())
    if args.check:
        if any(current.get(key) != value for key, value in payload.items()):
            raise ValueError('Nile activity does not match the locked inputs')
    else:
        out = json.dumps(dict(current, **payload), ensure_ascii=False, indent=2, allow_nan=False)
        out = re.sub(r'\[\s*[\d.,\s]+\]', lambda m: re.sub(r'\s+', '', m[0]).replace(',', ', '), out)
        OUT.write_text(out+'\n', encoding='utf-8')
    print('Verified four gauges, 720 station months, five climate cells and Nile map.')


if __name__ == '__main__':
    main()
