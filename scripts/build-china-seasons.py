"""Rebuild eastern China monthly maps, city samples and the atlas outline.

Use the existing Beck V3 and Natural Earth inputs. With NumPy, Rasterio and
Shapely 2 installed, run at the repository root. --fetch obtains the NOAA
station register once. --check compares every output without changing it.
"""
import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
import re
import struct
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
import rasterio
from shapely import get_parts
from shapely.geometry import shape, box

TARGET = Path('data/reading/explore/china-seasons.json')
SITE = Path('src/explore/china-seasons')
FIELD = SITE/'eastern.bin'
BASE = SITE/'outline.json'
STATION = Path('data/raw/china-seasons/isd-history.csv')
CATALOG = 'https://www.ncei.noaa.gov/pub/data/noaa/isd-history.csv'
CLIMATE = Path('data/raw/learning/climate_data_0p5.zip')
LAND = Path('public/data/land.geojson')
CITIES = Path('public/data/auxiliary-cities.geojson')
RIVERS = Path('public/data/rivers.geojson')
LAKES = Path('public/data/lakes.geojson')
WEST, SOUTH, EAST, NORTH = 102, 16, 138, 55
W, H = (EAST-WEST)*2, (NORTH-SOUTH)*2
CODES = [
    ('mohe', '漠河', None),
    ('harbin', '哈尔滨', 1159151397),
    ('shenyang', '沈阳', 1159151377),
    ('beijing', '北京', 1159151595),
    ('zhengzhou', '郑州', 1159151375),
    ('wuhan', '武汉', 1159151367),
    ('changsha', '长沙', 1159151369),
    ('guangzhou', '广州', 1159151331),
    ('haikou', '海口', 1159146977),
    ('sanya', '三亚', 1159146975),
]


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def features(path):
    return {f['properties']['id']: f for f in read(path)['features']}


def samples(temp, rain):
    cities = features(CITIES)
    with STATION.open(encoding='utf-8-sig') as fp:
        station, = [r for r in csv.DictReader(fp) if (r['USAF'], r['WBAN']) == ('501360', '99999')]
    assert station['STATION NAME'] == 'MOHE' and station['CTRY'] == 'CH'
    places = []
    for key, name, code in CODES:
        if code is not None:
            ref = 'city-ne-' + str(code)
            f = cities[ref]
            assert f['properties']['name'] == name and f['properties']['country'] == 'China'
            x, y = f['geometry']['coordinates']
        else:
            ref = '501360-99999'
            x, y = float(station['LON']), float(station['LAT'])
        r, c = math.floor((NORTH-y)*2), math.floor((x-WEST)*2)
        assert 0 <= r < H and 0 <= c < W
        t, p = temp[:, r, c], rain[:, r, c]
        assert t.count() == p.count() == 12
        places.append(dict(id=key, name=name, point=[x, y], ref=ref, index=W*r+c,
                           temp=t.tolist(), rain=p.tolist()))
    assert all(a['point'][1] > b['point'][1] for a, b in zip(places, places[1:]))
    return places


