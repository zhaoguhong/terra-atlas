#!/usr/bin/env python3
"""Four matched urban terrain / built surface windows for the article.

Requires numpy, rasterio with HTTPS, pyproj, osmium and shapely.
Use the pinned China PBF from the river trace. Fetch only the needed
windows from JRC's cloud-optimised TIFF and Copernicus GLO-90 tiles. The --check
mode verifies cached inputs and public outputs without network access.
"""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import osmium
from pyproj import Transformer
import rasterio
import shapely

ROOT = Path(__file__).resolve().parents[1]
LOCK = 'data/reading/explore/city-shape.json'
CITIES = 'public/data/auxiliary-cities.geojson'
WATER = 'public/data/river-trace/sources.json'
PBF = ROOT / 'data/raw/transport/china-261130.osm.pbf'
OUTPUT = 'public/explore-data/city-shape/'
GHS = ('https://jrc-ghsl.s3.eu-central-1.amazonaws.com/ghs-built-s/r2023a/54009/100m/2020/'
       'GHS_BUILT_S_E2020_GLOBE_R2023A_54009_100_V1_0.tif')
TERRAIN = 'https://copernicus-dem-90m.s3.amazonaws.com/'
PAIRS = {'guangdong': ['韶关', '广州'], 'west': ['兰州', '成都']}
SIDE, CELL, HALF = 160, 250, 20000
RIVERS = {
    '韶关': [48998943, 49001591, 156345396, 652042223, 652042224, 652042225, 895512679,
           48998945, 343834221, 1257225430, 1257225431, 343833488, 652042228,
           780728664, 780728665, 1037422375, 1037422376, 1430442983],
    '广州': [51813969, 51813972, 51813974, 51813977, 51813982, 502201281, 519354959,
           520102739, 929113413, 935166800, 935166804, 975966868, 1389745674,
           1446322973, 1446322976, 1576450794, 398846061, 398851741, 1381683991,
           1579802420, 398889870, 398889871, 51813976, 398838941, 363546261,
           54519951, 78390473, 670368023, 379746376, 396762415, 398846062],
    '兰州': [166825103, 271406693, 406507282, 406507283, 409594048, 409594049,
           412348675, 871132844, 871132845, 880975863, 880975864],
    '成都': [37132222, 37628729, 37635190, 650109808, 1056587193, 227345202,
           678099908, 678102034, 705960043, 1365526373, 1365526374, 42452538,
           137386121, 137386899, 673295843, 678857507, 37634585, 682710210, 972819828, 1365526384],
}


def read(file):
    return json.loads((ROOT / file).read_bytes())


def sha(file):
    with (ROOT / file).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def publish(file, data, check):
    if not isinstance(data, bytes):
        style = dict(indent=2) if file == LOCK else dict(separators=(',', ':'))
        data = (json.dumps(data, ensure_ascii=False, allow_nan=False, **style) + '\n').encode()
    if check:
        assert (ROOT / file).read_bytes() == data, file
    else:
        (ROOT / file).parent.mkdir(parents=True, exist_ok=True)
        (ROOT / file).write_bytes(data)


def projection(lon, lat):
    return f'+proj=laea +lat_0={lat} +lon_0={lon} +datum=WGS84 +units=m +no_defs'


