"""Build the railway intermediate for the transport tiles (Python 3, osmium 4.3.2, shapely 2.2.0).

Run from the repository root: python scripts/transport/build-rail.py
Place the two dated Geofabrik PBF extracts listed in INPUTS in data/raw/transport/.
"""
import gzip
import hashlib
import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

import osmium
from shapely import LineString, MultiLineString, Point, line_merge, prepare, union_all
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / 'data/raw/transport'
PUBLIC = ROOT / 'public/data/transport'
INPUTS = [
    ('https://download.geofabrik.de/asia/china/china-261130.osm.pbf', 'e918c08b3f5520499b395dc8612cdd06'),
    ('https://download.geofabrik.de/asia/taiwan-261130.osm.pbf', '64c63f0a6d4a54e60b95d3820f20bba0'),
]
SAMPLE = {
    '京沪高铁': {
        'names': ['京沪高速铁路', '京沪高速线', '京沪高铁'],
        'from': '北京南', 'to': '上海虹桥', 'cities': ['北京', '济南', '徐州', '南京', '上海'],
        'sourceUrl': 'https://www.csrc.gov.cn/csrc/c101803/c1005307/1005307/files/%E4%BA%AC%E6%B2%AA%E9%AB%98%E9%80%9F%E9%93%81%E8%B7%AF%E8%82%A1%E4%BB%BD%E6%9C%89%E9%99%90%E5%85%AC%E5%8F%B8%E9%A6%96%E6%AC%A1%E5%85%AC%E5%BC%80%E5%8F%91%E8%A1%8C%E8%82%A1%E7%A5%A8%E6%8B%9B%E8%82%A1%E8%AF%B4%E6%98%8E%E4%B9%A6%EF%BC%88%E7%94%B3%E6%8A%A5%E7%A8%BF2019%E5%B9%B410%E6%9C%8822%E6%97%A5%E6%8A%A5%E9%80%81%EF%BC%89.pdf',
        'sourceTitle': '京沪高速铁路股份有限公司招股说明书（中国证监会）',
        'kind': 'highspeed',
    },
    '兰新高铁': {
        'names': ['兰新高速铁路', '兰新客运专线', '兰新客专线', '兰新第二双线', '兰新高铁'],
        'from': '兰州', 'to': '乌鲁木齐', 'cities': ['兰州', '西宁', '张掖', '酒泉', '哈密', '吐鲁番', '乌鲁木齐'],
        'sourceUrl': 'https://source.nra.gov.cn/ztzl/hy/gsgt/zgtl/gtxx/201602/t20160216_146056.shtml',
        'sourceTitle': '国家铁路局：中国三条重要高铁干线开通运营', 'kind': 'highspeed',
    },
    '兰新铁路': {
        'names': ['兰新铁路', '兰新线'], 'cities': ['兰州', '武威', '张掖', '酒泉', '哈密', '乌鲁木齐'],
        'sourceUrl': 'https://www.neac.gov.cn/seac/c100508/201509/1085877.shtml',
        'sourceTitle': '国家民委《1962年：历经10年兰新铁路全线贯通》', 'kind': 'rail',
    },
}
OSM_TRIAL_NAMES = {'银巴线', '银巴铁路', '雄忻高速线'}
RECENT = {
    '包西高速线': {'aliases': ['西延高铁', '西延高速铁路'], 'sourceUrl': 'https://source.nra.gov.cn/xwzx/xwxx/xwlb/202512/t20251226_350314.shtml'},
    '天蒲线': {'aliases': ['天蒲铁路', '天府新区至蒲江铁路'], 'kind': 'rail',
              'from': '天府', 'to': '朝阳湖', 'sourceUrl': 'https://www.hollysys.com.cn/news/company-news/1614'},
}
CANON = {variant: name for name, info in SAMPLE.items() for variant in info['names']}
CANON.update({'台灣高速鐵路': '台湾高铁', '臺灣高速鐵路': '台湾高铁', '台灣高鐵': '台湾高铁', '台湾高速铁路': '台湾高铁', '台湾高铁': '台湾高铁'})
EXCLUDED_USAGE = {'industrial', 'military', 'tourism', 'test'}
NO_SERVICE = {'disused', 'abandoned', 'razed', 'demolished', 'proposed', 'construction'}
UNSPECIFIC = re.compile(r'^(?:[一二三四五六七八九十0-9IVX上下左右侧東西南北正]+[道股线線]?|[上下]行[线線]?|[正支]线|联络线|专用线|铁路|铁路专用线|Railway|Main Line)$', re.I)
# Some sidings lack service=* but carry a yard-function name.
YARD_NAME = re.compile(r'(?:牵出线|安全线|存车线|机走线|装车线|停留线|出库线|入库线|机待线|油库线|救援线|整备线|卸油线|禁溜线|试车线|军专线|驼峰迂回)$')
SNAPSHOT = '2026-11-30'
INACTIVE_NAME = re.compile(r'预留|預留|在建|规划|規劃|停用|废弃|廢棄|建设中|施工中|計畫|計劃')


