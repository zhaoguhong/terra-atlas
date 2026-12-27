"""Rebuild the three monthly profiles from the pinned 1991–2020 archives.

Needs Python 3.10+ and Rasterio with NetCDF support. Use the source URLs in
data/reading/explore/sahara-amazon.json. Put the two PSL .nc files under
data/raw/sahara-amazon/ or pass --atmosphere DIR. --check also works
without private raw files, checking the published records and source locks.
"""

import argparse
import hashlib
import json
import math
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/reading/explore/sahara-amazon.json'
SCRIPT = 'scripts/build-sahara-amazon.py'
CITIES = 'public/data/auxiliary-cities.geojson'
BECK = 'data/raw/learning/climate_data_0p5.zip'
MONTHS = '1991_2020/ensemble_mean_0p5.nc'
PSL = 'data/raw/sahara-amazon/'
VAPOR = PSL + 'pr_wtr.eatm.mon.ltm.1991-2020.nc'
OMEGA = PSL + 'omega.mon.ltm.1991-2020.nc'
INPUTS = {
    CITIES: '374009f0ffec6388b4cda21b677d8cd2a1a1756decaafe199b4cd8e2e9136707',
    BECK: '40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71',
    VAPOR: 'f4d444d3bda8f4c0ff2a841540eed4699a1ec8c83a6fc38a674234777b8ab36b',
    OMEGA: '589529516315f107b98852f465b693701c4481cc125a09309aa1aa746a01a595',
}
# A populated place is a reference point, never a weather station.
LOCATIONS = (
    ('in-salah', 'city-ne-1159149031', '因萨拉赫', [2.25, 27.25], [2.5, 27.5]),
    ('niamey', 'city-ne-1159150605', '尼亚美', [2.25, 13.75], [2.5, 12.5]),
    ('manaus', 'city-ne-1159151005', '马瑙斯', [-60.25, -3.25], [-60, -2.5]),
)


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1048576), b''):
            h.update(chunk)
    return h.hexdigest()


def sample(dataset, variable, unit, center, expected, psl=False):
    """Return January to December in calendar order. Never infill missing cells."""
    lon, lat = center
    row, col = dataset.index(lon % 360 if psl else lon, lat)
    x, y = dataset.xy(row, col)
    assert [(x + 180) % 360 - 180, y] == expected, variable
    bands = list(dataset.indexes)
    if psl:
        assert dataset.shape == (73, 144) and dataset.res == (2.5, 2.5)
        assert dataset.tags()['time#climo_period'] == '1991/01/01 - 2020/12/31'
        if variable == 'omega':
            assert dataset.tags()['level#units'] == 'millibar'
            bands = [i for i in bands if dataset.tags(i)['NETCDF_DIM_level'] == '500']
        # PSL uses the mixed Julian/Gregorian calendar. Derive month offsets
        # within its non-leap reference year, not an absolute Gregorian epoch.
        assert dataset.tags()['time#interpreted_actual_range'] == '0001/01/01 00:00:00 - 0001/12/01 00:00:00'
        assert dataset.tags()['time#units'].startswith('hours since ')
        start = int(dataset.tags(bands[0])['NETCDF_DIM_time'])
        months = [start + (date(1, m, 1) - date(1, 1, 1)).days * 24 for m in range(1, 13)]
    else:
        assert dataset.shape == (360, 720) and dataset.res == (.5, .5)
        months = list(range(1, 13))
    assert [int(dataset.tags(i)['NETCDF_DIM_time']) for i in bands] == months
    for i in bands:
        tags = dataset.tags(i)
        assert tags['NETCDF_VARNAME'] == variable and tags['units'] == unit
        assert dataset.scales[i - 1] == 1 and dataset.offsets[i - 1] == 0
    values = dataset.read(bands, window=((row, row + 1), (col, col + 1)), masked=True)
    assert values.count() == 12
    return [float(v) for v in values[:, 0, 0]]


def generate(paths, cities):
    import rasterio
    with TemporaryDirectory() as folder, ZipFile(paths[BECK]) as archive:
        source = archive.extract(MONTHS, folder)
        with (
            rasterio.open(f'netcdf:"{source}":precipitation') as rain,
            rasterio.open(f'netcdf:"{source}":air_temperature') as temp,
            rasterio.open(f'netcdf:"{paths[VAPOR]}":pr_wtr') as vapor,
            rasterio.open(f'netcdf:"{paths[OMEGA]}":omega') as motion,
        ):
            for key, city, name, grid, air in LOCATIONS:
                center = cities[city]['geometry']['coordinates']
                temperatures = sample(temp, 'air_temperature', '°C', center, grid)
                rainfall = sample(rain, 'precipitation', 'mm month-1', center, grid)
                water = sample(vapor, 'pr_wtr', 'kg/m^2', center, air, True)
                omega = sample(motion, 'omega', 'Pascal/s', center, air, True)
                yield {
                    'id': key, 'cityId': city, 'name': name, 'center': center,
                    'climatePoint': grid, 'airPoint': air,
                    'annualTemperature': round(sum(temperatures) / 12, 2),
                    'annualRain': round(sum(rainfall), 1),
                    'rain': rainfall,
                    'water': [round(v, 4) for v in water],
                    'omega': [round(v, 6) for v in omega],
                }


def validate(rows, cities):
    for site, loc in zip(rows, LOCATIONS, strict=True):
        key, city, name, grid, air = loc
        assert site['id'] == key and site['cityId'] == city
        assert site['name'] == name == cities[city]['properties']['name']
        assert site['center'] == cities[city]['geometry']['coordinates']
        assert site['climatePoint'] == grid and site['airPoint'] == air
        for field, low, high in [('rain', 0, 325), ('water', 0, 55), ('omega', -.07, .05)]:
            values = site[field]
            assert len(values) == 12 and all(math.isfinite(v) and low <= v <= high for v in values)
        assert round(sum(site['rain']), 1) == site['annualRain']
    desert, sahel, amazon = rows
    assert [s['annualRain'] for s in rows] == [16.1, 435.6, 2338.9]
    assert [s['annualTemperature'] for s in rows] == [26.28, 29.55, 27.15]
    assert [m + 1 for m in range(12) if sahel['rain'][m] > amazon['rain'][m]] == [7, 8]
    assert min(desert['omega']) > 0 > max(amazon['omega'])
    assert sahel['omega'][5] > 0 and sahel['rain'][5] > 60


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--atmosphere', type=Path, default=ROOT / PSL)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    original = json.loads(OUT.read_text())
    result = dict(original)
    result['inputs'] = {**INPUTS, SCRIPT: digest(Path(__file__))}
    paths = {k: (args.atmosphere / Path(k).name if k.startswith(PSL) else ROOT / k) for k in INPUTS}
    cities = {f['properties']['id']: f for f in json.loads(paths[CITIES].read_text())['features']}
    missing = []
    for key, path in paths.items():
        if path.is_file():
            assert digest(path) == INPUTS[key], f'Input changed: {path}'
        else:
            missing.append(key)
    if missing:
        if not args.check:
            raise SystemExit('Missing: ' + ', '.join(missing))
        print('Checking published profiles only. Missing:', ', '.join(missing))
    else:
        result['sites'] = list(generate(paths, cities))
    validate(result['sites'], cities)
    records = json.dumps(result['sites'], ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    result['profilesSha256'] = hashlib.sha256(records.encode()).hexdigest()
    if args.check:
        assert result == original, 'Rebuild the profiles or review input changes'
    else:
        OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print('Verified 3 sites × 12 climatological months × 3 fields.')


if __name__ == '__main__':
    main()
