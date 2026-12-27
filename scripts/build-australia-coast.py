#!/usr/bin/env python3
"""Rebuild the Australia coastal-distance exercise from existing atlas inputs.

Requires Python 3.10+, NumPy, SciPy, rasterio, pyproj and Shapely 2.
No network access. With --check reconstruct the entire file in memory.
"""
import argparse
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.features import geometry_window, rasterize
from scipy.spatial import cKDTree
import shapely
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
POP = 'data/raw/learning/GHS_POP_E2020_GLOBE_R2023A_4326_30ss_V1_0.tif'
COAST = 'data/raw/learning/ne_10m_admin_1_states_provinces.geojson'
CITY = 'public/data/auxiliary-cities.geojson'
CLIMATE = 'public/data/climate-grid.json'
LEGEND = 'public/data/climate-legend.json'
RAINFALL = 'data/raw/learning/climate_data_0p5.zip'
OUT = ROOT / 'data/reading/explore/australia-coast.json'
INPUTS = {
    POP: 'b6eec24c613d0787c14166214865a3e0578b419ceebbaff00e46904e6a61e708',
    COAST: '22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5',
    CITY: '374009f0ffec6388b4cda21b677d8cd2a1a1756decaafe199b4cd8e2e9136707',
    CLIMATE: '1a15b8d3ac09635e52ddb509dd0ae84fab6081f6f942a164986225039177a7ab',
    LEGEND: 'ffab4ab811dbe88a35f8afe3d6f627fd9953c7c744f3dfedf9e7a35452523079',
    RAINFALL: '40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71',
}
R = 6371.0088  # km
WIDTHS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200, 300, 500]
RADIUS = 50
CITIES = {
    '悉尼': 1159151623, '墨尔本': 1159151565, '布里斯班': 1159151169,
    '珀斯': 1159151475, '阿德莱德': 1159151165,
    '达尔文': 1159151155, '爱丽斯泉': 1159151159, '堪培拉': 1159151161,
}
N = 5  # first N points have non-overlapping geographic observation circles
PROJECT = Transformer.from_crs('EPSG:4326', f'+proj=aea +lon_0=134 +lat_0=-27 +lat_1=-18 +lat_2=-36 +R={R*1000}', always_xy=True)
PIXEL = 16
LEVELS = [1, 5, 20, 100, 500]
CC = 'https://creativecommons.org/licenses/by/4.0/'
NE = 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/'
SOURCES = [
    dict(title='欧洲委员会联合研究中心 JRC · Schiavina、Freire、MacManus 等，GHS-POP R2023A，2020 年人口',
         url='https://human-settlement.emergency.copernicus.eu/ghs_pop2023.php',
         license='CC BY 4.0', licenseUrl=CC, inputVersion=Path(POP).stem,
         processing='按原始 30 角秒像元中心归入两座主陆块、距海分带和城市观察圈，另聚合绘图。'),
    dict(title='Natural Earth · 1∶1000 万一级行政区',
         url=NE+'10m-admin-1-states-provinces/', license='Public domain',
         inputVersion='ca96624a56bd078437bca8184e78163e5039ad19',
         processing='合并澳大利亚的一级区划，去除内部界线，仅取大陆和塔斯马尼亚主岛的两条外缘。'),
    dict(title='Natural Earth · 1∶1000 万聚落代表点',
         url=NE+'10m-populated-places/', license='Public domain',
         inputVersion='ca96624a56bd078437bca8184e78163e5039ad19',
         processing='按聚落图层的要素编号选取 8 个城市代表点，前 5 个点各设半径 50 千米的观察圈。'),
    dict(title='Beck 等（2023）· Köppen–Geiger 气候分类 V3，1991–2020 年，0.5°',
         url='https://www.gloh2o.org/koppen/', license='CC BY 4.0', licenseUrl=CC,
         inputVersion='V3 / 1991_2020/koppen_geiger_0p5.tif',
         processing='显示格中心落在 B 类的格子加斜纹，缺测处留空。该图层不参与人口和面积统计。'),
    dict(title='Beck 等（2023）· 1991–2020 年月降水量集合均值，V3，0.5°',
         url='https://figshare.com/articles/dataset/High-resolution_1_km_K_ppen-Geiger_maps_for_1901_2099_based_on_constrained_CMIP6_projections/21789074',
         license='CC BY 4.0', licenseUrl=CC, inputVersion='V3 / 61012816 / 1991_2020/ensemble_mean_0p5.nc',
         processing='正文对照表选用 5 个样点。达尔文所在格缺测，取正南相邻格，其他地点用各自所在格。年量取原始 12 个月的和，各列分别四舍五入到毫米。'),
]