def built_surface(city, crs, cache, check):
    project = Transformer.from_crs(crs, 'ESRI:54009', always_xy=True)
    # JRC native array: Mollweide, origin (-18041000, 9000000), 100 m square pixels.
    def indexes(x, y):
        e, n = project.transform(x, y)
        return np.floor((9000000-n)/100).astype(int), np.floor((18041000+e)/100).astype(int)
    y, x = np.indices((SIDE+1, SIDE+1))
    i, j = indexes(x*CELL-HALF, HALF-y*CELL)
    top, left = int(i.min()), int(j.min())
    dims = [left, top, int(j.max())-left+1, int(i.max())-top+1]
    path = cache / f'{city}-2020.npy'
    if not path.exists() and not check:
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='2',
                          GDAL_HTTP_TIMEOUT='45', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
            with rasterio.open('/vsicurl/'+GHS) as ds:
                assert ds.crs == rasterio.crs.CRS.from_string('ESRI:54009')
                assert ds.transform == rasterio.Affine(100, 0, -18041000, 0, -100, 9000000)
                values = ds.read(1, window=rasterio.windows.Window(*dims))
        np.save(path, values)
    src = np.load(path, allow_pickle=False)
    assert src.shape == (dims[3], dims[2]) and src.dtype == np.uint16 and src.max() <= 10000
    meta = {'window': dims, 'sha256': hashlib.sha256(src.astype('<u2').tobytes()).hexdigest()}
    # A cell in the local equal-area grid is oblique to the original grid.
    # Integrate the original fraction at 25 x 25 equal-area subcell centres.
    result = np.zeros((SIDE, SIDE))
    subs = 25
    yy, xx = np.indices((8*subs, SIDE*subs))
    for row in range(0, SIDE, 8):
        i, j = indexes((xx+.5)*CELL/subs-HALF, HALF-row*CELL-(yy+.5)*CELL/subs)
        assert i.min() >= top and j.min() >= left
        section = src[i-top, j-left].reshape(8, subs, SIDE, subs)
        result[row:row+8] = section.mean(axis=(1, 3))/10000
    return result, meta


def heights(crs, cache, check):
    # 25 equal-area subcells within each 250 m square. Nearest source point.
    sub, grid = 5, 1200
    y, x = np.indices((SIDE*sub, SIDE*sub))
    project = Transformer.from_crs(crs, 'EPSG:4326', always_xy=True)
    lon, lat = project.transform((x+.5)*CELL/sub-HALF, HALF-(y+.5)*CELL/sub)
    tx = np.floor(lon+.5/grid).astype(int)
    ty = np.ceil(lat-.5/grid).astype(int)-1
    sampled = np.full(lon.shape, np.nan)
    used = {}
    for i in np.unique(tx):
        for j in np.unique(ty):
            selected = (tx == i) & (ty == j)
            if not selected.any():
                continue
            key = f'Copernicus_DSM_COG_30_N{j:02}_00_E{i:03}_00_DEM'
            tile = cache / (key+'.tif')
            if not tile.exists() and not check:
                with urlopen(TERRAIN+key+'/'+tile.name, timeout=90) as response:
                    data = response.read()
                    assert len(data) == int(response.headers['content-length'])
                    tile.write_bytes(data)
            used[key] = sha(tile)
            with rasterio.open(tile) as ds:
                assert ds.shape == (grid, grid) and ds.crs == rasterio.crs.CRS.from_epsg(4326)
                rows, cols = rasterio.transform.rowcol(ds.transform, lon[selected], lat[selected])
                assert min(np.min(rows), np.min(cols)) >= 0 and max(np.max(rows), np.max(cols)) < grid
                vals = ds.read(1)[rows, cols]
                assert not np.any(vals == ds.nodata)
                sampled[selected] = vals
    # Guangzhou has a few negative samples. Keep the signed readings,
    # including the small depression near the NW edge. Do not infer water.
    assert np.isfinite(sampled).all() and -100 < sampled.min() and sampled.max() < 4000
    result = sampled.reshape(SIDE, sub, SIDE, sub).mean(axis=(1, 3))
    return np.rint(result).astype(int), used


def encode(city, z, ratio):
    built = np.rint(ratio*255).astype('u1')
    out = bytearray(built.tobytes())
    # Deltas in [-127,127] fit one byte. An escape precedes a signed absolute height.
    prev = 0
    for m in z.ravel().tolist():
        if abs(m-prev) <= 127:
            out.append(127+m-prev)
        else:
            out.append(255)
            out.extend(m.to_bytes(2, 'little', signed=True))
        prev = m
    print(city, len(out), z.min(), z.max(), round(ratio.mean()*100, 2), flush=True)
    for axis in [0, 1]:
        averages = np.convolve(ratio.mean(axis=axis), np.ones(8)/8, 'valid')
        saved = np.convolve(built.mean(axis=axis)/255, np.ones(8)/8, 'valid')
        error = np.max(abs(averages-saved))*100
        assert error < .1
        print('  width 2 km', axis, np.argmax(saved), np.round(saved[::36]*100, 1), 'max error / pp', round(error, 4))
    return out


