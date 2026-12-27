"""Rebuild the Tohoku latitude measurements using Rasterio and NumPy.

Supply --catalog with the JMA HTML from sources[0]. Without that file the
stored coordinates suffice to rebuild both the measurements and the base map.
The --check mode can verify the committed data without raw files.
"""
import argparse
import base64
import hashlib
import json
import math
import re
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / 'data/reading/explore/japan-arc.json'
RASTER = 'data/raw/etopo/ETOPO_2022_v1_60s_N90W180_surface.tif'
NAMES = '恐山 岩木山 八甲田山 十和田 秋田烧山 八幡平 岩手山 秋田驹岳 鸟海山 栗驹山 鸣子 肘折 藏王山 吾妻山 安达太良山 磐梯山 沼泽 燧岳'.split()
BOUNDS = [137.8, 36.4, 146.2, 41.8]


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def degrees(dms):
    d, m, s = map(int, re.findall(r'\d+', dms))
    return round(d + m / 60 + s / 3600, 7)


def coordinates(path):
    html = re.sub('<!--.*?-->', '', path.read_text(encoding='utf-8'), flags=re.S)
    result = []
    for tr in re.findall('<tr class="mtx">(.*?)</tr>', html, re.S):
        xy = re.findall(r'\d+°\d+′\d+″', tr)
        if not xy:
            continue
        # In two rows JMA gives two representative locations. Take the
        # first latitude and first longitude (御倉山 and 鉄山 respectively).
        text = re.search(r'>([^<>]+)</a>', tr)[1]
        assert len(xy) == (4 if text in ('十和田', '安達太良山') else 2)
        result.append([degrees(xy[len(xy)//2]), degrees(xy[0])])
    assert len(result) == len(NAMES)
    # March 2011 epicentre reported by JMA, in degrees and decimal minutes.
    return result + [[round(142 + 51.66/60, 7), round(38 + 6.21/60, 7)]]


def measure(raster, lon, lat):
    from rasterio.windows import Window
    row, col = raster.index(142, lat)
    samples = raster.read(1, window=Window(col, row, 240, 1), masked=True)[0]
    assert samples.count() == 240
    i = int(samples.argmin())
    x, y = raster.xy(row, col + i)
    assert 0 < i < 239 and -8500 < samples[i] < -7000 and abs(y-lat) <= 1/120
    phi = math.radians(y)
    radius = 6378.137 * math.cos(phi) / math.sqrt(1 - .00669437999014 * math.sin(phi)**2)
    return [round(x, 7), round(y, 7), round(-float(samples[i])), round(math.radians(x-lon)*radius)]


def relief(raster):
    """Index the means of 2 by 2 cells. Emit an inline four-bit PNG."""
    import numpy as np
    from rasterio.windows import Window
    west, south, east, north = BOUNDS
    w, h = round((east-west)*30), round((north-south)*30)
    row, col = round((90-north)*60), round((180+west)*60)
    raw = raster.read(1, window=Window(col, row, 2*w, 2*h), masked=True)
    assert raw.count() == 4*h*w
    z = raw.data.astype('float64').reshape(h, 2, w, 2).mean(axis=(1, 3))
    bins = [-7000, -6500, -6000, -5000, -4000, -3000, -2000, -1000, -200, 0, 100, 300, 600, 900, 1200]
    palette = '102641 143a57 205378 326d8a 40859c 529bad 64aaba 80bdc4 a5d2ce c4dfd2 ' \
              'c5ce96 b1bf80 97af76 7b9766 687d53 555e43'
    pixels = np.digitize(z, bins).astype('uint8')
    pairs = pixels[:, ::2] * 16 + pixels[:, 1::2]
    scan = b''.join(b'\0'+line.tobytes() for line in pairs)

    def chunk(tag, payload):
        return struct.pack('>I', len(payload))+tag+payload+struct.pack('>I', zlib.crc32(tag+payload))

    png = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>2I5B', w, h, 4, 3, 0, 0, 0))
           + chunk(b'PLTE', bytes.fromhex(palette)) + chunk(b'IDAT', zlib.compress(scan, 9))
           + chunk(b'IEND', b''))
    return base64.b64encode(png).decode('ascii')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--catalog', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = json.loads(FILE.read_text(encoding='utf-8'))
    names = NAMES + ['2011 年震中']
    if args.catalog:
        assert digest(args.catalog) == data['sources'][0]['sha256']
        points = coordinates(args.catalog)
    else:
        points = [site['xy'] for site in data['sites']]
    assert len(points) == 19
    if args.check:
        assert points == [site['xy'] for site in data['sites']]
        assert names == [site['name'] for site in data['sites']]
        assert data['bounds'] == BOUNDS
        assert data['inputs']['scripts/build-japan-arc.py'] == digest(Path(__file__))
        if not (ROOT / RASTER).exists():
            print('Checked the stored Japan arc stations. The optional ETOPO raster is absent.')
            return
    assert digest(ROOT / RASTER) == data['inputs'][RASTER]
    import rasterio
    with rasterio.open(ROOT / RASTER) as raster:
        assert (raster.width, raster.height, raster.crs.to_epsg()) == (21600, 10800, 9518)
        assert tuple(raster.bounds) == (-180, -90, 180, 90)
        sites = [dict(name=name, xy=xy, trench=measure(raster, *xy)) for name, xy in zip(names, points)]
        image = relief(raster)
    if args.check:
        assert sites == data['sites'] and image == data['relief']
    else:
        data['inputs']['scripts/build-japan-arc.py'] = digest(Path(__file__))
        data.update(sites=sites, bounds=BOUNDS, relief=image)
        FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    print('Verified', len(sites), 'Japan arc measurements.')


if __name__ == '__main__':
    main()