def load(key):
    return json.loads((ROOT/key).read_text(encoding='utf8'))


def verify():
    for path, digest in INPUTS.items():
        h = sha256()
        with (ROOT/path).open('rb') as stream:
            for chunk in iter(lambda: stream.read(1 << 20), b''):
                h.update(chunk)
        if h.hexdigest() != digest:
            raise SystemExit(f'Unexpected source {path}')


def xyz(lon, lat):
    lon, lat = np.radians(lon), np.radians(lat)
    return np.column_stack([np.cos(lat)*np.cos(lon), np.cos(lat)*np.sin(lon), np.sin(lat)])


def arc(chord):
    return 2*R*np.arcsin(chord/2)


def shoreline(polygons):
    # A normalised linear interpolation of unit vectors stays on the shorter
    # great-circle arc. Check the actual maximum sampling gap along each ring.
    samples = []
    for p in polygons:
        line = xyz(*np.array(p.exterior.coords).T)
        n = np.ceil(arc(np.linalg.norm(np.diff(line, axis=0), axis=1))/.499).astype(int)
        i = np.repeat(np.arange(len(n)), n)
        t = (np.arange(len(i)) - np.repeat(n.cumsum()-n, n))/n[i]
        v = line[i] + (line[i+1] - line[i])*t[:, None]
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        assert arc(np.linalg.norm(v-np.roll(v, 1, axis=0), axis=1)).max() <= .5
        samples.append(v)
    return cKDTree(np.vstack(samples))


def raster_bytes(grid):
    flat = grid.ravel()
    edges = np.r_[0, 1+np.flatnonzero(flat[1:] != flat[:-1]), len(flat)]
    output = bytearray()
    for i, runs in zip(edges[:-1], np.diff(edges)):
        while runs > 0:
            output.extend((min(runs, 255), flat[i]))
            runs -= 255
    return b64encode(output).decode('ascii')


