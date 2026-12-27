"""Rebuild the three parallel profiles and their common shaded relief map.

Run from the repository root after preparing the existing climate, learning,
province-relief and story-relief caches. Requires NumPy, SciPy, Rasterio,
Shapely 2 and Pillow with WebP. No live map requests or new downloads.
"""
from hashlib import sha256
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageDraw
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely import get_parts
from shapely.geometry import LineString, box, shape

OUTPUT = Path('public/explore-data/transect')
LOCK = Path('data/reading/explore/transect-sources.json')
TILES = Path('data/reading/explore/terrain-tiles.json')
CLIMATE = Path('data/raw/learning/climate_data_0p5.zip')
CLIMATE_HASH = '40e957d5085bb21ffdb3cbcda1f0fca4c75e2981a6a98ae48ea9fefc72e31c71'
WEST, EAST, SOUTH, NORTH = 90, 123, 27.4, 34.6
WIDTH, HEIGHT = 2970, 756
WINDOW = box(WEST, SOUTH, EAST, NORTH)
ZOOM = 7
LONGITUDES = np.arange(WEST * 100, EAST * 100 + 1) / 100
STREAMS = {
    'river-yangtze': '长江', 'river-brahmaputra': '雅鲁藏布江',
    'river-salween-134': '怒江', 'river-nu': '怒江', 'river-mekong-40': '澜沧江',
    'river-yalong': '雅砻江', 'river-dadu': '大渡河', 'river-min-367': '岷江',
    'river-tuo': '沱江', 'river-jialing': '嘉陵江', 'river-han-270': '汉江',
    'river-fuchun': '富春江', 'river-huai': '淮河',
}
CITY_NAMES = ['拉萨', '昌都', '成都', '重庆', '宜昌', '武汉', '南京', '上海',
              '雅安', '绵阳', '奉节', '襄阳', '荆州', '岳阳', '安庆', '合肥', '九江', '杭州', '宁波', '汉中']
INPUTS = {}
LOCKED = json.loads(LOCK.read_text(encoding='utf-8'))['inputs'] if LOCK.exists() else {}


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def read(path):
    name = str(path)
    INPUTS[name] = digest(Path(path))
    if name in LOCKED and LOCKED[name] != INPUTS[name]:
        raise ValueError(f'Atlas input has changed: {path}. Review before updating its lock.')
    return json.loads(Path(path).read_text(encoding='utf-8'))


def save(path, value, pretty=False):
    options = {'indent': 2} if pretty else {'separators': (',', ':')}
    path.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, **options) + '\n', encoding='utf-8')


def geo(name):
    return read('public/data/' + name + '.geojson')['features']


def parts(geometry, kind):
    return [part for part in get_parts(geometry) if part.geom_type == kind and not part.is_empty]


def extract(name, keep):
    selected = []
    for row in geo(name):
        if not keep(row):
            continue
        geometry = shape(row['geometry'])
        if geometry.intersects(WINDOW):
            selected.append((row, geometry.intersection(WINDOW)))
    return selected


def world(lon, lat):
    pixels = 256 * 2 ** ZOOM
    return ((lon + 180) * pixels / 360,
            (.5 - np.arcsinh(np.tan(np.radians(lat))) / (2 * np.pi)) * pixels)


def mosaic():
    locks = read(TILES)
    used = []
    left, top = world(WEST, NORTH)
    right, bottom = world(EAST, SOUTH)
    x0, y0 = math.floor((left - 1) / 256), math.floor((top - 1) / 256)
    rows = []
    for y in range(y0, math.floor((bottom + 1) / 256) + 1):
        row = []
        for x in range(x0, math.floor((right + 1) / 256) + 1):
            key = f'{ZOOM}/{x}/{y}.png'
            path = Path('data/raw/province-relief') / key
            if not path.exists():
                path = Path('data/raw/exploration-dem') / key
            if digest(path) != locks[key]:
                raise ValueError(f'Unexpected terrain tile: {key}')
            used.append(key)
            with Image.open(path) as image:
                rgb = np.asarray(image, dtype=np.float32)
                row.append(rgb[:, :, 0] * 256 + rgb[:, :, 1] + rgb[:, :, 2] / 256 - 32768)
        rows.append(np.hstack(row))
    heights = np.vstack(rows)

    def sample(lon, lat):
        x, y = world(lon, lat)
        u, v = np.broadcast_arrays(x - x0 * 256 - .5, y - y0 * 256 - .5)
        assert u.min() >= 0 and u.max() < heights.shape[1] - 1
        assert v.min() >= 0 and v.max() < heights.shape[0] - 1
        return map_coordinates(heights, [v, u], order=1)

    return sample, used


