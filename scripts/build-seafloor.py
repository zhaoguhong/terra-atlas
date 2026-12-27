"""Extract the seven east-west sections used by the ocean labs.

The raw GeoTIFF is optional for verification of the committed, compact files.
Rebuilding requires Rasterio, NumPy, Shapely 2 and the pinned NOAA raster.
"""
from pathlib import Path
import math
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'data/raw/etopo/ETOPO_2022_v1_60s_N90W180_surface.tif'
RASTER_SHA = '9d27d4b8ea8e76977e2988bca667d7c8fa68b927355feffcddd6b4875a7fd08e'
LAND = 'public/data/land.geojson'
SEAS = 'public/data/marine-reference-regions.geojson'
MANIFEST = 'data/reading/explore/ocean-profiles.json'
OUTPUT = 'src/components/reading-labs/seafloor.json'
# Cell bounds in degrees. Longitudes increase eastward. The sample is always
# taken at a cell centre, half an arc minute north and east of the given edge.
LINES = [
    ('bohai', '渤海', 38.5, 117.8, 121),
    ('yellow', '黄海', 35.25, 119.6, 126),
    ('east', '东海', 28.5, 122, 129.4),
    ('south', '南海', 18.25, 110, 120.25),
    ('taiwan', '台湾岛', 23 + 25 / 60, 117.5, 123),
    ('pacific', '西太平洋', 11.35, 139, 147),
    ('atlantic', '北大西洋', 25, -64, -26),
]


def digest(file):
    with (ROOT / file).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def load(file):
    return json.loads((ROOT / file).read_text(encoding='utf-8'))


def coastlines(source, bounds, tolerance):
    """Simplified local coastlines, still in geographic coordinates."""
    import shapely
    from shapely.geometry import box, shape
    clip = box(*bounds)
    output = []
    for feature in source:
        geom = shape(feature['geometry'])
        if not geom.intersects(clip):
            continue
        polygons = shapely.get_parts(geom.intersection(clip))
        for polygon in polygons:
            if polygon.geom_type != 'Polygon' or polygon.area < tolerance**2:
                continue
            polygon = polygon.simplify(tolerance, preserve_topology=True)
            # The land layer is an ocean outline. As in the globe, inland lakes
            # are part of the landmass for this small locator.
            xy = [[round(x, 3), round(y, 3)] for x, y in polygon.exterior.coords[:-1]]
            if len(xy) >= 3:
                output.append(xy)
    return sorted(output)


def generate():
    import numpy as np
    import rasterio
    from rasterio.windows import Window
    import shapely
    from shapely.geometry import shape
    regions = {f['properties']['name']: shape(f['geometry']) for f in load(SEAS)['features']}
    result = {}
    with rasterio.open(ROOT / SOURCE) as raster:
        assert (raster.width, raster.height) == (21600, 10800)
        assert raster.crs.to_epsg() == 9518  # WGS 84 + EGM2008 height
        assert tuple(raster.bounds) == (-180, -90, 180, 90)
        for key, name, latitude, west, east in LINES:
            n = round((east - west) * 60)
            col, row = round((west + 180) * 60), round((90 - latitude) * 60) - 1
            lon0, lat = raster.xy(row, col)
            assert abs(lon0 - west - 1/120) < 1e-8 and abs(lat - latitude - 1/120) < 1e-8
            data = raster.read(1, window=Window(col, row, n, 1), masked=True)[0]
            assert not np.ma.getmaskarray(data).any()
            if key in ('bohai', 'yellow', 'east', 'south'):
                assert shapely.contains_xy(regions[name], lon0 + np.arange(n) / 60, lat).all(), name
            heights = np.rint(data).astype(int).tolist()
            if key == 'taiwan':
                dry = [i for i, z in enumerate(heights) if z >= 0]
                assert dry == list(range(min(dry), max(dry) + 1)) and max(heights) > 2000
            else:
                assert max(heights) < 0, key
            # WGS 84 radius of the parallel, in kilometres.
            phi = math.radians(lat)
            radius = 6378.137 * math.cos(phi) / math.sqrt(1 - 0.00669437999014 * math.sin(phi)**2)
            spacing = radius * math.pi / 10800
            result[key] = dict(name=name, lat=round(lat, 7), west=round(lon0, 7),
                               stepKm=round(spacing, 7), heights=heights)
    land = load(LAND)['features']
    return dict(lines=result, coast=coastlines(land, [106, 14, 133, 42], .075),
                strait=coastlines(land, [116.5, 21, 124.2, 26], .02))


def main():
    verify = '--check' in sys.argv
    meta = load(MANIFEST)
    if verify:
        for path, sha in {**meta['inputs'], **meta['outputs']}.items():
            if path == SOURCE and not (ROOT / path).exists():
                continue
            assert digest(path) == sha, path
        if not (ROOT / SOURCE).exists():
            print('Verified committed seafloor sections. NOAA raster is not in the optional local cache.')
            return
    assert digest(SOURCE) == RASTER_SHA, 'Expected NOAA ETOPO 2022 v1 60s surface GeoTIFF'
    content = generate()
    raw = json.dumps(content, ensure_ascii=False, separators=(',', ':')) + '\n'
    if verify:
        assert load(OUTPUT) == content, 'Sections changed. Check raster, coastline inputs and GEOS version.'
    else:
        (ROOT / OUTPUT).write_text(raw, encoding='utf-8')
        meta['inputs'] = {file: digest(file) for file in [SOURCE, LAND, SEAS, 'scripts/build-seafloor.py']}
        meta['outputs'] = {OUTPUT: digest(OUTPUT)}
        (ROOT / MANIFEST).write_text(json.dumps(meta, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
    print('Checked', sum(len(row['heights']) for row in content['lines'].values()), 'elevations across seven transects.')


if __name__ == '__main__':
    main()