def active(tags):
    if any(tags.get(key, 'no') not in ('no', 'false', '0') for key in NO_SERVICE):
        return False
    if tags.get('railway') in NO_SERVICE or tags.get('operational_status') in NO_SERVICE | {'closed'}:
        return False
    if tags.get('name') in OSM_TRIAL_NAMES or INACTIVE_NAME.search(tags.get('name', '')):
        return False
    return not any(re.fullmatch(r'\d{4}(?:-\d{2}){0,2}', tags.get(key, '')) and tags[key] > SNAPSHOT
                   for key in ('opening_date', 'start_date'))


def line_name(tags):
    name = next((tags[key] for key in ('name:zh-Hans', 'name:zh', 'name') if tags.get(key)), '').strip()
    name = re.sub(r'\s*[（(](?:北向|南向|東向|西向|北上|南下|上行|下行)[)）]$', '', name)
    if name in CANON:
        return CANON[name]
    ordinary_hsr = re.fullmatch(r'([\u4e00-\u9fff]{2,4})(?:高铁|高速铁路)', name)
    return ordinary_hsr[1] + '高速线' if ordinary_hsr else name


def hsr(tags):
    speed = re.fullmatch(r'(\d+)(?:\s*km/h)?', tags.get('maxspeed', ''))
    if tags.get('railway:traffic_mode') in ('freight', 'mixed') and speed and int(speed[1]) <= 200:
        return False
    if tags.get('highspeed') == 'yes':
        return True
    if tags.get('highspeed') == 'no':
        return False
    # A train number or the presence of EMU services does not identify a high-speed line.
    return bool(speed and int(speed[1]) >= 250) or bool(re.search('高速[铁鐵][路線]|高速线|高速線|高[铁鐵]$', line_name(tags)))


def infrastructure_relations(path):
    relations = defaultdict(list)
    stream = osmium.FileProcessor(path, osmium.osm.RELATION).with_filter(osmium.filter.TagFilter(('route', 'railway')))
    for rel in stream:
        tags = dict(rel.tags)
        name = line_name(tags)
        if not name or tags.get('type') != 'route' or not active(tags) or tags.get('usage') in EXCLUDED_USAGE:
            continue
        for member in rel.members:
            if member.type == 'w' and member.role in ('', 'forward', 'backward', 'main'):
                relations[member.ref].append((rel.id, name, hsr(tags)))
    return relations


