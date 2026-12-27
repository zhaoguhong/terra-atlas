"""Build the global, monthly OISST grids and reference profiles. Requires NumPy and Rasterio.

The cached PSL NetCDF is the same one used for the North Atlantic reading maps.
Only the self-contained, quantized monthly grids and provenance are distributed.
"""
import argparse
from gzip import GzipFile, decompress
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from struct import pack

import numpy as np
import rasterio
from rasterio.transform import from_origin

ROOT = Path(__file__).resolve().parents[1]
RAW = 'data/raw/sea-temperature/sst.mon.ltm.1991-2020.nc'
URL = 'https://downloads.psl.noaa.gov/Datasets/noaa.oisst.v2.highres/sst.mon.ltm.1991-2020.nc'
DIGEST = '5bcb7c974b5e440466d477d209b02fa538a41f173cebe9611ab6e729c130c346'
DIRECTORY = 'src/explore/ocean/grids'
MANIFEST = ROOT / 'data/reading/explore/ocean-sources.json'
SAMPLES = ROOT / 'src/explore/ocean/samples.json'
COLUMNS, ROWS = 1440, 720
# These are cell centres, not the coordinates of the cities or the coastline.
# Keep each pair in precisely the same grid row.
PAIRS = {
    'pacific': (-0.125, 155.125, -95.125),
    'atlantic': (47.875, -50.125, -10.125),
    'japan': (34.875, 144.125, -124.125),
    'yellow': (36.125, 122.125, 145.125),
    'indian': (18.125, 65.125, 87.125),
    'chile': (-23.125, -170.125, -73.125),
}


def grid(month, values, valid):
    rounded = np.where(valid, np.rint(values.astype(np.float64)*10), -30).astype(np.int16)
    # Zero denotes a missing cell. Every row restarts from zero. Use an
    # eight-bit difference except for large jumps, chiefly coast crossings.
    encoded = rounded + 30
    assert np.all((encoded > 0) == valid)
    delta = np.diff(encoded, axis=1, prepend=np.zeros((ROWS, 1), np.int16))
    escape = (delta < -127) | (delta > 127)
    header = pack('<4sHHHHI', b'SST1', month, COLUMNS, ROWS, 10, int(valid.sum()))
    differences = np.where(escape, -128, delta).astype('i1').tobytes()
    absolute = encoded[escape].astype('<u2').tobytes()
    return rounded, header + differences + absolute


def output(relative, raw, check):
    path = ROOT / relative
    if check:
        assert decompress(path.read_bytes()) == raw, relative
    else:
        data = BytesIO()
        with GzipFile(fileobj=data, mode='wb', compresslevel=9, mtime=0) as gz:
            gz.write(raw)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data.getvalue())
    return sha256(path.read_bytes()).hexdigest()


def save(path, content, check):
    if check:
        assert json.loads(path.read_text()) == content, path
    else:
        path.write_text(json.dumps(content, ensure_ascii=False, indent=2) + '\n')


def main(check):
    assert sha256((ROOT / RAW).read_bytes()).hexdigest() == DIGEST
    inputs = {RAW: DIGEST, 'scripts/build-ocean.py': sha256(Path(__file__).read_bytes()).hexdigest()}
    samples = {}
    for key, (lat, west, east) in PAIRS.items():
        pair = []
        for lon in [west, east]:
            row, col = int((90-lat)*4), int((180+lon)*4)
            assert 89.875-row/4 == lat and col/4-179.875 == lon
            pair.append(dict(cell=row*COLUMNS+col, series=[]))
        samples[key] = pair

    outputs = {}
    decoded = []
    pattern = 'netcdf:"' + str(ROOT / RAW) + '":'
    with rasterio.open(pattern + 'sst') as src, rasterio.open(pattern + 'valid_yr_count') as counts:
        assert src.count == counts.count == 12
        assert src.transform == counts.transform == from_origin(0, 90, .25, .25)
        assert src.shape == counts.shape == (ROWS, COLUMNS)
        assert src.tags()['time#climo_period'] == '1991/01/01 - 2020/12/31'
        assert src.tags()['NC_GLOBAL#title'].endswith('Version 2.1')
        for month in range(1, 13):
            assert src.tags(month)['units'] == 'degC'
            field = np.roll(src.read(month, masked=True).filled(np.nan), COLUMNS//2, axis=1)
            count = np.roll(counts.read(month), COLUMNS//2, axis=1)
            valid = np.isfinite(field)
            if month == 1:
                mask = valid.copy()
            assert np.array_equal(mask, valid) and valid.sum() == 691150
            assert np.array_equal(valid*30, count)
            assert -2 < field[valid].min() < field[valid].max() < 35
            rounded, raw = grid(month, field, valid)
            assert (np.abs(rounded[valid]/10 - field[valid]) <= .0500001).all()
            for key, pair in samples.items():
                lat, lon_a, lon_b = PAIRS[key]
                for cell, lon in zip(pair, (lon_a, lon_b)):
                    value = int(rounded.flat[cell['cell']])
                    source = src.read(month, window=rasterio.windows.Window(
                        int((lon % 360)*4), int((90-lat)*4), 1, 1))[0,0]
                    assert abs(value/10-float(source)) <= .0500001
                    cell['series'].append(value)
            file = f'{DIRECTORY}/sst-{month:02}.bin.gz'
            decoded.append(sha256(raw).hexdigest())
            outputs[file] = output(file, raw, check)
            print(month, int(valid.sum()), (ROOT / file).stat().st_size)

    assert [item['series'][0] for item in samples['atlantic']] == [5,121]
    assert [item['series'][6] for item in samples['atlantic']] == [92,168]
    save(SAMPLES, samples, check)
    outputs[str(SAMPLES.relative_to(ROOT))] = sha256(SAMPLES.read_bytes()).hexdigest()
    sources = [
        dict(title='NOAA NCEI · OISST v2.1 海面温度分析数据与引用说明',
             url='https://doi.org/10.25921/RE9P-PT57',
             attribution='Huang, B., C. Liu, V. Banzon, E. Freeman, G. Graham, B. Hankins, T. M. Smith and H.-M. Zhang (2020). NOAA 0.25-degree Daily Optimum Interpolation Sea Surface Temperature (OISST), Version 2.1. NOAA National Centers for Environmental Information. Global monthly climatology 1991–2020, accessed 2026-12-26.'),
        dict(title='NOAA PSL · 1991—2020 年全球逐月海面温度',
             url='https://psl.noaa.gov/data/gridded/data.noaa.oisst.v2.highres.html',
             downloadUrl=URL, attribution='Data provided by the NOAA PSL, Boulder, Colorado, USA.'),
        dict(title='Huang 等 · OISST v2.1 的资料与分析方法',
             url='https://doi.org/10.1175/JCLI-D-20-0166.1'),
    ]
    save(MANIFEST, dict(
        period='1991–2020', units='°C', width=COLUMNS, height=ROWS, step=.25,
        validCells=int(mask.sum()), yearsPerCell=30, inputs=inputs, outputs=outputs,
        decodedSha256=decoded, sources=sources,
        processing='按 NOAA PSL 常年平均文件中各月的 sst 变量取值，核对 valid_yr_count。经度从 0°—360° 重排为西经 180° 至东经 180°，纬度从北到南。不改变原始格距和缺测区。以 0.1℃ 为单位四舍五入到最近整数，正好居中时取偶数，按行差分后逐月压缩。配对格点从同一纬度行提取。'
    ), check)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    main(parser.parse_args().check)
