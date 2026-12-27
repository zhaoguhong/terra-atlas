"""Export ordered river centre lines. Run in the same environment as build-river-trace.py."""
import hashlib
import json
import math
from collections import defaultdict, deque
from pathlib import Path

import osmium
from shapely.geometry import LineString

ROOT = Path(__file__).resolve().parents[1]
PBF = ROOT / 'data/raw/transport/china-261130.osm.pbf'
SOURCES = json.loads((ROOT / 'public/data/river-trace/sources.json').read_text())
OUTPUT = ROOT / 'public/explore-data/yangtze'
WUHAN = 385053908
# Split before simplifying so confluences and observation points survive.
TRACES = {
    'main': {
        'relations': [9392347, 9392346, 9075912, 9392345],
        # The main channel relations stop at two dams. Use only mapped ways
        # which actually join those same OSM nodes in downstream order.
        'connections': {1362560156: 'canal', 1362561332: 'canal'},
        'stops': [
            ('tuotuo', 560169256), ('tongtian', 560169790), ('jinsha', 471345414),
            ('shigu', 288679857), ('panzhihua', 312455061), ('yibin', 347508839),
            ('chongqing', 347527722), ('wuxia', 347498394), ('yichang', 385121930),
            ('wuhan', WUHAN), ('hukou', 299721439), ('nanjing', 1719570779),
            ('wusong', 299723882), ('estuary', 7054802548)
        ]
    },
    'han': {
        'relations': [403702],
        'connections': {965307424: 'river', 965307336: 'river', 965307335: 'river', 962487922: 'river'},
        'stops': [
            ('hanzhong', 632561358), ('ankang', 8929907348), ('danjiangkou', 11332271737),
            ('xiangyang', 566903076), ('wuhan', WUHAN)
        ]
    }
}


def selected(kind, keys):
    return osmium.FileProcessor(str(PBF), kind).with_filter(osmium.filter.IdFilter(list(keys)))


def route(graph, start, target):
    parent = {start: None}
    pending = deque([start])
    while pending and target not in parent:
        node = pending.popleft()
        for neighbor in graph[node]:
            if neighbor not in parent:
                parent[neighbor] = node
                pending.append(neighbor)
    if target not in parent:
        raise ValueError(f'No continuous downstream OSM waterway between nodes {start} and {target}')
    line = [target]
    while line[-1] != start:
        line.append(parent[line[-1]])
    return line[::-1]


def length(a, b):
    x, y = map(math.radians, a)
    u, v = map(math.radians, b)
    return 12742.0176 * math.asin(math.sqrt(math.sin((y-v)/2)**2 + math.cos(y)*math.cos(v)*math.sin((x-u)/2)**2))


def build():
    with PBF.open('rb') as file:
        if hashlib.file_digest(file, 'md5').hexdigest() != SOURCES['md5']:
            raise ValueError('Unexpected input snapshot')
    ids = {i for branch in TRACES.values() for i in branch['relations']}
    relations = {r.id: [m.ref for m in r.members if m.type == 'w' and m.role in ('', 'main_stream')]
                 for r in selected(osmium.osm.RELATION, ids)}
    extra = {key: value for branch in TRACES.values() for key, value in branch['connections'].items()}
    wayids = set(extra).union(*relations.values())
    ways = {}
    for way in selected(osmium.osm.WAY, wayids):
        if way.id in extra and way.tags.get('waterway') != extra[way.id]:
            raise ValueError(f'Connection {way.id} changed')
        ways[way.id] = [n.ref for n in way.nodes]
    xy = {node.id: (node.location.lon, node.location.lat)
          for node in selected(osmium.osm.NODE, {n for ns in ways.values() for n in ns})}
    features = []
    for key, branch in TRACES.items():
        edges = defaultdict(list)
        paths = [w for rel in branch['relations'] for w in relations[rel]]
        for w in paths + list(branch['connections']):
            for first, last in zip(ways[w], ways[w][1:]):
                edges[first].append(last)
        used = set()
        for (a, start), (b, end) in zip(branch['stops'], branch['stops'][1:]):
            nodes = route(edges, start, end)
            if used.intersection(nodes[1:]):
                raise ValueError('Path doubles back')
            used.update(nodes)
            source = [xy[n] for n in nodes]
            simplified = LineString(source).simplify(0.0007)
            coords = [[round(lon, 5), round(lat, 5)] for lon, lat in simplified.coords]
            km = sum(length(i, j) for i, j in zip(source, source[1:]))
            features.append({'type': 'Feature', 'properties': {
                'branch': key, 'from': a, 'to': b, 'km': round(km, 3)},
                'geometry': {'type': 'LineString', 'coordinates': coords}})
        for w in branch['connections']:
            if not set(ways[w]).issubset(used):
                raise ValueError(f'Unused waterway {w}')
    OUTPUT.mkdir(parents=True, exist_ok=True)
    path = OUTPUT / 'reaches.geojson'
    path.write_text(json.dumps({'type': 'FeatureCollection', 'features': features},
                               ensure_ascii=False, separators=(',', ':')) + '\n')
    meta = {k: SOURCES[k] for k in ('input','snapshot','md5','attribution','license','licenseUrl','copyrightUrl')}
    meta.update({'title': '从沱沱河与汉中到长江口的河道观察线', 'observations': TRACES,
                 'processing': '按河道关系中的 main_stream 和空角色成员顺流追踪。大坝附近以快照中同节点相接的 2 段 canal 和 4 段 river 连通。沿线距离按简化前节点间球面弧长求和，分段以 0.0007 度容差简化，坐标保留五位小数。每个汇合点共用同一节点。河口取一条出海水道。',
                 'output': path.name, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
                 'script': 'scripts/build-yangtze-story.py'})
    (OUTPUT / 'sources.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n')
    print('Reached mouth:', len(features), 'sections', path.stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
