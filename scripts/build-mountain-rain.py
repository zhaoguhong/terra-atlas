"""Rebuild the Southern Alps station comparison (Python 3.11+, Rasterio and NumPy).

Keep the NIWA workbooks with their original names in data/raw/mountain-rain/
or pass --stations DIR. Download locations are recorded in the published JSON.
The climate and elevation archives are the same as for the Atacama transects.
Without raw data, --check verifies the published observations and relief only.
"""

import argparse
import hashlib
import json
import math
import struct
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'data/reading/explore/mountain-rain.json'
SCRIPT = 'scripts/build-mountain-rain.py'
RELIEF = 'src/components/reading-labs/MountainRainRelief.png'
CLIMATE = 'data/raw/learning/climate_data_0p5.zip'
HEIGHTS = 'data/raw/etopo/ETOPO_2022_v1_60s_N90W180_surface.tif'
RAW = 'data/raw/mountain-rain/'
RAIN = RAW + 'mean_monthly_rainfall_1991-2020_1.xlsx'
WET = RAW + 'wet_days_1991-2020_1.xlsx'
LOCKS = {
    HEIGHTS: '9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e',
    CLIMATE: '40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71',
    RAIN: 'cff6bd6e4c4730850b744fe11b40a5867ad0efccee14a25adcffc6627174030b',
    WET: '603eb6158ff2350f1836142effe39f65c496696dff2a030e13493be3fbe63e65',
}
WEST, NORTH, NX, NY = 168.5, -42, 11, 5
# The workbook's station metadata, not the 1981–2010 list or a city centroid.
SITES = (
    ('Mt Cook', 'Mt Cook Ews', '库克山站', '18125'),
    ('Lake Tekapo', 'Lake Tekapo Ews', '特卡波湖站', '24945'),
    ('Hokitika', 'Hokitika Aero', '霍基蒂卡机场', '3909'),
    ('Christchurch', 'Christchurch Aero', '基督城机场', '4843'),
)
MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def workbook(path, title):
    """The two pinned .xlsx files each have a 'Data' and 'Station_metadata' tab."""
    with ZipFile(path) as archive:
        def xml(key):
            return ET.fromstring(archive.read('xl/' + key + '.xml'))

        assert [x.get('name') for x in xml('workbook').findall('.//{*}sheet')] == ['Data', 'Station_metadata']
        text = [''.join(x.itertext()).strip() for x in xml('sharedStrings')]

        def rows(sheet):
            for row in xml('worksheets/sheet' + sheet).findall('.//{*}row'):
                fields = []
                for cell in row.findall('{*}c'):
                    v = cell.findtext('{*}v')
                    if v is not None:
                        fields.append(text[int(v)] if cell.get('t') == 's' else v)
                if fields:
                    yield fields

        data = list(rows('1'))
        assert data[0][0] == title
        assert '1991-2020 period for locations having at least 5 complete years' in data[1][0]
        assert ['LOCATION', *MONTHS, 'YEAR'] in data
        info = list(rows('2'))
        assert info[1] == ['Name', 'Agent Number', 'Network Number', 'Latitude (dec.deg)',
                           'Longitude (dec.deg)', 'Height (m)']
        return data, info


def point(lon, lat):
    return math.floor((NORTH - lat) * 2) * NX + math.floor((lon - WEST) * 2)


def read_stations(paths):
    rain, rain_info = workbook(paths[RAIN], 'Mean monthly rainfall (mm)')
    wet, wet_info = workbook(paths[WET], 'Wet Days - Mean Number Of Days per month With 1mm Or More Of Rain')
    for location, official, name, agent in SITES:
        (r,) = [v for v in rain if v[0] == location]
        (w,) = [v for v in wet if v[0] == location]
        (detail,) = [v for v in rain_info if v[0] == official]
        assert detail[1] == agent and [detail] == [v for v in wet_info if v[0] == official]
        assert len(r) == len(w) == 14
        lon, lat = round(float(detail[4]), 5), round(float(detail[3]), 5)
        yield {
            'name': name, 'station': official, 'agent': agent, 'network': detail[2],
            'lon': lon, 'lat': lat, 'height': int(detail[5]), 'cell': point(lon, lat),
            'rain': [round(float(v), 1) for v in r[1:13]],
            'days': [round(float(v), 6) for v in w[1:13]],
            'yearRain': round(float(r[13]), 1), 'yearDays': round(float(w[13]), 6),
        }


def render(dem):
    """Hypsometric relief. No inferred streams, ridge lines or land-cover boundaries."""
    import numpy as np

    # Different east-west and north-south spacings in the native geographic raster.
    dy = 6371008.8 * math.pi / (180 * 60)
    lat = NORTH - (np.arange(dem.shape[0]) - .5) / 60
    sy, sx = np.gradient(dem.astype(float), dy)
    sx /= np.cos(np.radians(lat[:, None]))
    # Northwest illumination. This changes tone only, not the elevation ramp.
    light = (.5 * sx + .5 * sy + .7071) / np.sqrt(1 + sx**2 + sy**2)
    shade = np.clip(np.rint(6 + 14 * (light - .7071)), 0, 11)
    bands = [0, 80, 200, 350, 500, 650, 800, 950, 1100, 1300, 1500, 1700, 1900, 2150, 2400, 2650, 2900]
    colors = ['468786', '559479', '709e7f', '98ae83', 'afb37b', 'c4bb80', 'd8c890',
              'dec18d', 'd6b484', 'cba27a', 'bd9370', 'b28568', 'a47d68', 'b19886',
              'c5b9ab', 'd5d3c8', 'fffef5']
    palette = bytearray.fromhex('99c6d6')
    for color in colors:
        for i in range(12):
            for value in bytes.fromhex(color):
                palette.append(min(255, round(value * (.48 + .085 * i))))
    indices = np.where(dem <= 0, 0, 1 + (np.searchsorted(bands, dem) - 1) * 12 + shade)
    pixels = indices[1:-1, 1:-1].astype('uint8')
    payload = b''.join(b'\0' + row.tobytes() for row in pixels)

    def chunk(tag, body):
        return struct.pack('>I', len(body)) + tag + body + struct.pack('>I', zlib.crc32(tag + body))

    header = struct.pack('>IIBBBBB', pixels.shape[1], pixels.shape[0], 8, 3, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'PLTE', palette)
            + chunk(b'IDAT', zlib.compress(payload, 9)) + chunk(b'IEND', b''))


