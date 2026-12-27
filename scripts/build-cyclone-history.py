"""Rebuild or check the September 2003 Isabel track.

Python 3.10+. Checks require only the standard library. Rendering the small
coastline path needs Shapely 2. Run with --download to fetch missing NHC
inputs. Revisions are not adopted until their SHA-256 locks are reviewed.
"""
import argparse
import csv
from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/cyclone-history'
SOURCE = RAW / 'hurdat2-1851-2025-092326.txt'
META = ROOT / 'data/reading/explore/cyclone-history.json'
OUTPUT = ROOT / 'src/components/reading-labs/CycloneHistoryData.json'
WINDOW = (-100, 5, -10, 55)


def rel(file):
    return file.relative_to(ROOT).as_posix()


def verify(payload, expected, file):
    if sha256(payload).hexdigest() != expected:
        raise ValueError(f'{file}: expected the locked input version')


def trajectory():
    rows = []
    with SOURCE.open(encoding='ascii', newline='') as f:
        data = csv.reader(f, skipinitialspace=True)
        header = next(r for r in data if r and r[0] == 'AL132003')
        assert header[1:3] == ['ISABEL', '58']
        for _ in range(int(header[2])):
            day, hour, flag, kind, lat, lon, wind, pressure, *radii = next(data)
            time = datetime.strptime(day + hour, '%Y%m%d%H%M')
            assert time.year == 2003 and time.month == 9 and time.minute == 0
            assert lat.endswith('N') and lon.endswith('W')
            assert radii == ['-999']*12 + ['40' if flag == 'L' else '-999']
            rows.append([time.day, time.hour, float(lat[:-1]), -float(lon[:-1]),
                         int(wind), int(pressure), kind, flag])
    return rows


def validate(rows):
    assert len(rows) == 58
    assert rows[0] == [6, 0, 13.8, -31.4, 30, 1009, 'TD', '']
    assert rows[23] == [11, 18, 21.5, -54.8, 145, 915, 'HU', '']
    assert rows[51] == [18, 17, 34.9, -76.2, 90, 957, 'HU', 'L']
    assert rows[-1] == [20, 0, 48, -81, 25, 1000, 'EX', '']
    assert [r[4] for r in rows if r[0] == 10] == [110, 110, 115, 120]
    hours = [d*24+h for d,h,*_ in rows]
    assert hours == sorted([*range(6*24,20*24+1,6), 18*24+17])
    assert [r[6] for r in rows] == ['TD']+['TS']*5+['HU']*48+['TS']+['EX']*3
    for i,(_,_,lat,lon,wind,pressure,_,flag) in enumerate(rows):
        assert 5 < lat < 55 and -100 < lon < -10
        assert 25 <= wind <= 145 and 915 <= pressure <= 1009
        assert flag == ('L' if i == 51 else '')


def coastline():
    from shapely import get_parts, union_all
    from shapely.geometry import box, shape
    bounds = box(*WINDOW)

    def clip(layer):
        features = json.loads((ROOT / 'public/data' / (layer+'.geojson')).read_bytes())['features']
        items = (shape(f['geometry']) for f in features)
        return union_all([g.intersection(bounds) for g in items if g.intersects(bounds)])

    def ring(line):
        pts = []
        for lon,lat in line.coords:
            p = (round((lon+100)*100), round((55-lat)*100))
            if not pts or p != pts[-1]:
                pts.append(p)
        if len(pts) < 4:
            return ''
        x,y = pts[0]
        tail = ' '.join(f'{u-a} {v-b}' for (a,b),(u,v) in zip(pts,pts[1:-1]))
        return f'M{x} {y}l{tail}Z'

    # All geometry comes from the atlas layers. Small islands and lakes are
    # generalized for an in-article map; landfall comes only from the L flag.
    land = clip('land').difference(clip('lakes'))
    paths = []
    for g in get_parts(land):
        if g.area < .002:
            continue
        p = g.simplify(.06)
        paths.append(ring(p.exterior)+''.join(ring(h) for h in p.interiors))
    return ''.join(sorted(paths))


def main():
    if not __debug__:
        raise RuntimeError('Run without -O to keep integrity checks enabled.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    meta = json.loads(META.read_bytes())
    for name, expected in meta['inputs'].items():
        file = ROOT / name
        if not file.exists() and file.parent == RAW and args.download:
            url = next(ref['url'] for ref in meta['sources'] if ref['url'].endswith('/'+file.name))
            with urlopen(url, timeout=60) as response:
                data = response.read()
            verify(data, expected, name)
            RAW.mkdir(exist_ok=True, parents=True)
            file.write_bytes(data)
        if file.exists() or file.parent != RAW or not args.check:
            verify(file.read_bytes(), expected, name)
    if args.check:
        payload = OUTPUT.read_bytes()
        verify(payload, meta['outputs'][rel(OUTPUT)], OUTPUT.name)
        values = json.loads(payload)
        rows = values['rows']
        assert tuple(values['bounds']) == WINDOW
        if SOURCE.exists():
            assert trajectory() == rows
    else:
        rows = trajectory()
    validate(rows)
    if not args.check:
        compact = lambda v: json.dumps(v, separators=(',', ':'), allow_nan=False)
        payload = ('{"bounds":'+compact(WINDOW)+',"coast":'+compact(coastline())+',\n"rows":[\n  '+
                   ',\n  '.join(compact(r) for r in rows)+'\n]}\n').encode()
        OUTPUT.write_bytes(payload)
        meta['outputs'] = {rel(OUTPUT): sha256(payload).hexdigest()}
        META.write_text(json.dumps(meta, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
        lock = {Path(k).name:v for k,v in meta['inputs'].items() if (ROOT/k).parent == RAW}
        (RAW / 'sha256.json').write_text(json.dumps(lock, indent=2)+'\n', encoding='utf-8')
    print('AL132003 · all 58 timestamps, positions, wind, pressure and phase records verified')


if __name__ == '__main__':
    main()
