"""Verify or rebuild the northern Chile, 2025 earthquake lab.

Python 3.10+. Checks work offline with the standard library and public files.
If a raw file is present, verify its SHA-256 first. Rendering ETOPO requires
the same NumPy, Rasterio and Pillow/WebP environment as other relief maps.
Use --download to fetch a missing ComCat snapshot or global ETOPO raster
(about 444 MiB). Never overwrite the input locks on an upstream revision.
"""
import argparse
import csv
from datetime import datetime
from hashlib import sha256
from io import BytesIO
import json
from math import hypot
from pathlib import Path
from statistics import median
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
META = ROOT / 'data/reading/explore/quake-depth.json'
LAB = ROOT / 'src/components/reading-labs'
CSV = ROOT / 'data/raw/quake-depth/andes-2025.csv'
ETOPO = ROOT / 'data/raw/etopo/ETOPO_2022_v1_60s_N90W180_surface.tif'
DATA = LAB / 'QuakeDepthData.json'
RELIEF = LAB / 'QuakeDepthRelief.webp'
COLUMNS = ('time', 'id', 'longitude', 'latitude', 'depth', 'mag', 'magType',
           'horizontalError', 'depthError', 'magError')


def relative(file):
    return file.relative_to(ROOT).as_posix()


def digest(file):
    h = sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def verify(file, expected):
    if digest(file) != expected:
        raise ValueError(f'{file.name} differs from its SHA-256 lock. '
                         'Review possible catalog revisions before using a different version.')


def fetch(file, source, expected):
    file.parent.mkdir(parents=True, exist_ok=True)
    partial = file.with_suffix(file.suffix + '.part')
    try:
        with urlopen(source, timeout=90) as response, partial.open('xb') as stream:
            for chunk in iter(lambda: response.read(1 << 20), b''):
                stream.write(chunk)
        verify(partial, expected)
        partial.replace(file)
    finally:
        partial.unlink(missing_ok=True)


def records():
    output = []
    with CSV.open(encoding='utf-8', newline='') as stream:
        for obj in csv.DictReader(stream):
            assert obj['status'] == 'reviewed' and obj['type'] == 'earthquake'
            assert obj['net'] == obj['locationSource'] == obj['magSource'] == 'us'
            output.append([obj[k] if k in ('time', 'id', 'magType') else float(obj[k])
                           for k in COLUMNS])
    return output


def validate(events):
    assert len(events) == len({row[1] for row in events}) == 258
    assert events == sorted(events)
    for row in events:
        time, code, x, y, depth, mag, kind, h_err, d_err, m_err = row
        assert datetime.strptime(time, '%Y-%m-%dT%H:%M:%S.%fZ').year == 2025
        assert code.startswith('us') and code.isalnum()
        assert -72 <= x <= -66 and -24 <= y <= -21
        assert 0 < depth < 300 and mag >= 4 and kind in {'mww', 'mwr', 'mb'}
        assert h_err > 0 and d_err > 0 and m_err > 0
    assert max(events, key=lambda v: v[5])[1:7] == ['us6000phap', -69.1069, -21.7109, 99, 6.1, 'mww']
    assert max(events, key=lambda v: v[4])[1] == 'us6000pv7m'
    a,b = [next(row for row in events if row[1] == code) for code in ('us7000q1iy', 'us6000qucj')]
    assert a[0].startswith('2025-05-26') and b[0].startswith('2025-07-23')
    assert round(hypot((a[2]-b[2])*102.7, (a[3]-b[3])*111.2)) == 6
    assert round(a[4]-b[4], 1) == 50.4 and [round(r[7]) for r in [a,b]] == [10,7]
    assert [round(r[8]) for r in [a,b]] == [8,8]
    for threshold, counts, depths in [(4, [11, 153, 94], [27, 117, 209]),
                                      (4.5, [4, 32, 37], [38, 115, 201]),
                                      (5, [1, 6, 3], [52, 102, 195])]:
        groups = [[], [], []]
        for row in events:
            if row[5] >= threshold:
                groups[min(2, int((row[2]+72)/2))].append(row[4])
        assert [len(g) for g in groups] == counts
        assert [int(median(g)+.5) for g in groups] == depths


def data_bytes(events):
    rows = [json.dumps(row, separators=(',', ':'), allow_nan=False) for row in events]
    return ('[\n  '+',\n  '.join(rows)+'\n]\n').encode()


def relief():
    import numpy as np
    import rasterio
    from rasterio.windows import from_bounds
    from PIL import Image

    with rasterio.open(ETOPO) as src:
        window = from_bounds(-72, -24, -66, -21, src.transform)
        heights = src.read(1, window=window).astype(float)
    assert heights.shape == (180, 360) and heights.min() > -8000 and heights.max() < 6000
    assert -7966 < heights.min() < -7965 and 5884 < heights.max() < 5885
    # Georeferenced cell centres. Approximate cell widths at 22.5 degrees S.
    sy, sx = np.gradient(heights, 1853, 1712)
    shade = np.clip((sx + sy) * 218, -55, 47)
    rgb = np.empty(heights.shape + (3,))
    for j, (levels, colours) in enumerate([
        ([-8000, -5500, -2000, 0], [[36, 91, 122], [73, 134, 159], [137, 182, 197], [192, 216, 213]]),
        ([0, 1000, 2700, 4000, 5000, 6000], [[230, 223, 187], [224, 205, 164],
         [203, 178, 136], [213, 201, 172], [233, 225, 206], [255, 251, 243]]),
    ]):
        mask = heights >= 0 if j else heights < 0
        for n in range(3):
            rgb[mask, n] = np.interp(heights[mask], levels, np.array(colours)[:, n]) + shade[mask]
    stream = BytesIO()
    image = Image.fromarray(np.clip(rgb, 0, 255).round().astype('uint8'))
    image.save(stream, format='WEBP', quality=86, method=6)
    return stream.getvalue()


def main():
    if not __debug__:
        raise RuntimeError('Run without -O to keep integrity checks enabled.')
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true')
    args.add_argument('--download', action='store_true')
    flags = args.parse_args()
    meta = json.loads(META.read_bytes())
    urls = [s['inputUrl'] for s in meta['sources'] if 'inputUrl' in s]
    assert len(urls) == 2
    for file, url in zip((CSV, ETOPO), urls):
        expected = meta['inputs'][relative(file)]
        if not file.exists() and flags.download:
            fetch(file, url, expected)
        if file.exists() or not flags.check:
            verify(file, expected)
    events = records() if CSV.exists() else json.loads(DATA.read_bytes())
    validate(events)
    if flags.check:
        assert DATA.read_bytes() == data_bytes(events)
        for file in (DATA, RELIEF):
            verify(file, meta['outputs'][relative(file)])
    else:
        texture = relief()
        DATA.write_bytes(data_bytes(events))
        RELIEF.write_bytes(texture)
        meta['outputs'] = {relative(file): digest(file) for file in (DATA, RELIEF)}
        META.write_text(json.dumps(meta, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
    print(f'{len(events)} events. ComCat cache: {CSV.exists()}. ETOPO cache: {ETOPO.exists()}.')


if __name__ == '__main__':
    main()