def osm(kind, keys):
    return osmium.FileProcessor(str(PBF), kind).with_filter(osmium.filter.IdFilter(list(keys)))


def water(centres):
    ref = read(WATER)
    assert ref['snapshot'] == '2026-11-30'
    wanted = {key for ways in RIVERS.values() for key in ways}
    ways = {w.id: (w.tags.get('name:zh') or w.tags.get('name'), [n.ref for n in w.nodes])
            for w in osm(osmium.osm.WAY, wanted) if w.tags.get('waterway') == 'river'}
    assert ways.keys() == wanted
    nodes = {n.id: (n.location.lon, n.location.lat)
             for n in osm(osmium.osm.NODE, {n for _, ids in ways.values() for n in ids})}
    clip = shapely.box(0, 0, 2*HALF, 2*HALF)
    items = {}
    for city, selected in RIVERS.items():
        project = Transformer.from_crs('EPSG:4326', projection(*centres[city]), always_xy=True)
        lines = []
        visited, junctions = set(), set()
        for wid in selected:
            ids = ways[wid][1]
            junctions.update(visited.intersection(ids))
            visited.update(ids)
        for wid in selected:
            name, refs = ways[wid]
            u, v = project.transform(*np.array([nodes[n] for n in refs]).T)
            points = np.column_stack([u+HALF, HALF-v])
            cuts = [0, *(k for k in range(1, len(refs)-1) if refs[k] in junctions), len(refs)-1]
            paths = []
            for i, j in zip(cuts, cuts[1:]):
                part = shapely.LineString(points[i:j+1]).intersection(clip)
                for segment in shapely.get_parts(part):
                    if segment.geom_type == 'LineString' and not segment.is_empty:
                        xy = np.rint(shapely.get_coordinates(segment.simplify(80))/10).astype(int)
                        paths.append(xy.ravel().tolist())
            if paths:
                lines.append({'way':wid, 'name':name, 'paths':paths})
        items[city] = lines
        print(city, sorted({way['name'] for way in lines}), sum(len(p)//2 for way in lines for p in way['paths']))
    return {**{key:ref[key] for key in ['attribution','snapshot','license','licenseUrl','copyrightUrl']},
            'projection':'Lambert Azimuthal Equal Area (WGS84) centred on each point in centres [lon,lat]',
            'unit':'Coordinates [x1,y1,x2,y2,...] in 10 m units east/south of top left. Each side is 40 km.',
            'centres':centres, 'rivers':items}


def main(cache, check):
    manifest = read(LOCK)
    snapshot = sha(PBF)
    assert snapshot == '7a064bd45f4ba95367243b13649817c6574a2090c48a6d1df44b3f40daee0a45'
    cache.mkdir(exist_ok=True, parents=True)
    centres = {f['properties']['name']: f['geometry']['coordinates'] for f in read(CITIES)['features']
               if f['properties']['name'] in RIVERS and f['properties']['country']=='China'}
    output, inputs, tiles, windows = {}, {file:sha(file) for file in [CITIES, WATER]}, {}, {}
    for pair, names in PAIRS.items():
        data = bytearray(b'CS01' + bytes([list(PAIRS).index(pair)]))
        for city in names:
            crs = projection(*centres[city])
            z, stamps = heights(crs, cache, check)
            tiles.update(stamps)
            fraction, meta = built_surface(city, crs, cache, check)
            windows[city] = meta
            data.extend(encode(city, z, fraction))
        output[OUTPUT+pair+'.bin'] = bytes(data)
    output[OUTPUT+'rivers.json'] = water(centres)
    for key, values in [('inputs',inputs), ('windows',windows), ('tiles',tiles)]:
        assert not manifest.get(key) or manifest[key] == values, f'Input changed: {key}'
    for path, data in output.items():
        publish(path, data, check)
    manifest.update(centres=centres, sourceTiff=GHS, windows=windows, tileRoot=TERRAIN, tiles=tiles,
                    osmSnapshot=snapshot, inputs=inputs, outputs={path:sha(path) for path in output})
    publish(LOCK, manifest, check)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--cache', type=Path, default=ROOT/'data/raw/city-shape')
    args = parser.parse_args()
    main(args.cache, args.check)