def read_tracks(path, seen, mask):
    relations = infrastructure_relations(path)
    tracks = []
    needed = set()
    stream = osmium.FileProcessor(path, osmium.osm.WAY).with_filter(osmium.filter.TagFilter(('railway', 'rail')))
    for way in stream:
        if way.id in seen:
            continue
        tags = dict(way.tags)
        if not active(tags) or tags.get('service', 'no') not in ('no', 'main') or tags.get('usage') in EXCLUDED_USAGE:
            continue
        if tags.get('preserved') == 'yes' or tags.get('area') == 'yes':
            continue
        name = line_name(tags)
        if (YARD_NAME.search(name) or tags.get('military') or tags.get('access') == 'military'):
            continue
        rels = relations.get(way.id, [])
        # A named track is sometimes a bridge, tunnel or platform track instead of a railway.
        rel_names = {r[1] for r in rels}
        structural = re.search(r'(?:桥|橋|隧道|[股车車]道|[0-9]道)$', name)
        if len(rel_names) == 1 and (not name or structural or path.name.startswith('taiwan')):
            name = next(iter(rel_names))
            structural = False
        if name in {'高速鐵路', '台灣高鐵線'} and path.name.startswith('taiwan'):
            name = '台湾高铁'
        if not name and tags.get('usage') not in ('main', 'branch') and not hsr(tags):
            continue
        refs = [n.ref for n in way.nodes]
        if len(refs) < 2:
            continue
        seen.add(way.id)
        needed.update(refs)
        named = bool(name and not UNSPECIFIC.fullmatch(name) and not structural)
        ident = f'name:{name}' if named else f'way:{way.id}'
        high = hsr(tags) or (not tags.get('highspeed') and not tags.get('railway:traffic_mode') and any(r[2] for r in rels if r[1] == name))
        tracks.append((ident, way.id, name or '未具名铁路区段', high, tags.get('usage') == 'main', refs))
    nodes = {}
    stream = osmium.FileProcessor(path, osmium.osm.NODE).with_filter(osmium.filter.IdFilter(needed))
    for node in stream:
        nodes[node.id] = (node.lon, node.lat)
    for ident, way_id, name, high, trunk, refs in tracks:
        # The Geofabrik extracts include complete ways. Fail loudly on missing locations.
        line = LineString([nodes[n] for n in refs])
        if mask.covers(line):
            yield ident, way_id, name, high, trunk, line
        else:
            clipped = line.intersection(mask)
            parts = clipped.geoms if hasattr(clipped, 'geoms') else [clipped]
            for part in parts:
                if part.geom_type == 'LineString' and not part.is_empty and part.length > 0:
                    yield ident, way_id, name, high, trunk, part


def collect():
    seen = set()
    groups = {}
    inputs = []
    # Generalized shorelines can omit sea crossings. Buffer only the outer
    # outline and preserve true track geometry along the padded border.
    provinces = json.loads((ROOT / 'public/data/learning-provinces.geojson').read_text())
    mask = union_all([shape(f['geometry']) for f in provinces['features']]).buffer(0.09)
    prepare(mask)
    for url, expected in INPUTS:
        path = RAW / url.rsplit('/', 1)[1]
        with path.open('rb') as handle:
            actual = hashlib.file_digest(handle, 'md5').hexdigest()
        if actual != expected:
            raise ValueError(f'Input checksum mismatch: {path}')
        header = osmium.FileProcessor(path).header
        inputs.append({'url': url, 'md5': actual, 'replicationTimestamp': header.get('osmosis_replication_timestamp')})
        for key, way_id, name, high, trunk, line in read_tracks(path, seen, mask):
            groups.setdefault(key, {'name': name, 'ways': []})['ways'].append((way_id, high, trunk, line))
    return groups, inputs, len(seen)


def clusters(key, group):
    # Groups of touching or nearby map cells keep separate railways with the
    # same name distinct. A whole way always stays intact. No line is drawn
    # between the cells (including where a surveyed railway has short gaps).
    ways = group['ways']
    if len(ways) == 1 or group['name'] in SAMPLE:
        yield key, group
        return
    parents = list(range(len(ways)))

    def root(i):
        while parents[i] != i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    occupied = {}
    for i, (_, _, _, geometry) in enumerate(ways):
        cells = {(math.floor(x * 15), math.floor(y * 15)) for x, y in geometry.coords}
        for cell in cells:
            if cell in occupied:
                parents[root(i)] = root(occupied[cell])
            else:
                occupied[cell] = i
    for (x, y), i in occupied.items():
        for dx, dy in [(0, 1), (1, -1), (1, 0), (1, 1)]:
            other = occupied.get((x + dx, y + dy))
            if other is not None:
                parents[root(i)] = root(other)
    parts = defaultdict(list)
    for i, way in enumerate(ways):
        parts[root(i)].append(way)
    for component in parts.values():
        stable = min(way[0] for way in component)
        yield key if len(parts) == 1 else f'{key}/way:{stable}', {'name': group['name'], 'ways': component}