def draw_relief(elevation, land, lakes, rivers):
    x = WEST + (np.arange(WIDTH) + .5) * (EAST - WEST) / WIDTH
    y = NORTH - (np.arange(HEIGHT) + .5) * (NORTH - SOUTH) / HEIGHT
    h = elevation(x[None, :], y[:, None])
    transform = from_bounds(WEST, SOUTH, EAST, NORTH, WIDTH, HEIGHT)
    water = rasterize([(geom, 0) for geom in land] + [(g, 2) for _, g in lakes],
                      (HEIGHT, WIDTH), transform=transform, fill=1, dtype='uint8')
    dry = np.maximum(h, 0)
    # Separate hypsometric colours from directional illumination. The map,
    # profile and crosshair share the same linear longitude axis.
    stops = [(0, '76a788'), (120, '9db883'), (400, 'c2c886'), (750, 'dabf84'),
             (1400, 'b89462'), (2400, 'ac7857'), (3200, 'b28269'),
             (4100, 'c4a187'), (4850, 'd9c4aa'), (5450, 'f5efdd'), (6300, 'fcfbf9')]
    palette = np.asarray([list(bytes.fromhex(tint)) for _, tint in stops])
    rgb = np.stack([np.interp(dry, [s[0] for s in stops], c) for c in palette.T], axis=2)
    blurred = gaussian_filter(dry, .8)
    gy, gx = np.gradient(blurred)
    gx *= .006
    gy *= .006
    light = (.72 + .48 * gx + .54 * gy) / np.sqrt(1 + gx * gx + gy * gy)
    local = np.clip((dry - gaussian_filter(dry, 7)) / 2000, -.16, .16)
    intensity = np.clip((light - .72) * .84 + local, -.70, .42)[:, :, None]
    rgb += np.where(intensity > 0, intensity * (255 - rgb), intensity * (rgb - [8, 36, 44]))
    rgb[water == 1] = [46, 112, 144]
    rgb[water == 2] = [45, 139, 168]
    base = Image.fromarray(np.uint8(np.clip(rgb, 0, 255)))
    lines = Image.new('RGBA', (WIDTH * 2, HEIGHT * 2))
    pen = ImageDraw.Draw(lines)
    for rim in [True, False]:
        for row, geom in rivers:
            size = 7 if row['id'] == 'river-yangtze' else 4
            for piece in parts(geom, 'LineString'):
                points = [((lon - WEST) / (EAST - WEST) * WIDTH * 2,
                           (NORTH - lat) / (NORTH - SOUTH) * HEIGHT * 2) for lon, lat in piece.coords]
                pen.line(points, fill=(19, 77, 106, 232) if rim else (128, 227, 243, 255),
                         width=size + 3 if rim else size, joint='curve')
    overlay = lines.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    base.paste(overlay, mask=overlay)
    base.save(OUTPUT / 'relief.webp', quality=86, method=6)


def climate():
    if digest(CLIMATE) != CLIMATE_HASH:
        raise ValueError('Unexpected Beck V3 climate archive')
    with TemporaryDirectory() as tmp, ZipFile(CLIMATE) as archive:
        path = archive.extract('1991_2020/ensemble_mean_0p5.nc', tmp)
        arrays = []
        for var in ['air_temperature', 'precipitation']:
            with rasterio.open(f'netcdf:"{path}":{var}') as source:
                assert source.count == 12 and source.transform == rasterio.Affine(.5, 0, -180, 0, -.5, 90)
                assert source.tags()['NETCDF_DIM_time_VALUES'] == '{1,2,3,4,5,6,7,8,9,10,11,12}'
                arrays.append(source.read().astype(float))
    t, rain = arrays
    pop = read('public/data/learning-population.json')
    classes = read('public/data/climate-grid.json')
    for grid in [pop, classes]:
        assert (grid['width'], grid['height'], grid['west'], grid['north'], grid['resolutionDegrees']) == (720, 360, -180, 90, .5)
    assert classes['period'] == '1991–2020' and classes['version'] == 'V3' and pop['year'] == 2020

    def band(lat):
        # At an exact grid edge follow the same rule as the atlas probe:
        # use the cell to the south and east. Never interpolate between cells.
        i = (90 - lat) * 2
        result = []
        for j in range((WEST + 180) * 2, (EAST + 180) * 2):
            valid = np.all((-80 < t[:, i, j]) & (t[:, i, j] < 60) & (rain[:, i, j] >= 0))
            result.append({
                'jan': round(t[0, i, j], 1) if valid else None,
                'jul': round(t[6, i, j], 1) if valid else None,
                'rain': round(rain[:, i, j].sum()) if valid else None,
                'population': pop['values'][i][j],
                'climate': classes['data'][i * 720 + j] or None,
            })
        return result

    return band


