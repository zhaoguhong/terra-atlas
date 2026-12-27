"""Rebuild the three Chilean coast-to-Andes sections with Rasterio and NumPy.

The optional data/raw/atacama cache contains the Chilean station pages as
station-{id}.html, DMC-{id}.html and NOAA's CIM00085442-data.txt.zip. URLs
are in the output sources. The pages and archive change as observations are
added. Check the historical measurements, not subsequent additions. Without
that cache the published station facts and sounding counts remain usable.
"""

import argparse
import hashlib
import json
import math
import re
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / 'data/reading/explore/atacama-coast.json'
RAW = ROOT / 'data/raw/atacama'
TERRAIN = 'data/raw/etopo/ETOPO_2022_v1_60s_N90W180_surface.tif'
CLIMATE = 'data/raw/learning/climate_data_0p5.zip'
MONTHLY = '1991_2020/ensemble_mean_0p5.nc'
SCRIPT = 'scripts/build-atacama-coast.py'
IGRA = 'CIM00085442-data.txt.zip'
INPUTS = {
    TERRAIN: '9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e',
    CLIMATE: '40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71',
}
# WGS 84 longitude, latitude, published station elevation (m), 1991–2020
# precipitation normal (mm/year). The city pin and airport are separate.
STATIONS = [
    ('200006', '伊基克', '迭戈·阿拉塞纳', -70.181110, -20.549166, 48, .9),
    ('220002', '卡拉马', '埃尔洛阿', -68.892499, -22.498055, 2326, 6.8),
    ('230001', '安托法加斯塔', '塞罗莫雷诺', -70.445277, -23.453611, 139, 4.4),
]


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def stations():
    def plain(path):
        return ' '.join(re.sub('<[^>]*>', ' ', path.read_text(encoding='utf8')).split())

    result = []
    for code, name, airport, lon, lat, elevation, annual in STATIONS:
        sheet, normals = RAW / f'station-{code}.html', RAW / f'DMC-{code}.html'
        if sheet.exists():
            details = plain(sheet)
            assert 'Código Nacional ' + code in details
            assert f'Latitud {lat:.6f} Longitud {lon:.6f} Altitud {elevation} Mts.' in details
        if normals.exists():
            table = plain(normals)
            assert f'({code})' in table
            assert 'PRECIPITACIÓN en mm Normales Definidas Valor 5° Normal 1991 - 2020 ' \
                   f'Datos entre 01-01-1991 y 31-12-2020 {annual} ' in table
        result.append(dict(code=code, name=name, airport=airport, xy=[lon, lat],
                           elevation=elevation, annual=annual))
    return result


def soundings():
    """A fixed UTC hour. Never infer the inversion top or an all-day rate."""
    observations = {}
    example = '2008 10 15 12'
    profile = []
    with ZipFile(RAW / IGRA) as z:
        buf = z.read(IGRA[:-4])
    for group in buf.split(b'#CIM00085442 ')[1:]:
        date = group[:13].decode('ascii')
        if not (1998 <= int(date[:4]) <= 2020 and date.endswith(' 12')):
            continue
        levels = {}
        for line in group.splitlines()[1:]:
            pressure = int(line[9:15])
            if pressure not in (92500, 85000) and not (date == example and pressure in (100000, 70000)):
                continue
            height, temp = int(line[16:21]), int(line[22:27])
            if height <= 0 or temp <= -8888:
                continue
            assert pressure not in levels
            levels[pressure] = (height, temp)
        if date == example:
            for pressure in (100000, 92500, 85000, 70000):
                height, temp = levels[pressure]
                profile.append([pressure//100, height, temp/10])
        if 92500 in levels and 85000 in levels:
            assert date not in observations and levels[92500][0] < levels[85000][0]
            observations[date] = [*levels[92500], *levels[85000]]
    ordered = json.dumps(observations, sort_keys=True, separators=(',', ':')).encode()
    pairs = list(observations.values())
    assert len(profile) == 4
    return dict(date='2008-10-15T12:00Z', profile=profile, pairs=len(pairs),
                warmerAbove=sum(high > low for _, low, _, high in pairs),
                medianDifference=median(high-low for _, low, _, high in pairs)/10,
                observationsSha256=hashlib.sha256(ordered).hexdigest())


def section(station, terrain, weather):
    import numpy as np
    from rasterio.windows import Window
    lon, lat = station['xy']
    row, col = weather.index(lon, lat)
    west = -71
    start = weather.index(west, lat)[1]
    centre, parallel = weather.xy(row, col)
    assert abs(centre-lon) < .25 and abs(parallel-lat) < .25
    p = weather.read(window=Window(start, row, 13, 1), masked=True)[:, 0]
    # All three rows have an unsupported western cell. Some of those cells
    # include land, so leave absence explicit regardless of the relief.
    assert np.all(p.mask[:, 0]) and not np.any(p.mask[:, 1:])
    assert np.isfinite(p[:, 1:]).all() and p[:, 1:].min() >= 0
    months = p.T.tolist()
    months[0] = None
    # Climate row centres fall exactly halfway between two 1' DEM rows.
    r, c = round((90-parallel)*60), (180+west)*60
    assert math.isclose(terrain.xy(r-1, c)[1]-parallel, 1/120)
    assert math.isclose(parallel-terrain.xy(r, c)[1], 1/120)
    dem = terrain.read(1, window=Window(c, r-1, 390, 2), masked=True)
    assert dem.count() == 780
    heights = dem.mean(axis=0).tolist()
    assert min(heights) < -3000 and max(heights) > 4000
    return dict(station=station, latitude=parallel, stationIndex=col-start,
                months=months, heights=heights)


def transects(points):
    import rasterio
    for path, expected in INPUTS.items():
        assert digest(ROOT / path) == expected, path
    with TemporaryDirectory() as tmp, ZipFile(ROOT / CLIMATE) as archive:
        nc = archive.extract(MONTHLY, tmp)
        with rasterio.open(ROOT / TERRAIN) as terrain, rasterio.open(f'netcdf:"{nc}":precipitation') as p:
            assert (terrain.width, terrain.height, terrain.crs.to_epsg()) == (21600, 10800, 9518)
            assert tuple(terrain.bounds) == (-180, -90, 180, 90)
            assert p.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
            assert (p.width, p.height, p.count) == (720, 360, 12)
            assert all(p.tags(i)['units'] == 'mm month-1' and int(p.tags(i)['NETCDF_DIM_time']) == i
                       for i in range(1, 13))
            return [section(point, terrain, p) for point in points]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = json.loads(FILE.read_text(encoding='utf8'))
    inputs = {**INPUTS, SCRIPT: digest(Path(__file__))}
    points = stations()
    if (RAW / IGRA).exists():
        ascent = soundings()
        if 'ascent' in data:
            assert ascent == data['ascent'], 'Review revisions to the 1998–2020 observations'
        data['ascent'] = ascent
    assert data['ascent']['pairs'] == 7367 and data['ascent']['warmerAbove'] == 6528
    if args.check:
        assert inputs == data['inputs']
        assert points == [row['station'] for row in data['rows']]
        if not all((ROOT / key).exists() for key in INPUTS):
            print('Stored station checks passed. Skipped unavailable raw grids.')
            return
    rows = transects(points)
    if args.check:
        assert data['rows'] == rows
    else:
        data.update(inputs=inputs, rows=rows)
        FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    print('Verified', len(rows), 'transects and', data['ascent']['pairs'], 'paired soundings.')


if __name__ == '__main__':
    main()
