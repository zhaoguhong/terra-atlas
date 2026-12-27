"""Build the Sichuan–Tibet section from the fixed sites and Copernicus DEM.

Run from the repository root with NumPy, Rasterio, Shapely 2, pyproj and Pillow.
--fetch downloads missing DEM tiles, --check only verifies cached inputs and outputs.
"""
import argparse
import hashlib
from io import BytesIO
import json
import math
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image
from pyproj import Geod
import rasterio
from shapely.geometry import LineString, shape

META = Path('data/reading/explore/sichuan-tibet.json')
ROUTE = Path('src/data/route-examples.json')
CITIES = Path('public/data/auxiliary-cities.geojson')
RIVERS = Path('public/data/rivers.geojson')
BASE = Path('src/components/reading-labs')
OUTPUT = BASE / 'SichuanTibetData.json'
RELIEF = BASE / 'SichuanTibetRelief.webp'
SOURCE = 'https://copernicus-dem-90m.s3.amazonaws.com/'
CACHE = Path('data/raw/sichuan-tibet')
FIXTURES = Path('data/raw/route-audit')
GRID = 1200
SPHERE = Geod(a=6371008.8, f=0)
STOPS = [('chengdu', '成都'), ('kangding', '康定'), ('litang', '理塘'),
         ('zhubalong', '竹巴龙'), ('bomi', '波密'), ('lhasa', '拉萨')]
CROSSINGS = {'river-dadu': '大渡河', 'river-yalong': '雅砻江', 'river-yangtze': '金沙江',
             'river-mekong-40': '澜沧江', 'river-nu': '怒江'}


def read(path):
    return json.loads(path.read_bytes())


def sha(blob):
    return hashlib.sha256(blob).hexdigest()


def line():
    city, = [f for f in read(CITIES)['features'] if f['properties']['id'] == 'city-ne-1159151533']
    assert city['properties']['name'] == '成都' and city['properties']['country'] == 'China'
    points = [city['geometry']['coordinates']] + [x['coordinate'] for x in read(ROUTE)['chuanzang']]
    assert len(points) == len(STOPS)
    stops, distances, coords = [], [0.], [points[0]]
    for i, ((key, name), end) in enumerate(zip(STOPS, points)):
        if i:
            start = points[i-1]
            length = SPHERE.inv(*start, *end)[2]/1000
            count = round(length*10)
            coords.extend(SPHERE.npts(*start, *end, count-1) + [end])
            distances.extend(distances[-1] + np.arange(1, count+1)*length/count)
        stops.append(dict(id=key, name=name, point=end, index=len(coords)-1, km=round(distances[-1], 6)))
    points = np.array(coords)
    assert np.all(np.diff(points[:, 0]) < 0)
    return stops, points, np.array(distances)


def sample(points, fetch):
    # Copernicus COG shares degree lines with its neighbours. The tiles on
    # the south and east own the adjacent grid points on these lines.
    x, y = points.T
    tx, ty = np.floor(x+.5/GRID), np.ceil(y-.5/GRID)-1
    heights = np.full(x.shape, np.nan)
    relief = np.full((300, 2100), np.nan)
    hashes = {}
    for lat in range(29, 31):
        for lon in range(91, 105):
            key = f'Copernicus_DSM_COG_30_N{lat:02}_00_E{lon:03}_00_DEM'
            name = key+'.tif'
            path = FIXTURES / name
            if not path.exists():
                path = CACHE / name
            if fetch and not path.exists():
                path.parent.mkdir(parents=True, exist_ok=True)
                with urlopen(SOURCE+key+'/'+name, timeout=100) as response:
                    raw = response.read()
                # Validate the response before putting it in the offline cache.
                with rasterio.MemoryFile(raw) as f, f.open() as src:
                    assert src.shape == (GRID, GRID)
                path.write_bytes(raw)
            hashes[key] = sha(path.read_bytes())
            with rasterio.open(path) as src:
                assert src.shape == (GRID, GRID) and src.crs.to_epsg() == 4326
                transform = rasterio.Affine(1/GRID, 0, lon-.5/GRID, 0, -1/GRID, lat+1+.5/GRID)
                assert src.transform.almost_equals(transform, precision=1e-10)
                values = src.read(1, masked=True)
                assert not np.ma.getmaskarray(values).any()
                assert np.isfinite(values.data).all()
                ids = (tx == lon) & (ty == lat)
                cols, rows = (~src.transform) * (x[ids], y[ids])
                assert np.all((cols >= 0) & (cols < GRID) & (rows >= 0) & (rows < GRID))
                heights[ids] = values.data[rows.astype(int), cols.astype(int)]
                top, left = (30-lat)*150, (lon-91)*150
                relief[top:top+150, left:left+150] = values.data.reshape(150, 8, 150, 8).mean(axis=(1, 3))
    assert np.isfinite(relief).all() and np.isfinite(heights).all()
    return np.rint(heights).astype(int), relief, hashes