def sections(geometry, name):
    return [{'start': round(g.bounds[0], 5), 'end': round(g.bounds[2], 5), 'name': name}
            for g in parts(geometry, 'LineString') if g.length > .00001]


def section(lat, elevation, band, land, lakes, rivers, provinces):
    line = LineString([(WEST, lat), (EAST, lat)])
    sea = line
    for geom in land:
        sea = sea.difference(geom)
    waters = sections(sea, '东海' if lat == 31 else '沿海水域')
    for item, geom in lakes:
        waters.extend(sections(line.intersection(geom), item['properties'].get('name') or '湖面'))
    areas = []
    for item, geom in provinces:
        areas.extend(sections(line.intersection(geom), item['properties']['name']))
    crossings = []
    for item, geom in rivers:
        for p in parts(line.intersection(geom), 'Point'):
            name = STREAMS[item['id']]
            if name == '长江' and p.x < 101:
                name = '金沙江'
            elif name == '长江' and item['properties'].get('to') == 'estuary':
                name = '长江口'
            crossings.append({'lon': round(p.x, 5), 'name': name, 'id': item['id']})
    profile = elevation(LONGITUDES, lat)
    heights = []
    for lon, z in zip(LONGITUDES, profile):
        wet = any(w['start'] <= lon <= w['end'] for w in waters)
        heights.append(None if wet or z < 0 else round(float(z)))
    # WGS84 radius of the parallel, not the shorter geodesic between endpoints.
    phi = math.radians(lat)
    f = 1 / 298.257223563
    radius = 6378137 * math.cos(phi) / math.sqrt(1 - f * (2 - f) * math.sin(phi) ** 2)
    return {
        'lat': lat, 'kmPerDegree': round(radius * math.pi / 180000, 8),
        'heights': heights, 'cells': band(lat),
        'water': sorted(waters, key=lambda w: w['start']),
        'regions': sorted(areas, key=lambda w: w['start']),
        'rivers': sorted(crossings, key=lambda p: p['lon']),
    }


