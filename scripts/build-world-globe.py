"""Derive small reusable coastline scans from the atlas' Natural Earth land.

Run with the project's NumPy + Shapely 2 environment. --check compares the
complete result (including the search for the most land) without writing.
"""
from hashlib import sha256
from pathlib import Path
from math import cos, pi
import json
import sys

import numpy as np
import shapely as sh
from shapely.geometry import LineString, Polygon, shape

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'public/data/land.geojson'
OUTPUT = ROOT / 'src/components/reading-labs/WorldGlobeCoasts.json'
SHA = '578d334808a642121e3bbf4f4373d00acc266a02a16dd34b2aa853e54f8dd524'
STEPS = 8  # scans per degree of latitude
DEGREE = 100  # longitude units per degree
CIRCLE = DEGREE * 360
RADIUS = 6371


def coastline():
    raw = SOURCE.read_bytes()
    assert sha256(raw).hexdigest() == SHA
    pieces = sh.get_parts([shape(f['geometry']) for f in json.loads(raw)['features']])
    # The one interior ring is the landlocked Caspian Sea. Count inland water
    # within each outer coastline, including lakes not cut out of the source.
    assert sum(len(p.interiors) for p in pieces) == 1
    solids = [Polygon(p.exterior) for p in pieces]
    solid = sh.union_all(solids)
    pieces = sh.get_parts(solid)
    tree = sh.STRtree(pieces)
    rows = []
    for i in range(1 - 90 * STEPS, 90 * STEPS):
        y = i / STEPS
        line = LineString([(-180, y), (180, y)])
        intervals = []
        for g in sh.get_parts(sh.intersection(pieces[tree.query(line)], line)):
            if g.geom_type == 'LineString' and not g.is_empty:
                a, b = (int(round((x + 180) * DEGREE)) for x in g.bounds[::2])
                if a < b:
                    intervals.append((a, b))
        row = []
        for a, b in sorted(intervals):
            if row and a <= row[-1]:
                row[-1] = max(b, row[-1])
            else:
                row += [a, b]
        rows.append(row)
    assert rows[0] == [0, CIRCLE] and rows[-1] == []
    return rows


def search(rows):
    """Test every integer-centred hemisphere by integrating latitude strips.

    In a strip, the visible longitude range is a circular interval centred
    on the chosen meridian. Evaluate the cumulative land length at its two
    ends, including complete circuits to handle the date-line seam.
    """
    angles = np.arange(-90, 91)
    meridians = np.arange(360)[None, :] * DEGREE
    orientation = np.tan(np.radians(angles))
    area = np.zeros((len(angles), 360))
    total = 0
    for i, row in enumerate(rows):
        if not row:
            continue
        lat = -90 + (i + 1) / STEPS
        south = lat - .5 / STEPS if i else -90
        north = lat + .5 / STEPS if i < len(rows)-1 else 90
        weight = np.sin(np.radians(north)) - np.sin(np.radians(south))
        lefts = np.array(row[::2])
        widths = np.array(row[1::2]) - lefts
        prefix = np.cumsum(widths) - widths
        land = widths.sum()
        total += land * weight
        widths = np.append(widths, 0)
        lefts = np.append(lefts, CIRCLE)
        prefix = np.append(prefix, land)

        def covered(x):
            z = x % CIRCLE
            j = np.searchsorted(lefts, z)
            j = np.maximum(j - 1, 0)
            return (x // CIRCLE) * land + prefix[j] + np.clip(z - lefts[j], 0, widths[j])

        half = np.degrees(np.arccos(np.clip(-orientation * np.tan(np.radians(lat)), -1, 1))) * DEGREE
        whole = half >= CIRCLE / 2
        active = (half > 0) & ~whole
        area[whole, :] += weight * land
        width = half[active, None]
        area[active, :] += weight * (covered(meridians + width) - covered(meridians - width))
        if not lat:
            # At a pole, half of the equator-centred strip is visible at all longitudes.
            area[[0, -1], :] += weight * (land / 2 - (covered(meridians+CIRCLE/4)-covered(meridians-CIRCLE/4)))
    area /= CIRCLE
    assert np.max(np.abs(area + np.roll(area[::-1, :], 180, axis=1) - total / CIRCLE)) < 1e-9
    lat, lon = np.unravel_index(np.argmax(area), area.shape)
    print('Earth, north, south, maximum land %:', *(round(float(v) * 100, 4)
          for v in (total / 2 / CIRCLE, area[-1, 0], area[0, 0], area[lat, lon])))
    assert .28 < total / 2 / CIRCLE < .31 and .45 < area.max() < .50
    return {'lat': int(lat) - 90, 'lon': int(lon) - 180}


def main():
    rows = coastline()
    best = search(rows)
    print('Most land at', best)
    for lat in [-65, -60, -55, 0, 60]:
        row = rows[(lat + 90) * STEPS - 1]
        dry = sum(b - a for a, b in zip(row[::2], row[1::2]))
        size = 2 * pi * RADIUS * cos(lat*pi/180)
        print(lat, 'degrees: coastal segments', len(row)//2, 'circuit km', round(size),
              'sea km', round(size * (1 - dry/CIRCLE)))
    assert not rows[30*STEPS-1]
    result = {'sourceSha256': SHA, 'latStep': 1/STEPS, 'lonScale': DEGREE, 'radius': RADIUS,
              'best': best, 'rows': rows}
    payload = (json.dumps(result, separators=(',', ':')) + '\n').encode()
    print(OUTPUT.name, len(payload), sha256(payload).hexdigest())
    if '--check' in sys.argv:
        assert OUTPUT.read_bytes() == payload
    else:
        OUTPUT.parent.mkdir(exist_ok=True, parents=True)
        OUTPUT.write_bytes(payload)


if __name__ == '__main__':
    main()