def extract(paths):
    import numpy as np
    import rasterio
    with TemporaryDirectory() as tmp, ZipFile(paths[CLIMATE]) as archive:
        path = archive.extract('1991_2020/ensemble_mean_0p5.nc', tmp)
        with rasterio.open(f'netcdf:"{path}":precipitation') as climate, rasterio.open(paths[HEIGHTS]) as terrain:
            assert climate.shape == (360, 720) and climate.res == (.5, .5)
            assert climate.tags()['precipitation#units'] == 'mm month-1'
            assert [int(climate.tags(i)['NETCDF_DIM_time']) for i in climate.indexes] == list(range(1, 13))
            r, c = climate.index(WEST, NORTH)
            assert climate.xy(r, c, offset='ul') == (WEST, NORTH)
            rain = climate.read(window=((r, r + NY), (c, c + NX)), masked=True)
            assert terrain.res == (1 / 60, 1 / 60) and terrain.crs.to_epsg() == 9518
            # Read a one-pixel halo solely for the edge gradients.
            i, j = terrain.index(WEST, NORTH)
            assert terrain.xy(i, j, offset='ul') == (WEST, NORTH)
            dem = terrain.read(1, window=((i - 1, i + NY * 30 + 1), (j - 1, j + NX * 30 + 1)))
            assert dem.shape == (NY * 30 + 2, NX * 30 + 2)
            assert np.isfinite(dem).all() and dem.min() > -10000
            cells = []
            for y in range(NY):
                for x in range(NX):
                    values = rain[:, y, x]
                    assert values.count() in (0, 12)
                    block = dem[y*30 + 1:y*30 + 31, x*30 + 1:x*30 + 31]
                    cells.append({
                        'rain': values.tolist() if values.count() else None,
                        'min': round(float(block.min())), 'max': round(float(block.max())),
                    })
            return cells, render(dem)


def verify(data):
    for site, (_, name, label, agent) in zip(data['sites'], SITES, strict=True):
        assert site['name'] == label and site['station'] == name and site['agent'] == agent
        assert site['cell'] == point(site['lon'], site['lat'])
        assert len(site['rain']) == len(site['days']) == 12
        assert all(0 <= d <= min(r, 31) for r, d in zip(site['rain'], site['days']))
        assert abs(sum(site['rain']) - site['yearRain']) < .001
        assert abs(sum(site['days']) - site['yearDays']) < .00001
    assert [s['height'] for s in data['sites']] == [730, 762, 39, 37]
    assert [s['yearRain'] for s in data['sites']] == [4132.3, 534.8, 2920.8, 617.7]
    assert len(data['cells']) == NX * NY
    for cell in data['cells']:
        row = cell['rain']
        assert row is None or (len(row) == 12 and all(0 <= m < 1000 for m in row))
        assert cell['min'] <= cell['max']
    # Do not replace a missing coastal square with the station value or a neighbour.
    assert [data['cells'][s['cell']]['rain'] is None for s in data['sites']] == [False, False, True, False]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stations', type=Path, default=ROOT / RAW)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    published = json.loads(OUTPUT.read_text())
    result = dict(published)
    result['inputs'] = {**LOCKS, SCRIPT: digest(Path(__file__))}
    result['grid'] = {'west': WEST, 'north': NORTH, 'width': NX, 'height': NY, 'interval': .5}
    paths = {key: (args.stations / Path(key).name if key.startswith(RAW) else ROOT / key) for key in LOCKS}
    missing = []
    for key, path in paths.items():
        if path.is_file():
            assert digest(path) == LOCKS[key], f'Unexpected input: {path}'
        else:
            missing.append(key)
    if missing and not args.check:
        raise SystemExit('Missing: ' + ', '.join(missing))
    if missing:
        print('Partial check without:', ', '.join(missing))
    if all(paths[key].is_file() for key in (RAIN, WET)):
        result['sites'] = list(read_stations(paths))
    if all(paths[key].is_file() for key in (CLIMATE, HEIGHTS)):
        result['cells'], image = extract(paths)
    else:
        image = (ROOT / RELIEF).read_bytes()
    verify(result)
    records = [result[k] for k in ('sites', 'grid', 'cells')]
    packed = json.dumps(records, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    result['recordsSha256'] = hashlib.sha256(packed.encode()).hexdigest()
    result['outputs'] = {RELIEF: hashlib.sha256(image).hexdigest()}
    if args.check:
        assert published == result and (ROOT / RELIEF).read_bytes() == image
    else:
        (ROOT / RELIEF).write_bytes(image)
        OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print('Verified four stations, 55 climate cells and the 60 arc-second relief.')


if __name__ == '__main__':
    main()