def feature(key, g):
    ways = g['ways']
    merged = line_merge(MultiLineString([way[3] for way in ways]))
    lines = merged.geoms if merged.geom_type == 'MultiLineString' else [merged]
    coords = []
    for line in lines:
        simplified = line.simplify(0.00015, preserve_topology=False)
        points = []
        for x, y in simplified.coords:
            p = [round(x, 5), round(y, 5)]
            if not points or p != points[-1]:
                points.append(p)
        if len(points) >= 2:
            coords.append(points)
    if not coords:
        return None
    west, south, east, north = merged.bounds
    # Regional/national prominence uses end-to-end extent, not double-track mileage.
    extent_km = 111 * math.hypot((east - west) * math.cos(math.radians((north + south) / 2)), north - south)
    name = g['name']
    # The official November update has only Chongqing–Yibin open. A distinct
    # cluster at Kunming in this extract was already tagged railway=rail.
    if name == '渝昆高速线' and north < 28.6:
        return None
    sample = SAMPLE.get(name) or RECENT.get(name, {})
    hsr_length = sum(way[3].length for way in ways if way[1])
    kind = sample.get('kind') or ('highspeed' if 2 * hsr_length > merged.length else 'rail')
    digest = hashlib.sha256(key.encode()).hexdigest()[:16]
    props = {'id': f'transport-rail-{digest}', 'name': name, 'kind': kind,
             'major': key.startswith('name:') and extent_km >= (120 if kind == 'highspeed' else 240) and (any(way[2] for way in ways) or kind == 'highspeed'),
             **{k: v for k, v in sample.items() if k in ('from', 'to', 'cities', 'sourceUrl')}}
    if key.startswith('way:'):
        props['unnamed'] = True
    if 'names' in sample:
        props['aliases'] = [s for s in sample['names'] if s != name]
    elif name.endswith('高速线'):
        props['aliases'] = [name[:-3] + '高铁', name[:-3] + '高速铁路']
    elif name.endswith('客专线'):
        props['aliases'] = [name[:-3] + '客运专线']
        if kind == 'highspeed':
            props['aliases'].append(name[:-3] + '高铁')
    elif re.fullmatch(r'[\u4e00-\u9fff]{2,4}线', name) and not name.endswith(('联络线', '专用线')) and not props.get('unnamed'):
        props['aliases'] = [name[:-1] + '铁路']
    if sample.get('aliases'):
        props['aliases'] = list(dict.fromkeys([*props.get('aliases', []), *sample['aliases']]))
    if name == '台湾高铁':
        props['aliases'] = ['台湾高速铁路', '台灣高鐵', '台灣高速鐵路']
    geometry = {'type': 'MultiLineString', 'coordinates': coords}
    return {'type': 'Feature', 'properties': props, 'geometry': geometry}


