#!/usr/bin/env python3
"""Build the Sichuan basin population and terrain experiment.

Requires numpy, osmium, Pillow with WebP, pyproj and shapely. Reuse the
published Hu Line sample, auxiliary cities, cached Terrarium tiles and the
pinned Geofabrik snapshot from build-river-trace.py. No network access.
Run with --check to regenerate in memory and validate the shipped layers.
"""
import argparse
import hashlib
import json
from io import BytesIO
from pathlib import Path

import numpy as np
import osmium
from PIL import Image
from pyproj import Transformer
import shapely


ROOT = Path(__file__).resolve().parents[1]
POP = 'src/explore/population/sample.json'
CITIES = 'public/data/auxiliary-cities.geojson'
CHANNELS = 'public/data/river-trace/sources.json'
TILES = ['data/reading/province-relief-tiles.json', 'data/reading/explore/terrain-tiles.json']
DEM = 'src/explore/sichuan/relief.webp'
SAMPLE = 'src/explore/sichuan/sample.json'
WATER = 'public/explore-data/sichuan/rivers.json'
LOCK = 'data/reading/explore/sichuan-sources.json'
PBF = ROOT / 'data/raw/transport/china-261130.osm.pbf'
OSM_SHA = '7a064bd45f4ba95367243b13649817c6574a2090c48a6d1df44b3f40daee0a45'
CRS = '+proj=aea +lat_1=25 +lat_2=47 +lat_0=35 +lon_0=105 +datum=WGS84 +units=m +no_defs'
PROJECT = Transformer.from_crs('EPSG:4326', CRS, always_xy=True)
LEFT, TOP, W, H, KM = 219, 211, 75, 54, 12
WEST, NORTH = -3060000 + LEFT * 12000, 2376000 - TOP * 12000
TOWNS = {
    '成都': 'chengdu', '重庆': 'chongqing', '丹巴县': 'danba', '宜宾': 'yibin', '自贡': 'zigong',
    '遂宁': 'suining', '绵阳': 'mianyang', '南充': 'nanchong', '乐山': 'leshan', '广元': 'guangyuan',
    '泸州': 'luzhou', '万州': 'wanzhou', '奉节': 'fengjie', '雅安': 'yaan', '汉中': 'hanzhong',
    '阆中': 'langzhong', '内江': 'neijiang', '德阳': 'deyang'
}
RIVERS = {
    9392345: '长江', 9075912: '金沙江', 9392349: '岷江', 288614: '嘉陵江', 12030922: '大渡河',
    14575298: '青衣江', 19390409: '涪江', 12086353: '沱江', 545442: '渠江', 545488: '乌江',
    403702: '汉江', 358689: '雅砻江'
}


def read(path):
    return json.loads((ROOT / path).read_bytes())