def distance_bands(tree, transform, mask):
    # Distance to the nearest shore sample can change by at most the
    # distance travelled. Classify a whole square when every cell centre
    # has to be in one band. Only split patches near a band boundary.
    size = 32
    land = np.pad(mask.astype(bool), [(0, -side % size) for side in mask.shape])
    height, width = land.shape
    result = np.full((height//size, width//size), 255, dtype='uint8')
    # On a sphere, accounting for latitude only shortens an east-west arc.
    diagonal = R * np.radians(np.hypot(transform.a, transform.e))
    while True:
        valid = land.reshape(height//size, size, width//size, size).any(axis=(1,3))
        y,x = np.nonzero(valid & (result == 255))
        lon,lat = transform * ((x+.5)*size, (y+.5)*size)
        distance = arc(tree.query(xyz(lon,lat))[0])
        uncertainty = (size-1)*diagonal/2
        lower = np.searchsorted(WIDTHS, distance-uncertainty)
        fixed = lower == np.searchsorted(WIDTHS, distance+uncertainty)
        result[y[fixed],x[fixed]] = lower[fixed]
        if size == 1:
            assert fixed.all()
            return result[:mask.shape[0], :mask.shape[1]]
        size //= 2
        result = result.repeat(2, axis=0).repeat(2, axis=1)


def rainfall(loc):
    rows = []
    with TemporaryDirectory() as tmp, ZipFile(ROOT/RAINFALL) as z:
        path = z.extract('1991_2020/ensemble_mean_0p5.nc', tmp)
        with rasterio.open(f'netcdf:"{path}":precipitation') as src:
            assert src.tags()['NETCDF_DIM_time_VALUES'] == '{1,2,3,4,5,6,7,8,9,10,11,12}'
            for name in ['达尔文','悉尼','墨尔本','珀斯','爱丽斯泉']:
                point = loc[list(CITIES).index(name)]
                y, x = src.index(*point)
                def values():
                    return src.read(window=((y,y+1),(x,x+1))).ravel()
                if name == '达尔文':
                    assert (values() < 0).all()
                    y += 1
                rain = values()
                assert (rain >= 0).all()
                center = src.xy(y,x)
                rows.append(dict(name=name, center=list(center), km=round(arc(np.linalg.norm(np.diff(xyz(*np.array([point,center]).T),axis=0)))),
                                 monthly=rain.tolist(), total=float(rain.sum())))
    return rows


def generate():
    features = load(COAST)['features']
    area = shapely.union_all([shape(f['geometry']) for f in features if f['properties']['adm0_a3'] == 'AUS'])
    del features
    mainland, tasmania = sorted(area.geoms, key=lambda p: -p.area)[:2]
    polygons = [mainland, tasmania]
    assert all(p.is_valid and not p.interiors for p in polygons)
    assert mainland.contains(shapely.Point(134, -25)) and tasmania.contains(shapely.Point(147, -42))
    coast = shoreline(polygons)
    places = {f['properties']['id']: f['geometry']['coordinates'] for f in load(CITY)['features']}
    loc = np.array([places[f'city-ne-{num}'] for num in CITIES.values()])
    cities = cKDTree(xyz(*loc[:N].T))
    assert (arc(cities.query(cities.data, k=2)[0][:, 1]) > RADIUS*2).all()
    boundary = np.array(PROJECT.transform(*shapely.get_coordinates(polygons).T))/(PIXEL*1000)
    west, south = np.floor(boundary.min(axis=1)).astype(int)-1
    east, north = np.ceil(boundary.max(axis=1)).astype(int)+1
    w, h = int(east-west), int(north-south)
    def project(lon, lat):
        x, y = PROJECT.transform(lon, lat)
        return x/(PIXEL*1000)-west, north-y/(PIXEL*1000)
    xy = np.array(project(*loc.T)).T
    points = [dict(name=name, x=round(float(x), 2), y=round(float(y), 2)) for (x,y), name in zip(xy,CITIES)]
    display = np.zeros((2, h*w))
    band_area = np.zeros((len(WIDTHS)+1,h*w))
    strata = np.zeros((2, N+1, len(WIDTHS)+1))
    with rasterio.Env(GDAL_CACHEMAX=128*1024*1024), rasterio.open(ROOT/POP) as src:
        window = geometry_window(src, polygons)
        transform = src.window_transform(window)
        mask = rasterize(polygons, out_shape=(int(window.height),int(window.width)), transform=transform)
        distances = distance_bands(coast, transform, mask)
        data = src.read(1, window=window)
        assert src.crs.to_epsg() == 4326 and (transform.b, transform.d) == (0,0)
        for start in range(0, len(mask), 64):
            rows, cols = np.nonzero(mask[start:start+64])
            rows += start
            pop = data[rows, cols]
            assert np.isfinite(pop).all() and (pop >= 0).all()
            lon, lat = transform * (cols+.5, rows+.5)
            surface = R**2*np.radians(transform.a)*(np.sin(np.radians(lat-transform.e/2))-np.sin(np.radians(lat+transform.e/2)))
            coords = xyz(lon, lat)
            city_distance, city = cities.query(coords)
            band = distances[rows, cols]
            category = np.where(arc(city_distance) <= RADIUS, 1+city, 0)
            group = category*strata.shape[2]+band
            for total, values in zip(strata, [pop,surface]):
                total += np.bincount(group, weights=values, minlength=total.size).reshape(total.shape)
            x, y = project(lon, lat)
            idx = y.astype(int)*w + x.astype(int)
            for total, values in zip(display, [pop,surface]):
                total += np.bincount(idx, weights=values, minlength=h*w)
            np.add.at(band_area,(band,idx),surface)
    residents, land = display.reshape(2,h,w)
    assert np.allclose(strata.sum(axis=(1,2)), [residents.sum(),land.sum()])
    assert 23e6 < residents.sum() < 27e6 and 7.5e6 < land.sum() < 7.8e6
    assert all(1500 < a < 7900 for a in strata[1,1:].sum(axis=1))
    y,x = np.indices((h,w))
    lon,lat = PROJECT.transform((west+x+.5)*PIXEL*1000,(north-y-.5)*PIXEL*1000,direction='INVERSE')
    climate = load(CLIMATE)
    kg = np.array(climate['data']).reshape(climate['height'],climate['width'])
    level = kg[((climate['north']-lat)/climate['resolutionDegrees']).astype(int),((lon-climate['west'])/climate['resolutionDegrees']).astype(int)]
    dry = np.isin(level,[f['value'] for f in load(LEGEND) if f['family']=='B'])
    valid = (land >= .25*PIXEL**2) | (residents >= 5000)
    safe = np.maximum(land, .001)
    bands = (band_area.cumsum(axis=0) >= land.ravel()/2).argmax(axis=0).reshape(h,w)
    dots = np.searchsorted(LEVELS,residents/safe,side='right')
    grid = np.where(valid, bands + 16*dots + 128*dry, 255).astype('uint8')
    result = dict(
        year=2020, radius=RADIUS, widths=WIDTHS, cities=points, rain=rainfall(loc),
        # The first row covers both landmasses outside the five circles.
        groups=np.rint(strata.transpose(1,0,2)).astype(int).tolist(),
        picture=dict(width=w, height=h, km=PIXEL, thresholds=LEVELS, runs=raster_bytes(grid)),
        processing='按 GHS-POP 2020 原始 30 角秒像元中心，选取 Natural Earth 澳大利亚大陆和塔斯马尼亚主岛外缘以内的格子，包含内陆水面。按半径 6371.0088 千米的球面计算像元面积、城市点距离和最近海岸距离。岸线大圆弧加密至间隔不超过 500 米，取最近采样点，较这条概化线的最近距离最多多算 250 米。外缘随海湾与河口弯曲，原图的岸线概化和人口分配误差另计。groups 首行是五圈外，随后依次为前五座城市的观察圈，各行保存独立距离带人口和面积，分带右端包含在内，末带超过 500 千米。每组分别取整至人和平方千米。图面用阿尔伯斯等积投影，边长 16 千米的显示格按面积中位数确定所属距离带，密度为格内人口除以格内两块陆地的面积。保留覆盖至少四分之一或人口至少 5000 的格子，仅供显示。气候按显示格中心另取。',
        sources=[dict(s, accessedAt='2026-12-26') for s in SOURCES],inputs=INPUTS,
    )
    for n in [0,N]:
        subset = strata[:, :n+1].sum(axis=1)
        print('Outside circles' if not n else 'Mainland and Tasmania', np.round(subset.sum(axis=1),1))
        print('Population and area % by distance', np.round(100*subset.cumsum(axis=1)/subset.sum(axis=1)[:,None],2))
    return result


if __name__=='__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check',action='store_true')
    check = args.parse_args().check
    verify()
    data = generate()
    payload = (json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n').encode()
    print(len(payload),'bytes')
    if check:
        if OUT.read_bytes()!=payload:
            raise SystemExit('Rebuild australia-coast.json')
    else:
        OUT.write_bytes(payload)
