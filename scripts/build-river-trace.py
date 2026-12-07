"""Rebuild the six connected Han/Yangtze reaches from the dated Geofabrik China PBF.
Uses the transport build's osmium and shapely environment. Run from repository root.
"""
import hashlib
import json
from collections import defaultdict, deque
from pathlib import Path

import osmium
from shapely.geometry import LineString

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "data/raw/transport/china-261130.osm.pbf"
OUTPUT = ROOT / "public/data/river-trace"
CONFLUENCE = 385053908
RIVERS = {
    403702: ("汉江", [("danjiangkou", 11332271737), ("xiangyang", 566903076), ("wuhan", CONFLUENCE)]),
    9392345: ("长江", [("yichang", 385121930), ("wuhan", CONFLUENCE), ("hukou", 299721439), ("nanjing", 1719570779), ("estuary", 7054802548)]),
}
if hashlib.file_digest(INPUT.open("rb"), "md5").hexdigest() != "e918c08b3f5520499b395dc8612cdd06":
    raise ValueError("Unexpected Geofabrik China snapshot")

def selected(kind, ids):
    return osmium.FileProcessor(str(INPUT), kind).with_filter(osmium.filter.IdFilter(ids))

def path_between(graph, start, end):
    parents = {start: None}
    pending = deque([start])
    while pending and end not in parents:
        upstream = pending.popleft()
        for downstream in graph[upstream]:
            if downstream not in parents:
                parents[downstream] = upstream
                pending.append(downstream)
    if end not in parents:
        raise ValueError(f"No downstream path between OSM nodes {start} and {end}")
    path = [end]
    while path[-1] != start:
        path.append(parents[path[-1]])
    return list(reversed(path))

members = {relation.id: [m.ref for m in relation.members if m.type == "w" and m.role in ("", "main_stream")]
           for relation in selected(osmium.osm.RELATION, RIVERS)}
way_ids = {way for ids in members.values() for way in ids}
ways = {way.id: [node.ref for node in way.nodes] for way in selected(osmium.osm.WAY, way_ids)}
coordinates = {node.id: (node.location.lon, node.location.lat)
               for node in selected(osmium.osm.NODE, {n for nodes in ways.values() for n in nodes})}
features = []
for relation, (river, stops) in RIVERS.items():
    graph = defaultdict(list)
    for way_id in members[relation]:
        nodes = ways[way_id]
        for upstream, downstream in zip(nodes, nodes[1:]):
            graph[upstream].append(downstream)
    for (origin, start), (destination, end) in zip(stops, stops[1:]):
        nodes = path_between(graph, start, end)
        line = LineString([coordinates[node] for node in nodes]).simplify(0.0007)
        features.append({"type": "Feature", "properties": {"river": river, "from": origin, "to": destination},
                         "geometry": {"type": "LineString", "coordinates":
                                      [[round(x, 5), round(y, 5)] for x, y in line.coords]}})
OUTPUT.mkdir(exist_ok=True, parents=True)
path = OUTPUT / "reaches.geojson"
path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")) + "\n")
print(len(features), "connected reaches;", hashlib.sha256(path.read_bytes()).hexdigest())