def sha(path):
    with (ROOT / path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def publish(path, data, check):
    if not isinstance(data, bytes):
        options = dict(indent=2) if path == LOCK else dict(separators=(',', ':'))
        data = (json.dumps(data, ensure_ascii=False, allow_nan=False, **options) + '\n').encode()
    if check:
        assert (ROOT / path).read_bytes() == data, path
    else:
        (ROOT / path).parent.mkdir(exist_ok=True, parents=True)
        (ROOT / path).write_bytes(data)


def project(lon, lat):
    x, y = PROJECT.transform(lon, lat)
    return (x - WEST) / 1000, (NORTH - y) / 1000


def elevation():
    locks = read(TILES[0]) | read(TILES[1])
    y, x = np.indices((H * KM, W * KM))
    project_m = Transformer.from_crs(CRS, 'EPSG:3857', always_xy=True)
    u, v = project_m.transform(WEST + (x + .5)*1000, NORTH - (y + .5)*1000)
    m = np.pi * 6378137
    u, v = (u + m) * (16384/m) - .5, (m - v) * (16384/m) - .5
    x0, x1 = int(u.min() // 256), int((u.max() + 1) // 256)
    y0, y1 = int(v.min() // 256), int((v.max() + 1) // 256)
    used = {}
    grid = np.empty(((y1-y0+1)*256, (x1-x0+1)*256))
    for j in range(y0, y1+1):
        for i in range(x0, x1+1):
            key = f'7/{i}/{j}.png'
            tile = ROOT / 'data/raw/province-relief' / key
            if not tile.exists():
                tile = ROOT / 'data/raw/exploration-dem' / key
            used[key] = sha(tile)
            assert used[key] == locks[key], key
            with Image.open(tile) as image:
                rgb = np.asarray(image.convert('RGB'), dtype=float)
            a, b = (j-y0)*256, (i-x0)*256
            grid[a:a+256, b:b+256] = rgb[:, :, 0]*256 + rgb[:, :, 1] + rgb[:, :, 2]/256 - 32768
    u, v = u - 256*x0, v - 256*y0
    i, j = u.astype(int), v.astype(int)
    fx, fy = u - i, v - j
    a = (1 - fx)*grid[j, i] + fx*grid[j, i+1]
    b = (1 - fx)*grid[j+1, i] + fx*grid[j+1, i+1]
    z = a * (1 - fy) + b * fy
    assert np.isfinite(z).all() and 0 < z.min() and z.max() < 8000
    return z, used


def hillshade(z):
    levels = [0, 150, 350, 600, 1000, 1600, 2200, 3000, 4000, 5200, 6000, 7500]
    colors = np.array([[94,158,148], [114,176,147], [148,198,153], [191,214,154],
                       [221,224,171], [236,218,166], [225,195,152], [211,171,134],
                       [185,150,126], [176,158,153], [224,219,211], [250,250,244]])
    gy, gx = np.gradient(z, 1000)
    light = 1 + .38 * np.tanh((gx - gy) * 4.8) - .08 * np.tanh((gx*gx + gy*gy) * 10)
    rgb = np.stack([np.interp(z, levels, channel) for channel in colors.T], axis=-1)
    out = BytesIO()
    Image.fromarray(np.clip(rgb * light[:, :, None], 0, 255).astype(np.uint8)).save(
        out, format='WEBP', quality=78, method=6)
    return out.getvalue()


def towns():
    source = {f['properties']['name']: f for f in read(CITIES)['features']
              if f['properties']['country'] == 'China'}
    result = []
    for name, key in TOWNS.items():
        f = source[name]
        x, y = project(*f['geometry']['coordinates'])
        assert 0 < x < W * KM and 0 < y < H * KM
        index = int(y/KM) * W + int(x/KM)
        result.append(dict(id=key, name=name.removesuffix('县'), x=round(x, 3), y=round(y, 3),
                           cell=index, city=f['properties']['id']))
    return result


def summarize(z, scale):
    blocks = z.reshape(H * KM // scale, scale, W * KM // scale, scale)
    mean = blocks.mean(axis=(1, 3))
    span = np.ptp(blocks, axis=(1, 3))
    return np.rint(mean).astype(int).ravel(), np.rint(span).astype(int).ravel()


def grids(z):
    original = read(POP)
    assert (original['width'], original['height'], original['km']) == (476, 368, KM)
    people = np.full((476 * 368,), -1, dtype=np.int64)
    for start, *numbers in original['runs']:
        people[start:start+len(numbers)] = numbers
    for index, _ in original['partial']:
        people[index] = -1
    people = people.reshape(368, 476)[TOP:TOP+H, LEFT:LEFT+W]
    assert people.min() == 0 and people.sum() == 125042336
    y, x = np.indices((H, W))
    lon, lat = PROJECT.transform(WEST + (x+.5)*12000, NORTH - (y+.5)*12000, direction='INVERSE')
    mean, span = summarize(z, KM)
    large_mean, large_span = summarize(z, 3*KM)
    cells = np.column_stack([people.ravel(), mean, span, np.rint(lon*100).ravel(), np.rint(lat*100).ravel()])
    large = np.column_stack([large_mean, large_span])
    places = towns()
    sub = people.reshape(H//3, 3, W//3, 3).sum(axis=(1, 3)).ravel()
    assert sub.sum() == people.sum()
    for label, population, rise, km in [('small', people.ravel(), span, 12), ('large', sub, large_span, 36)]:
        dense = population >= 500*km*km
        rough = rise >= 300
        counts = np.bincount(rough*2 + dense)
        print(label, counts.tolist(), 'of', len(population))
        if km == 12:
            assert counts.tolist() == [439, 220, 3240, 151]
    for city in places[:6]:
        i = city['cell']
        big = i // (3*W) * (W//3) + i % W // 3
        print(city['name'], i, '12 km', round(people.ravel()[i]/144), span[i],
              '36 km', round(sub[big]/1296), large_span[big])
    return dict(width=W, height=H, km=KM, places=places, cells=cells.astype(int).tolist(), wide=large.tolist())


def osm(kind, keys):
    return osmium.FileProcessor(str(PBF), kind).with_filter(osmium.filter.IdFilter(list(keys)))


def waterways():
    info = read(CHANNELS)
    assert sha(PBF) == OSM_SHA and info['snapshot'] == '2026-11-30'
    relations = {}
    for relation in osm(osmium.osm.RELATION, RIVERS):
        name = relation.tags.get('name:zh') or relation.tags.get('name')
        assert name == RIVERS[relation.id]
        relations[relation.id] = [m.ref for m in relation.members if m.type == 'w' and m.role in ('', 'main_stream')]
    assert relations.keys() == RIVERS.keys()
    wayids = {ref for refs in relations.values() for ref in refs}
    ways = {w.id: [n.ref for n in w.nodes] for w in osm(osmium.osm.WAY, wayids)
            if w.tags.get('waterway') in ('river', 'stream')}
    river_nodes = {key: {n for ref in refs for n in ways.get(ref, [])} for key, refs in relations.items()}
    assert 347508839 in river_nodes[9392349] & river_nodes[9075912] & river_nodes[9392345]
    assert 347527722 in river_nodes[288614] & river_nodes[9392345]
    seen, junctions = set(), set()
    for nodes in river_nodes.values():
        junctions.update(nodes & seen)
        seen.update(nodes)
    raw = {n.id: (n.location.lon, n.location.lat) for n in osm(osmium.osm.NODE, seen)}
    xy = dict(zip(raw.keys(), np.column_stack(project(*np.array(list(raw.values())).T))))
    clip = shapely.box(0, 0, W*KM, H*KM)
    result = []
    for key, name in RIVERS.items():
        lines = []
        for ref in relations[key]:
            ns = ways.get(ref, [])
            if len(ns) < 2:
                continue
            # Never bridge a gap or simplify past a shared confluence.
            cuts = [0, *(i for i in range(1, len(ns)-1) if ns[i] in junctions), len(ns)-1]
            for i, j in zip(cuts, cuts[1:]):
                part = shapely.LineString([xy[n] for n in ns[i:j+1]]).intersection(clip)
                for segment in shapely.get_parts(part):
                    if segment.geom_type != 'LineString' or segment.is_empty:
                        continue
                    points = np.rint(shapely.get_coordinates(segment.simplify(.35)) * 100).astype(int)
                    lines.append(points.ravel().tolist())
        assert lines, name
        result.append(dict(id=key, name=name, lines=lines))
    print(len(result), 'river relations,', sum(len(line)//2 for row in result for line in row['lines']), 'points')
    return dict(attribution=info['attribution'], copyright=info['copyrightUrl'], snapshot=info['snapshot'],
                license=info['license'], licenseUrl=info['licenseUrl'], projection=CRS,
                west=WEST, north=NORTH, units='相对左上角向东、向南的坐标对，每单位 10 米。id 是 OSM 关系编号。', rivers=result)


def main(check):
    inputs = {file: sha(file) for file in [POP, CITIES, CHANNELS, *TILES]}
    z, tiles = elevation()
    publish(SAMPLE, grids(z), check)
    publish(DEM, hillshade(z), check)
    rivers = waterways()
    publish(WATER, rivers, check)
    outputs = {file: sha(file) for file in [SAMPLE, DEM, WATER]}
    sources = [
        dict(title='Mapzen / Tilezen · 地表高程（USGS 等）', url='https://registry.opendata.aws/terrain-tiles/',
             license='各高程来源分别署名', licenseUrl='https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
             processing='Terrarium 第 7 级高程重投影到等积格网，以 1 千米间距双线性采样。按海拔设色、模拟西北来光。在两种尺度分别计算样点均值和最大高差。'),
        dict(title='European Commission, Joint Research Centre (JRC) · Schiavina, Freire & MacManus, GHS-POP R2023A · 2020',
             url='https://human-settlement.emergency.copernicus.eu/ghs_pop2023.php', license='CC BY 4.0',
             licenseUrl='https://creativecommons.org/licenses/by/4.0/',
             processing='取自本站胡焕庸线作品。以 30 角秒原始像元中心分配人口，聚合为 12 千米方格，人数逐格取整。大格人口为所含 9 格之和。'),
        dict(title='Natural Earth · 城市代表点', url='https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/',
             license='Public domain', processing='沿用本站城市辅助图层，仅标注图内 18 处聚落的代表点。'),
        dict(title=rivers['attribution'] + ' · 长江及周边水系', url=rivers['copyright'], license=rivers['license'],
             licenseUrl=rivers['licenseUrl'],
             processing='采用本站 Geofabrik 中国 2026 年 11 月 30 日快照。提取 12 个 waterway 关系中角色为 main_stream 或空、标注为 river 或 stream 的折线。保留共用汇流点与缺口，重投影、裁切后以 350 米容差简化，平面坐标取整到 10 米。')
    ]
    publish(LOCK, dict(inputs=inputs, outputs=outputs, sources=sources, tiles=tiles, osmSha256=OSM_SHA,
                       projection=CRS, west=WEST, north=NORTH, cells='人口、平均高程、最大高差、格心经度和纬度的百分之一度整数。',
                       wide='36 千米格的平均高程和最大高差。高程统计取整到米。'), check)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    main(parser.parse_args().check)