def main():
    groups, inputs, ways = collect()
    features = [f for key, group in sorted(groups.items()) for k, g in clusters(key, group) if (f := feature(k, g))]
    assert len({f['properties']['id'] for f in features}) == len(features)
    counts = Counter(f['properties']['kind'] for f in features)
    names = {f['properties']['name'] for f in features}
    assert names.isdisjoint(OSM_TRIAL_NAMES)
    assert {'包西高速线', '天蒲线', '淮蚌高速线', '淮阜高速线', '巢马高速线', '哈伊高速线'} <= names
    assert counts['highspeed'] > 40 and counts['rail'] > 200
    assert all(any(f['properties']['name'] == name and f['properties']['major'] for f in features) for name in SAMPLE)
    # Independently check that the selected route geometries reach the cities in the cited accounts.
    atlas = json.loads((ROOT / 'public/data/auxiliary-cities.geojson').read_text())
    cities = {f['properties']['name']: Point(f['geometry']['coordinates']) for f in atlas['features']
              if f['properties'].get('country') == 'China'}
    spot_checks = []
    for f in features:
        props = f['properties']
        if props['name'] not in SAMPLE:
            continue
        geom = shape(f['geometry'])
        checked = [city for city in props['cities'] if city in cities]
        assert len(checked) >= 3
        for city in checked:
            if geom.distance(cities[city]) > 0.35:
                raise ValueError(f"{props['name']} geometry misses {city}")
        spot_checks.append({'route': props['name'], 'nearAtlasCities': checked, 'angularToleranceDegrees': 0.35})
    out = RAW / 'rail.json.gz'
    raw = json.dumps({'type': 'FeatureCollection', 'features': features}, separators=(',', ':'), ensure_ascii=False).encode()
    tmp = out.with_suffix('.tmp.gz')
    tmp.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    tmp.replace(out)
    meta = {
        'title': '中国铁路路网', 'snapshot': SNAPSHOT, 'inputs': inputs,
        'attribution': '© OpenStreetMap contributors', 'license': 'ODbL 1.0',
        'licenseUrl': 'https://opendatacommons.org/licenses/odbl/1-0/', 'copyrightUrl': 'https://www.openstreetmap.org/copyright',
        'scope': '采用 Geofabrik 中国（含香港、澳门）及台湾两份提取范围，另按本站省区合并外轮廓加 0.09 度缓冲裁切，保留海岸桥隧和边境口岸附近的跨境接轨段，排除提取边缘较远的邻国线路。状态依 OSM 截至快照时的标注，不能逐段证明客运或货运班次。未标注或延迟更新的线路可能遗漏或错分。',
        'method': [
            '提取 railway=rail。剔除建设、规划、废弃等状态、未来开通日期、车场侧线，以及标注为工业、军事、旅游和试验用途的线路。缺少名称及铁路等级的线段不收录。',
            '以线路中文名称归并轨道，用无歧义的 route=railway 关系补充桥隧或缺名段，京沪、兰新系列名称另以官方资料核对。未获核对的同名线段以 1/15 度相邻网格作空间分组；远隔两地的同名短线具有不同标识。通用名称和缺名线段保留独立要素。只连接共端点的实际轨道，保留间断和多股正线，未构造缺失的连接。',
            '明确标注为客货混行或货运、最高时速不超过 200 公里的轨道归入普速；其余轨道依 highspeed=yes 归入高铁，缺少该标记时结合每小时至少 250 公里的 maxspeed 或明确的高速线路名称。同名路线按带有上述标识的轨道长度占优归类，京沪高铁和兰新高铁另按官方资料确认；普速层也含普通货运铁路及高铁识别依据不足的铁路。',
            '全国视图优先呈现横跨约 120 公里的高铁和横跨约 240 公里、标有 usage=main 的普速干线。经纬度线形简化容差 0.00015 度，仅用于辨认路网走向。路线数是制图要素数，不能用来推算铁路营业里程。',
        ],
        'statusSpotChecks': [
            {'status': '已开通', 'osmName': '包西高速线', 'mapAlias': '西延高铁', 'note': '收录延安至西安既有段；原数据中另有在建段，未收录。', 'url': RECENT['包西高速线']['sourceUrl']},
            {'status': '已开通', 'osmName': '天蒲线', 'mapAlias': '天蒲铁路', 'note': '客货共线铁路，采用参建单位公布的用途归入普速层。', 'url': RECENT['天蒲线']['sourceUrl']},
            {'status': '已开通', 'lines': ['淮蚌高速线', '淮阜高速线', '巢马高速线'], 'date': '2026-11-27', 'url': 'https://www.nra.gov.cn/xwzx/xwxx/xwlb/202611/t20261127_352428.shtml'},
            {'status': '已开通', 'osmName': '哈伊高速线', 'date': '2026-09-28', 'url': 'https://jt.hlj.gov.cn/jt/c105090/202609/c00_31979977.shtml'},
            {'status': '运行试验，排除', 'osmName': '银巴线', 'note': 'OSM标为rail，按11月25日试验消息剔除。', 'url': 'https://www.nra.gov.cn/xwzx/xwxx/yjxw/'},
            {'status': '山西段联调，排除', 'osmName': '雄忻高速线', 'note': 'OSM标为rail且opening_date=2027。', 'url': 'https://www.dt.gov.cn/dtszf/sxyw/202611/f074817e4e0d4e0d897db8b0b872eb17.shtml'},
            {'status': '渝宜段已开，宜昆段仍在建', 'osmName': '渝昆高速线', 'note': '排除建设段及坐落在昆明端仍被标注为rail的孤立线段。', 'url': 'https://wap.sasac.gov.cn/n2588025/n2588129/c36101372/content.html'},
        ],
        'references': [{'title': info['sourceTitle'], 'url': info['sourceUrl'], 'route': name} for name, info in SAMPLE.items()] + [
            {'title': 'OpenRailwayMap 标注约定', 'url': 'https://wiki.openstreetmap.org/wiki/OpenRailwayMap/Tagging'},
        ],
        'build': 'scripts/transport/build-rail.py', 'inputWays': ways, 'geometrySpotChecks': spot_checks,
        'counts': dict(counts), 'nationalOverviewFeatures': sum(f['properties']['major'] for f in features),
    }
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PUBLIC / 'rail-sources.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n')
    print(f'{out}: {len(features)} features from {ways} ways, {out.stat().st_size:,} compressed bytes')


if __name__ == '__main__':
    main()
