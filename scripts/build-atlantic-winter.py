"""Rebuild the North Atlantic wind and climate comparison.

Run at the repo root, with the existing learning-climate cache and published
Natural Earth extracts. Requires Rasterio, NumPy and Shapely 2. Wind responses
can be cached with --fetch. All other runs are offline.
"""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
import time
from urllib.request import urlopen
from zipfile import ZipFile

import numpy as np
import rasterio
from shapely.geometry import box, shape
from shapely import get_parts

TARGET = Path('data/reading/explore/atlantic-winter.json')
ARCHIVE = Path('data/raw/learning/climate_data_0p5.zip')
CITIES = Path('public/data/auxiliary-cities.geojson')
CLIMATE = Path('public/data/climate-grid.json')
LAND = Path('public/data/land.geojson')
WIND = ('https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=WS10M,WD10M,U10M,V10M'
        '&community=ag&longitude={}&latitude=50&format=JSON&start=1991&end=2020')
MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split()
# First point is the western European coast. Each comparison uses the same grid row.
ROWS = {
    47.75: [(1159141935, '法国'), (1159143969, '加拿大'), (1159142017, '法国'),
            (1159142057, '法国'), (1159151257, '匈牙利')],
    53.25: [(1159139399, '爱尔兰'), (1159131613, '加拿大'), (1159151309, '爱尔兰'),
            (1159146951, '德国'), (1159139073, '波兰')],
}


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def sampling():
    cities = {f['properties']['id']: f for f in read(CITIES)['features']}
    grid = read(CLIMATE)
    assert (grid['period'], grid['version'], grid['width'], grid['height']) == ('1991–2020', 'V3', 720, 360)
    with TemporaryDirectory() as tmp, ZipFile(ARCHIVE) as z:
        nc = z.extract('1991_2020/ensemble_mean_0p5.nc', tmp)
        data = []
        for var in ['air_temperature', 'precipitation']:
            with rasterio.open(f'netcdf:"{nc}":{var}') as src:
                assert src.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
                assert src.count == 12 and src.width == 720 and src.height == 360
                assert [int(src.tags(i)['NETCDF_DIM_time']) for i in range(1, 13)] == list(range(1, 13))
                data.append(src.read(masked=True))
    sites = []
    for latitude, row in ROWS.items():
        for number, country in row:
            key = 'city-ne-' + str(number)
            f = cities[key]
            lon, lat = f['geometry']['coordinates']
            assert f['properties']['center'] == [lon, lat]
            col, r = math.floor((lon + 180) * 2), math.floor((90 - lat) * 2)
            assert latitude == 89.75 - r / 2 and grid['data'][720 * r + col] != grid['nodata']
            t, p = (a[:, r, col] for a in data)
            for column in (t, p):
                assert not np.any(column.mask) and np.all(np.isfinite(column))
            assert np.min(p) >= 0
            sites.append({'cityId': key, 'country': country, 'name': f['properties']['name'],
                          'coordinates': [lon, lat], 'lat': latitude, 'lon': col / 2 - 179.75,
                          'temp': t.tolist(), 'rain': p.tolist()})
    return sites


def wind(folder, fetch, inputs):
    samples = []
    for longitude in range(-60, 21, 10):
        path = folder / f'wind-{longitude}.json'
        url = WIND.format(longitude)
        if not path.exists() and fetch:
            path.parent.mkdir(parents=True, exist_ok=True)
            with urlopen(url, timeout=45) as response:
                body = response.read()
            json.loads(body)
            path.write_bytes(body)
            time.sleep(1)
        raw = read(path)
        raw.pop('times', None)  # Request duration varies between identical queries.
        normalized = json.dumps(raw, sort_keys=True, ensure_ascii=False, separators=(',', ':'))
        inputs[url] = sha256(normalized.encode()).hexdigest()
        h = raw['header']
        assert h['api']['version'] == 'v2.10.2' and 'MERRA2' in h['sources']
        assert h['range'].endswith('(January 1991 - December 2020)')
        assert raw['geometry']['coordinates'][:2] == [longitude, 50]
        columns = raw['properties']['parameter']
        u, v = [], []
        for month in MONTHS:
            x, y = columns['U10M'][month], columns['V10M'][month]
            # Meteorological direction is the direction FROM which the wind
            # blows. Circular distance avoids a false mismatch near 360°.
            delta = (math.degrees(math.atan2(x, y)) - columns['WD10M'][month]) % 360
            speed = math.hypot(x, y)
            assert 0 < speed <= columns['WS10M'][month] + .02 < 50
            # Each component and WD10M are rounded to 0.01. A near-zero
            # resultant in May is especially sensitive to this rounding.
            uncertainty = math.degrees(math.asin(math.sqrt(2) * .005 / speed)) + .005
            assert abs(delta - 180) <= uncertainty
            u.append(x)
            v.append(y)
        samples.append({'longitude': longitude, 'u': u, 'v': v})
    return samples


def coastline():
    # Spherical Mercator, 8 viewBox units per longitude degree. This keeps
    # the local directions of the wind arrows correct across the whole map.
    def mercator(lat):
        return math.degrees(math.asinh(math.tan(math.radians(lat))))

    def xy(x, y):
        return round(8 * (x + 77)), round(150 - 8 * (mercator(y) - mercator(50)))

    window = box(-78, 34, 29, 62)
    paths = []
    for f in read(LAND)['features']:
        geom = shape(f['geometry'])
        if not geom.intersects(window):
            continue
        for poly in get_parts(geom.intersection(window).simplify(.075)):
            if poly.geom_type != 'Polygon':
                continue
            for ring in [poly.exterior, *poly.interiors]:
                points = []
                for lng, lat in list(ring.coords)[:-1]:
                    p = xy(lng, lat)
                    if not points or points[-1] != p:
                        points.append(p)
                if len(set(points)) >= 3:
                    paths.append('M' + ' '.join(f'{a},{b}' for a, b in points) + 'Z')
    return ''.join(paths)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wind-dir', type=Path, default=Path('data/raw/atlantic-winter'))
    parser.add_argument('--fetch', action='store_true', help='Download missing POWER queries')
    parser.add_argument('--check', action='store_true', help='Verify without changing the atlas')
    args = parser.parse_args()
    current = read(TARGET)
    inputs = {str(path): sha256(path.read_bytes()).hexdigest() for path in (ARCHIVE, CLIMATE, CITIES, LAND)}
    vectors = wind(args.wind_dir, args.fetch, inputs)
    if 'inputs' in current and inputs != current['inputs']:
        mismatch = [key for key in inputs if current['inputs'].get(key) != inputs[key]]
        raise ValueError('Review updated source before replacing its checksum: ' + str(mismatch))
    result = dict(current, inputs=inputs, sites=sampling(), wind=vectors, coast=coastline())
    if args.check:
        if current != result:
            raise ValueError('Atlantic winter data do not match the locked inputs')
    else:
        TARGET.write_text(json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    print('Checked 10 climate cells, 108 wind vectors and the Atlantic coastline.')


if __name__ == '__main__':
    main()
