"""Render an equirectangular Natural Earth texture from the locked geographic raster.

The pole rows must exist for polar daylight. The main map's Mercator tiles end
near 85 degrees, so this asset is sampled from the source grid instead.
"""
import hashlib
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.transform import from_bounds

ROOT = Path(__file__).resolve().parents[1]
TIFF = ROOT / 'data/raw/NE1_50M_SR.zip'
LAND = ROOT / 'public/data/land.geojson'
SIZE = 2048, 1024
OUTPUT = ROOT / 'public/explore-data/terrain/globe.webp'
LOCK = ROOT / 'data/reading/explore/globe-sources.json'
SOURCE = json.loads((ROOT / 'public/terrain/source.json').read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def render():
    archive = sha(TIFF)
    land = sha(LAND)
    assert archive == 'ae930744c0cf3d10e73c292726b74c81a40490a75829f8299dec9069e5d0e934'
    assert land == '578d334808a642121e3bbf4f4373d00acc266a02a16dd34b2aa853e54f8dd524'
    width, height = SIZE
    with rasterio.open(f'zip://{TIFF}!NE1_50M_SR/NE1_50M_SR.tif') as src:
        assert src.crs.to_epsg() == 4326
        assert np.allclose(src.bounds, [-180, -90, 180, 90])
        earth = src.read(out_shape=(3, height, width), resampling=Resampling.bilinear)
    # Supersample the published land polygons to preserve fine coastal detail.
    scale = 3
    grid = from_bounds(-180, -90, 180, 90, width * scale, height * scale)
    mask = rasterize([(feature['geometry'], 1) for feature in json.loads(LAND.read_text())['features']],
                     out_shape=(height * scale, width * scale), transform=grid, dtype='uint8')
    wet = 1 - mask.reshape(height, scale, width, scale).mean(axis=(1, 3), dtype=np.float32)
    ocean = np.array([21, 85, 107], dtype=np.float32)[:, None, None]
    pixels = np.rint(earth * (1-wet) + ocean * wet).astype('uint8')
    assert wet[:6].min() == 1 and wet[-6:].max() == 0
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    with rasterio.io.MemoryFile() as out:
        with out.open(driver='WEBP', count=3, width=width, height=height, dtype='uint8', quality=84) as ds:
            ds.write(pixels)
        OUTPUT.write_bytes(out.read())
    summary = {
        'title':'Natural Earth I · 全球等经纬地形底图', 'license':'Public domain',
        'sources':[
            {'title':SOURCE['title'], 'url':SOURCE['url'], 'download':SOURCE['downloadUrl'], 'sha256':archive},
            {'title':'Natural Earth · 陆地轮廓', 'url':'https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/',
             'path':'public/data/land.geojson','sha256':land},
        ],
        'processing':'直接从 1∶5000 万地形晕渲的 EPSG:4326 原始栅格双线性采样，保留极区。以本站 Natural Earth 陆地多边形区分海陆，按 3 倍分辨率取样海岸边缘，海面设为深蓝色。颜色同时反映地表覆盖与阴影，不表示精确高程。',
        'size':list(SIZE), 'extent':[-180, -90, 180, 90], 'script':'scripts/build-globe-texture.py',
        'outputs':{'public/explore-data/terrain/globe.webp':sha(OUTPUT)}
    }
    LOCK.write_text(json.dumps(summary, ensure_ascii=False, indent=2)+'\n')
    print(OUTPUT.name, OUTPUT.stat().st_size)


if __name__ == '__main__':
    render()