def main():
    OUTPUT.mkdir(exist_ok=True, parents=True)
    elevation, used = mosaic()
    land = [geom for _, geom in extract('land', lambda _: True)]
    lakes = extract('lakes', lambda _: True)
    # The atlas Natural Earth Yangtze line ends at 119.61° E. Use the
    # continuous OSM main-channel and Han routes, including the chosen
    # outlet at the estuary. Do not bridge gaps in the remaining rivers.
    rivers = extract('rivers', lambda f: f['id'] in STREAMS and f['id'] not in ('river-yangtze', 'river-han-270'))
    routes = read('public/explore-data/yangtze/reaches.geojson')
    waterways = read('public/explore-data/yangtze/sources.json')
    for feature in routes['features']:
        branch = feature['properties']['branch']
        feature['id'] = {'main': 'river-yangtze', 'han': 'river-han-270'}[branch]
        geom = shape(feature['geometry']).intersection(WINDOW)
        if not geom.is_empty:
            rivers.append((feature, geom))
    provinces = extract('learning-provinces', lambda _: True)
    places = {f['properties']['name']: f['geometry']['coordinates'] for f in geo('auxiliary-cities')
              if f['properties']['name'] in CITY_NAMES}
    assert all(name in places and WEST < places[name][0] < EAST and SOUTH < places[name][1] < NORTH for name in CITY_NAMES)
    draw_relief(elevation, land, lakes, rivers)
    band = climate()
    lines = [section(lat, elevation, band, land, lakes, rivers, provinces) for lat in [30, 31, 32]]
    for line in lines:
        assert len(line['heights']) == 3301 and len(line['cells']) == 66
        assert line['heights'][0] > 4000 and line['heights'][-1] is None
        assert any(h['name'] == '长江' for h in line['rivers'])
    assert lines[1]['heights'][10187 - 9000] == 1988
    assert lines[1]['heights'][12020 - 9000] is None
    assert lines[1]['heights'][11612 - 9000] > lines[2]['heights'][11612 - 9000] + 1200
    assert len([r for r in lines[1]['rivers'] if r['name'] == '长江' and 110.61 < r['lon'] < 110.68]) == 3
    gorge = next(geom for item, geom in rivers if item['properties'].get('from') == 'wuxia')
    bend = gorge.intersection(box(110.54, 30.95, 110.75, 31.05))
    assert bend.geom_type == 'LineString'
    save(OUTPUT / 'samples.json', {
        'extent': [WEST, SOUTH, EAST, NORTH], 'spacing': .01, 'lines': lines,
        'bend': [[round(x, 5), round(y, 5)] for x, y in bend.coords],
        'cities': [{'name': name, 'lon': places[name][0], 'lat': places[name][1]} for name in CITY_NAMES],
    })
    sources = [
        {'title': 'Mapzen / Tilezen · Terrarium 高程瓦片', 'url': 'https://registry.opendata.aws/terrain-tiles/',
         'license': '各原始高程源分别署名，详见 Tilezen 说明',
         'licenseUrl': 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
         'processing': '第 7 级地形。按瓦片像元中心做双线性取样，东西向间隔 0.01°。由同一高程分层设色、模拟西北光照。海、湖和低于零米的样点在剖面中留空。'},
        {'title': 'OpenStreetMap · 长江干流与汉江观察线', 'url': waterways['copyrightUrl'],
         'license': waterways['license'], 'licenseUrl': waterways['licenseUrl'],
         'attribution': waterways['attribution'], 'input': waterways['input'],
         'processing': '按本站长江作品的 OSM 河道观察线裁剪并计算纬线交点。长江口沿其中一条出海水道。源数据与处理见长江作品。'},
        {'title': 'Natural Earth · 其他河流线', 'url': 'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/',
         'license': 'Public domain', 'processing': '1∶1000 万河流按真实 ID 选取并裁剪，保留原有分段，计算概化中心线与各纬线的交点。'},
        {'title': 'Natural Earth · 陆地轮廓', 'url': 'https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/',
         'license': 'Public domain', 'processing': '1∶5000 万陆地轮廓区分海陆。'},
        {'title': 'Natural Earth · 湖泊', 'url': 'https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/',
         'license': 'Public domain', 'processing': '1∶1000 万湖泊轮廓标示湖面。'},
        {'title': 'Natural Earth · 城市', 'url': 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/',
         'license': 'Public domain', 'processing': '沿用本站审核后的城市名和城市定位点。'},
        {'title': 'Natural Earth · 省级概化范围', 'url': 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/',
         'license': 'Public domain', 'processing': '沿用本站省级学习范围，给出剖面所经省区参考名称。'},
        {'title': 'Beck 等（2023）· 全球月气候数据 V3', 'url': 'https://www.nature.com/articles/s41597-023-02549-6',
         'license': 'CC BY 4.0', 'licenseUrl': 'https://creativecommons.org/licenses/by/4.0/',
         'processing': '1991–2020 年 0.5° 一月、七月均温、十二个月降水量之和及同版本气候分类。格网边界取南侧、东侧格。'},
        {'title': '欧盟联合研究中心 · GHS-POP R2023A', 'url': 'https://human-settlement.emergency.copernicus.eu/ghs_pop2023.php',
         'license': 'CC BY 4.0', 'licenseUrl': 'https://creativecommons.org/licenses/by/4.0/',
         'attribution': 'European Commission, Joint Research Centre (JRC), GHS-POP R2023A, 2020. Schiavina, Freire & MacManus.',
         'processing': '从本站 2020 年居住人口估计提取相同的 0.5° 格网人口密度，分母为完整格网面积。'},
    ]
    outputs = {str(path): digest(path) for path in (OUTPUT / 'samples.json', OUTPUT / 'relief.webp')}
    save(LOCK, {'inputs': INPUTS, 'tileKeys': sorted(used), 'beckArchiveSha256': CLIMATE_HASH,
                'outputs': outputs, 'sources': sources}, pretty=True)
    print('Verified', len(used), 'terrain tiles and three 3301-sample profiles')
    for name in outputs:
        print(name, Path(name).stat().st_size)


if __name__ == '__main__':
    main()