def climate():
    with TemporaryDirectory() as tmp, ZipFile(CLIMATE) as z:
        nc = z.extract('1991_2020/ensemble_mean_0p5.nc', tmp)
        fields = []
        for var in ['air_temperature', 'precipitation']:
            with rasterio.open(f'netcdf:"{nc}":{var}') as src:
                assert src.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
                assert [int(src.tags(i)['NETCDF_DIM_time']) for i in range(1, 13)] == list(range(1, 13))
                win = rasterio.windows.Window((WEST+180)*2, (90-NORTH)*2, W, H)
                fields.append(src.read(window=win, masked=True).astype('float64'))
    temp, rain = fields
    active = ~np.ma.getmaskarray(temp)[0]
    for field in fields:
        assert np.all(~np.ma.getmaskarray(field) == active)
        assert np.all(np.isfinite(field[:, active])) and np.all((field[:, active]*16) % 1 == 0)
    # Both source fields are exact multiples of 1/16. A signed 10-bit
    # temperature (offset 512) plus 14-bit precipitation need three bytes.
    t = (temp.data[:, active].T*16).astype('int32')+512
    p = (rain.data[:, active].T*16).astype('int32')
    assert 0 <= t.min() <= t.max() < 1024 and 0 <= p.min() <= p.max() < 16384
    words = t*16384+p
    packed = np.stack([words >> 16, (words >> 8) & 255, words & 255], axis=-1).astype('uint8')
    decoded = packed.astype('int32') @ np.array([65536, 256, 1])
    assert np.all(decoded//16384 == t) and np.all(decoded % 16384 == p)
    mask = np.packbits(active, bitorder='little').tobytes()
    count = int(active.sum())
    header = struct.pack('>4sHHI', b'TAC1', W, H, count)
    return header+mask+packed.tobytes(), count, samples(temp, rain)


def path(points, closed=False):
    result = []
    for lng, lat in points:
        xy = (round((lng-WEST)*20), round((NORTH-lat)*24))
        if not result or result[-1] != xy:
            result.append(xy)
    if len(set(result)) < (3 if closed else 2):
        return ''
    return 'M'+' '.join(f'{x},{y}' for x, y in result)+('Z' if closed else '')


def outline():
    frame = box(WEST, SOUTH, EAST, NORTH)

    def shapes(items, epsilon):
        result = []
        for item in items:
            geom = shape(item['geometry'])
            if not frame.intersects(geom):
                continue
            for part in get_parts(frame.intersection(geom).simplify(epsilon)):
                if part.geom_type == 'LineString':
                    result.append(path(part.coords))
                if part.geom_type == 'Polygon':
                    for ring in [part.exterior, *part.interiors]:
                        result.append(path(list(ring.coords)[:-1], True))
        return ''.join(result)

    rivers, lakes = features(RIVERS), features(LAKES)
    courses = ['amur', 'sungari', 'dier-songhua-646', 'dier-songhua-967', 'yellow-river', 'yangtze',
               'huai', 'gan', 'xiang', 'xi', 'bei', 'dong']
    water = [1159113359, 1159113611, 1159114015, 1159115069, 1159116351]
    data = dict(land=shapes(read(LAND)['features'], .045),
                rivers=shapes([rivers['river-'+s] for s in courses], .035),
                lakes=shapes([lakes['lake-'+str(i)] for i in water], .02))
    return (json.dumps(data, indent=2)+'\n').encode()


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--fetch', action='store_true', help='Fetch the NOAA ISD station list if absent')
    cli.add_argument('--check', action='store_true', help='Verify all existing outputs')
    args = cli.parse_args()
    if args.fetch and not STATION.exists():
        STATION.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(CATALOG, timeout=90) as response:
            raw = response.read()
        assert b'"501360","99999","MOHE"' in raw
        STATION.write_bytes(raw)
    text = read(TARGET)
    inputs = {str(path): digest(path.read_bytes()) for path in (STATION, CLIMATE, LAND, CITIES, RIVERS, LAKES)}
    if 'inputs' in text and text['inputs'] != inputs:
        raise ValueError('Review changed source before updating: '+str([k for k in inputs if inputs[k] != text['inputs'].get(k)]))
    raw, count, places = climate()
    files = {FIELD: raw, BASE: outline()}
    outputs = {str(path): digest(value) for path, value in files.items()}
    record = dict(text, inputs=inputs, outputs=outputs, bounds=[WEST, SOUTH, EAST, NORTH], count=count, places=places)
    if args.check:
        if text != record or any(p.read_bytes() != value for p, value in files.items()):
            raise ValueError('China season map, outlines or temperatures do not match the inputs')
    else:
        SITE.mkdir(parents=True, exist_ok=True)
        for path, value in files.items():
            path.write_bytes(value)
        out = json.dumps(record, ensure_ascii=False, allow_nan=False, indent=2)
        out = re.sub(r'\[\s*[-\d.,\s]+\]', lambda m: re.sub(r'\s+', '', m[0]).replace(',', ', '), out)
        TARGET.write_text(out+'\n', encoding='utf-8')
    print(f'Checked {count:,} valid cells × 12 months, {len(places)} points, mask and coastline.')


if __name__ == '__main__':
    main()