def draw(z):
    # A small hypsometric reference map. No hillshade values are used to
    # estimate elevations on the profile.
    dy = 6371008.8*math.radians(1/150)
    dx = dy*math.cos(math.radians(30))
    gy, gx = np.gradient(z*1.6, dy, dx)
    light = ((gx+gy)*.5+math.sqrt(.5))/np.sqrt(1+gx**2+gy**2)
    colors = [(0, [32,94,78]), (1100, [96,150,114]), (2000, [162,185,124]),
              (3000, [204,190,135]), (4000, [183,141,101]), (5000, [199,171,155]),
              (5800, [226,223,216]), (6800, [251,251,244])]
    cuts, rgb = zip(*colors)
    paint = np.stack([np.interp(z, cuts, values) for values in zip(*rgb)], axis=2)
    paint = np.clip(paint*(.54+.66*light[:, :, None]), 0, 255)
    image = Image.fromarray(np.rint(paint).astype('uint8'))
    out = BytesIO()
    image.resize((2100, 346), Image.Resampling.BILINEAR).save(out, 'WEBP', quality=78, method=6)
    return out.getvalue()


def anchors(points, distances, heights):
    track = LineString(points)
    col = -points[:, 0]
    rivers = []
    for f in read(RIVERS)['features']:
        key = f['properties']['id']
        if key not in CROSSINGS:
            continue
        cross = track.intersection(shape(f['geometry']))
        assert cross.geom_type == 'Point' and not cross.is_empty
        i = np.searchsorted(col, -cross.x)
        t = np.interp(-cross.x, col[i-1:i+1], distances[i-1:i+1])
        a, b = np.searchsorted(distances, [t-2, t+2])
        low = int(a+np.argmin(heights[a:b]))
        rivers.append(dict(name=CROSSINGS[key], river=key, at=round(float(t), 4), index=low))
    assert len(rivers) == len(CROSSINGS)
    return sorted(rivers, key=lambda s:s['index'])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    group = cli.add_mutually_exclusive_group()
    group.add_argument('--fetch', action='store_true')
    group.add_argument('--check', action='store_true')
    args = cli.parse_args()
    meta = read(META)
    inputs = {str(path):sha(path.read_bytes()) for path in [ROUTE, CITIES, RIVERS]}
    stops, points, distances = line()
    heights, relief, tiles = sample(points, args.fetch)
    for key, value in [('inputs', inputs), ('tiles', tiles)]:
        if key in meta and meta[key] != value:
            raise ValueError('Review changed '+key+': '+str([k for k,v in value.items() if meta[key].get(k) != v]))
    rivers = anchors(points, distances, heights)
    assert next(r for r in rivers if r['name']=='金沙江')['index'] == stops[3]['index']
    # The two extrema refer to the entire Bomi-to-Lhasa segment. Neither
    # identifies a named summit, river surface, road or pass.
    start = stops[-2]['index']
    peaks = heights[start:]
    bend = dict(low=int(start+np.argmin(peaks)), high=int(start+np.argmax(peaks)))
    route = dict(stops=stops, rivers=rivers, bend=bend, heights=heights.tolist())
    packed = (json.dumps(route, ensure_ascii=False, separators=(',', ':'), allow_nan=False)+'\n').encode()
    products = {OUTPUT:packed, RELIEF:draw(relief)}
    updated = dict(meta, inputs=inputs, tiles=tiles, outputs={str(p):sha(v) for p,v in products.items()})
    if args.check:
        if updated != meta or any(path.read_bytes() != content for path, content in products.items()):
            raise ValueError('Stale Sichuan–Tibet section or shaded relief')
    else:
        for path, content in products.items():
            path.write_bytes(content)
        META.write_text(json.dumps(updated, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
    print('Checked', len(heights), 'samples,', len(tiles), 'tiles,', len(rivers), 'valleys.')
    print('Distances and indices:', [(p['name'],p['index'],p['km']) for p in stops])
    print(rivers, bend)


if __name__ == '__main__':
    main()
