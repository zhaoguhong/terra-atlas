"""Reproduce four 200 km mainland samples from Natural Earth Land 5.1.1.

From the project root, run with --fetch to populate a missing raw cache,
--write to regenerate the reading input, or no flags for an offline check.
Requires pyshp, pyproj and shapely >= 2.1.
"""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

from pyproj import Geod, Transformer
import shapefile
from shapely import get_parts, normalize, transform, unary_union
from shapely.geometry import LineString, Polygon, box, shape


INPUT = Path('data/raw/coast-measure/ne_10m_land.zip')
URL = 'https://naturalearth.s3.amazonaws.com/5.1.1/10m_physical/ne_10m_land.zip'
DIGEST = 'e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
OUTPUT = Path('data/reading/explore/coast-measure.json')
GEOD = Geod(ellps='WGS84')
LENGTH = 200_000
SCALES = [5, 10, 20, 40, 80]
# Zero-based offsets within record 0, part 4. No joins across features or rings.
SAMPLES = [
    ('bohai', '渤海', '莱州湾', 58142, -1,
     '海岸围出一道宽弧。长尺能顺着大湾转弯，却会抄过湾里的小弯。'),
    ('yellow', '黄海', '江苏沿海', 58805, 1,
     '这段岸线大体斜向东南，少有深切的海湾。长尺连起的落点仍大致沿着海岸排列。'),
    ('east', '东海', '象山港一带', 59293, 1,
     '象山港向西南深入陆地。隔水相望的两处，若沿岸绕到湾底再折回来，就远得多。'),
    ('south', '南海', '雷州半岛东岸', 62627, -1,
     '这里有伸入海中的岬角，也有向陆地凹进的湾。直尺有时跨过水面，有时会从陆地上穿过。'),
]


def distance(a, b):
    return GEOD.inv(*a, *b)[2]


def along(a, b, metres):
    return GEOD.fwd(*a, GEOD.inv(*a, *b)[0], metres)[:2]


def cut(ring, index, sign):
    line = [ring[index]]
    remaining = LENGTH
    for i in range(index + sign, len(ring) if sign > 0 else -1, sign):
        a, b = line[-1], ring[i]
        segment = distance(a, b)
        assert 0 < segment < 30_000
        if segment >= remaining:
            line.append(along(a, b, remaining))
            return line
        line.append(b)
        remaining -= segment
    raise ValueError('Not enough coastline in this ring')


def measure(line, km):
    """Walk in order, seeking the first exit from a geodesic disk.

    At these local distances the disks are convex. An entire source edge is
    inside when both endpoints are inside. A long edge can hold several steps.
    """
    size = km * 1000
    centre = line[0]
    run = 0.0
    marks = []
    for a, b in zip(line, line[1:]):
        while distance(centre, b) >= size:
            low, high = 0., distance(a, b)
            for _ in range(36):
                middle = (low + high) / 2
                if distance(centre, along(a, b, middle)) < size:
                    low = middle
                else:
                    high = middle
            point = along(a, b, high)
            assert abs(distance(centre, point) - size) < 1e-5
            run += high
            marks.append(round(run))
            centre = a = point
        run += distance(a, b)
    tail = distance(centre, line[-1])
    assert abs(run - LENGTH) < 1e-4 and 0 < tail < size
    assert all(b - a >= size for a, b in zip([0] + marks, marks))
    assert marks[-1:] != [LENGTH] and len(marks) * size + tail <= LENGTH + 1e-5
    return dict(marks=marks, tail=round(tail))


def map_frame(line, polygons):
    west, south, east, north = LineString(line).bounds
    lon, lat = round((west + east) / 2, 6), round((south + north) / 2, 6)
    project = Transformer.from_crs(
        'EPSG:4326', f'+proj=aeqd +lat_0={lat} +lon_0={lon} +ellps=WGS84', always_xy=True
    ).transform
    path = [project(*p) for p in line]
    width = math.ceil(max(max(abs(x)/.39, abs(y)/.29) for x, y in path) / 10000) * 10000
    height = width * .8
    frame = box(-width/2, -height/2, width/2, height/2)
    context = box(lon-3, lat-3, lon+3, lat+3)
    assert transform(context, project, interleaved=False).contains(frame)
    land = unary_union([transform(p.intersection(context), project, interleaved=False).intersection(frame)
                        for p in polygons if p.intersects(context)])
    # No connector or map-frame seam may enter the measured path.
    assert len(path) > 2 and LineString(path).is_simple
    assert land.boundary.buffer(1).covers(LineString(path))

    def xy(x, y):
        return [round(x + width/2), round(height/2 - y)]

    rings = []
    for polygon in get_parts(normalize(land)):
        if isinstance(polygon, Polygon):
            for ring in [polygon.exterior, *polygon.interiors]:
                rings.append([xy(x, y) for x, y in list(ring.coords)[:-1]])
    run = 0.
    points = []
    for i, (x, y) in enumerate(path):
        if i:
            run += distance(line[i-1], line[i])
        points.append([*xy(x, y), round(run)])
    assert points[-1][-1] == LENGTH
    return dict(centre=[lon, lat], width=width, land=rings, line=points)


def build():
    with ZipFile(INPUT) as z:
        assert z.read('ne_10m_land.VERSION.txt').strip() == b'5.1.1'
    with shapefile.Reader(str(INPUT)) as data:
        record = data.shape(0)
        ring = record.points[record.parts[4]:record.parts[5]]
        assert len(ring) == 81512 and ring[0] == ring[-1]
        land = [shape(s.__geo_interface__) for s in data.iterShapes()]
    rows = []
    for key, sea, name, start, sign, note in SAMPLES:
        line = cut(ring, start, sign)
        rows.append(dict(id=key, sea=sea, name=name, note=note, start=start, direction=sign,
                         ends=[[round(v, 6) for v in p] for p in [line[0], line[-1]]],
                         **map_frame(line, land),
                         fromA=[measure(line, d) for d in SCALES],
                         fromB=[measure(line[::-1], d) for d in SCALES]))
    return dict(
        title='沿着海岸走，换把尺子会量出多长？',
        lead='从同一张地图上截取四段大陆岸线，每段都长 200 千米。用直尺挨着量，它们还一样长吗？',
        length=LENGTH, scales=SCALES,
        processing='Natural Earth 1:1000 万陆地面第 0 条记录第 4 个环，编号均从 0 开始。以 start 指定的原顶点为 A，按 direction 逐点前进，在 WGS84 椭球上累计满 200 千米，末端在原边上按测地线内插为 B。每把尺从指定端起，沿岸依次寻找离上个落点满一尺的第一个点，余段只计到终点的直距。marks 为距起点沿原线的累计米数，tail 为尾段直距米数。底图为当地等距方位投影，centre 为中心经纬度，width 为图宽米数，高是宽的 0.8 倍。land 和 line 自左上向右、向下以米计，line 第三项为自 A 起的累计米数。米数在完成测量后取整。',
        sources=[
            dict(title='Natural Earth · 1:1000 万陆地轮廓与主要岛屿',
                 url='https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/',
                 inputUrl=URL, license='Public domain', licenseUrl='https://www.naturalearthdata.com/about/terms-of-use/',
                 accessedAt='2026-12-26', inputVersion='Natural Earth Land 5.1.1',
                 processing='沿同一大陆外环截取四段岸线并裁取周边陆地作底图，岛岸不计入长度。'),
            dict(title='PROJ · 椭球面上两点之间的测地线',
                 url='https://proj.org/en/stable/geodesic.html', license='MIT (PROJ)',
                 licenseUrl='https://proj.org/en/stable/about.html', accessedAt='2026-12-26',
                 inputVersion='PROJ 9.8.1，WGS84',
                 processing='测地线正反算用于逐边截取、二分寻找落点和计算尾段直距。'),
        ], inputs={str(INPUT): DIGEST}, coasts=rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch', action='store_true')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if args.fetch and not INPUT.exists():
        with urlopen(URL, timeout=60) as response:
            raw = response.read()
        if sha256(raw).hexdigest() != DIGEST:
            raise SystemExit('Unexpected Natural Earth archive')
        INPUT.parent.mkdir(parents=True, exist_ok=True)
        INPUT.write_bytes(raw)
    if not INPUT.exists() or sha256(INPUT.read_bytes()).hexdigest() != DIGEST:
        raise SystemExit('Expected the pinned Natural Earth 5.1.1 archive. Use --fetch if missing.')
    data = build()
    if args.write:
        def compact(value):
            return json.dumps(value, ensure_ascii=False, separators=(',', ':'))

        def record(row):
            return '{\n    ' + ',\n    '.join(f'"{k}": {compact(v)}' for k, v in row.items()) + '\n  }'

        text = json.dumps({k: v for k, v in data.items() if k != 'coasts'}, ensure_ascii=False, indent=2)
        text = text[:-2] + ',\n  "coasts": [' + ', '.join(map(record, data['coasts'])) + ']\n}\n'
        OUTPUT.write_text(text, encoding='utf-8')
    if data != json.loads(OUTPUT.read_text(encoding='utf-8')):
        raise SystemExit('Measurement input is out of date')
    print(f'Checked {len(data["coasts"])} separate 200 km samples, both directions, {len(SCALES)} rulers.')


if __name__ == '__main__':
    main()
