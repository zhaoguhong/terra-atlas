"""Build the road input for Terra Atlas's transport tiles and route index.

Requires Python 3.12, osmium 4.3.2 and shapely 2.2.0. Run from any directory.
Preserve both PBF files under data/raw/transport. Geofabrik rotates dated extracts;
a later rebuild can use a retained copy whose checksum matches the pinned snapshot.
"""

from collections import Counter, defaultdict
from dataclasses import dataclass, field
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unicodedata

import osmium
from shapely import LineString, MultiLineString, Point, STRtree, line_merge
from shapely.geometry import shape


ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw/transport"
PUBLIC = ROOT / "public/data/transport"
PROVINCES = ROOT / "public/data/learning-provinces.geojson"
SNAPSHOT_DATE = "2026-11-30"
DATE = "261130"
EXTRACTS = {
    "china": "e918c08b3f5520499b395dc8612cdd06",
    "taiwan": "64c63f0a6d4a54e60b95d3820f20bba0",
}
PLAN = "https://xxgk.mot.gov.cn/jigou/zhghs/202207/P020260320377810629838.pdf"
SAMPLES = {
    "G1": ("京哈高速", "北京", "哈尔滨", ["唐山", "秦皇岛", "锦州", "沈阳", "长春"], 18),
    "G5": ("京昆高速", "北京", "昆明", ["石家庄", "太原", "西安", "汉中", "成都", "西昌"], 19),
    "G0711": ("乌若高速", "乌鲁木齐", "若羌", ["库尔勒", "尉犁"], 19),
    "G7": ("京新高速", "北京", "乌鲁木齐", ["张家口", "呼和浩特", "额济纳旗", "哈密", "奇台"], 19),
    "G42": ("沪蓉高速", "上海", "成都", ["苏州", "南京", "合肥", "武汉", "宜昌", "南充"], 26),
    "G50": ("沪渝高速", "上海", "重庆", ["湖州", "芜湖", "安庆", "武汉", "宜昌", "恩施"], 26),
    "G56": ("杭瑞高速", "杭州", "瑞丽", ["黄山", "九江", "岳阳", "遵义", "昆明", "大理"], 27),
    "G60": ("沪昆高速", "上海", "昆明", ["杭州", "金华", "南昌", "长沙", "贵阳", "曲靖"], 27),
    "G2": ("京沪高速", "北京", "上海", ["天津", "沧州", "济南", "临沂", "淮安", "无锡", "苏州"], 18),
    "G4": ("京港澳高速", "北京", "香港（口岸）", ["石家庄", "郑州", "武汉", "长沙", "广州", "深圳"], 18),
    "G30": ("连霍高速", "连云港", "霍尔果斯", ["徐州", "郑州", "西安", "兰州", "武威", "嘉峪关", "哈密", "乌鲁木齐"], 25),
}
NATIONAL = re.compile(r"G(?:\d{1,2}|\d{4})(?:[A-Z])?$")
PROVINCIAL = re.compile(r"S\d{1,4}[A-Z]?$")
CHINESE = re.compile(r"[\u3400-\u9fff]")
POINT_PRECISION = 5
SIMPLIFY_TOLERANCE = 0.00015


def digest(path, algorithm="sha256"):
    with path.open("rb") as f:
        return hashlib.file_digest(f, algorithm).hexdigest()


def get_input(area, md5):
    basename = f"{area}-{DATE}.osm.pbf"
    path = RAW / basename
    url = f"https://download.geofabrik.de/asia/{area}/{basename}"
    if not path.exists():
        partial = path.with_suffix(".part")
        subprocess.run(["curl", "--fail", "--location", "--retry", "3", "--output", str(partial), url], check=True)
        if digest(partial, "md5") != md5:
            raise ValueError(f"Checksum mismatch for {url}")
        partial.replace(path)
    if digest(path, "md5") != md5:
        raise ValueError(f"Snapshot mismatch: {path}")
    timestamp = osmium.FileProcessor(path).header.get("osmosis_replication_timestamp")
    return path, {"url": url, "timestamp": timestamp, "md5": md5, "sha256": digest(path)}


def refs(value):
    return [r for s in re.split(r"[;/；,，]", unicodedata.normalize("NFKC", value or "")) if (r := s.upper().replace(" ", "").strip())]


def road_name(tags):
    value = tags.get("name:zh-Hans") or tags.get("name:zh") or tags.get("name") or ""
    if not CHINESE.search(value):
        return ""
    value = re.sub(r"\s+(?:[A-Z][a-zA-Z -]*)$", "", value).strip()
    value = re.sub(r"\s*[（(](?:[^()（）]+方向|[内外內]圈|[东西南北東顺順逆正反](?:向|行|上|下)|[上下]行)[）)]$", "", value).strip()
    return value if ";" not in value else ""


def open_way(tags):
    for field in ("opening_date", "start_date"):
        date = tags.get(field, "")
        if re.fullmatch(r"\d{4}(?:-\d{2}){0,2}", date) and date > SNAPSHOT_DATE:
            return False
    return (
        tags.get("area") != "yes"
        and tags.get("access") not in {"no", "private"}
        and tags.get("motor_vehicle") not in {"no", "private"}
        and tags.get("construction", "no") in {"no", "none"}
        and not any(tags.get(k) == "yes" for k in ("proposed", "abandoned", "disused"))
    )


class Provinces:
    def __init__(self):
        self.records = json.loads(PROVINCES.read_text())["features"]
        self.tree = STRtree([shape(f["geometry"]) for f in self.records])
        self.codes = {f["properties"]["sourceISO"].split("-")[-1]: f["properties"]["code"] for f in self.records}
        self.names = {f["properties"]["code"]: f["properties"]["name"] for f in self.records}

    def locate(self, xy):
        point = Point(xy)
        hits = self.tree.query(point, predicate="intersects")
        if len(hits):
            return self.records[hits[0]]["properties"]["code"]
        nearest = self.tree.nearest(point)
        # The generalized land outlines can miss coastal bridges and border roads.
        if self.tree.geometries[nearest].distance(point) <= 0.09:
            return self.records[nearest]["properties"]["code"]
        return None


@dataclass(frozen=True)
class Relation:
    ref: str
    network: str
    name: str


@dataclass
class Route:
    ref: str
    major: bool
    area: str = ""
    names: Counter = field(default_factory=Counter)
    segments: list = field(default_factory=list)


def relation_members(path, way_ids):
    by_way = defaultdict(list)
    processor = osmium.FileProcessor(path, osmium.osm.RELATION).with_filter(osmium.filter.TagFilter(("route", "road")))
    for relation in processor:
        if relation.tags.get("state") in {"proposed", "construction", "abandoned"}:
            continue
        numbers = refs(relation.tags.get("ref"))
        networks = relation.tags.get("network", "").upper().split(";")
        for i, ref in enumerate(numbers):
            network = networks[i] if len(numbers) == len(networks) else networks[0]
            if re.fullmatch(r"S\d{3}", ref) and "EXPRESSWAY" not in network and "高速" not in road_name(relation.tags):
                continue
            if not (NATIONAL.fullmatch(ref) or PROVINCIAL.fullmatch(ref) or network.startswith(("TW:FREEWAY", "HK:"))):
                continue
            membership = Relation(ref, network, road_name(relation.tags))
            for member in relation.members:
                if member.type == "w" and member.ref in way_ids and member.role in ("", "forward", "backward", "north", "south", "east", "west"):
                    by_way[member.ref].append(membership)
    return by_way


def route_keys(tags, way_id, area, province, memberships, provinces):
    way_refs = refs(tags.get("ref"))
    names = {r.ref: r.name for r in memberships if r.name}
    if area == "taiwan":
        numbers = {r.ref for r in memberships if r.network == "TW:FREEWAY"} | set(way_refs)
        for ref in sorted(numbers):
            if re.fullmatch(r"[0-9]+[甲乙]?", ref):
                key = ref.replace("甲", "-jia").replace("乙", "-yi")
                yield f"tw-{key}", f"國道{ref}號", ref in ("1", "3", "5"), "71", names.get(ref, "")
        if any(re.fullmatch(r"[0-9]+[甲乙]?", x) for x in numbers):
            return
    if province == "81":
        local = {r.ref for r in memberships if r.network.startswith("HK:")} | set(way_refs)
        for ref in sorted(local):
            if ref.isdigit():
                yield f"hk-{ref}", f"{ref}号干线", False, "81", f"香港{ref}号干线"
        if any(ref.isdigit() for ref in local):
            return

    # A way in a shared corridor belongs to every explicitly tagged route.
    # The S-number namespace is provincial. Prefer the relation's jurisdiction.
    china_refs = {r for r in way_refs if NATIONAL.fullmatch(r) or PROVINCIAL.fullmatch(r)}
    china_refs.update(r.ref for r in memberships if NATIONAL.fullmatch(r.ref) or PROVINCIAL.fullmatch(r.ref))
    if china_refs:
        for ref in sorted(china_refs):
            if NATIONAL.fullmatch(ref):
                yield ref.lower(), ref, bool(re.fullmatch(r"G\d{1,2}", ref)), "", names.get(ref, "")
            else:
                scope = next((provinces.codes[part] for r in memberships if r.ref == ref
                              for part in r.network.split(":")[1:] if part in provinces.codes), province)
                yield f"{scope}-{ref.lower()}", ref, False, scope, names.get(ref, "")
        return
    name = road_name(tags)
    if name and re.search(r"(?:高速|公路|道路|幹線|干线)", name):
        key = f"{province}-name-{hashlib.sha256(name.encode()).hexdigest()[:12]}"
    else:
        # An anonymous source segment has no evidence of a larger named route.
        key = f"w{way_id}"
    yield key, "", False, province, ""


def add_ways(area, path, routes, provinces, seen):
    wanted_nodes = osmium.IdTracker()
    way_ids = set()
    included = set()
    tunnel_sample = []
    with tempfile.TemporaryDirectory(dir=RAW) as tmp:
        ways_path = Path(tmp) / "motorways.osm.pbf"
        ways = osmium.FileProcessor(path, osmium.osm.WAY).with_filter(osmium.filter.TagFilter(("highway", "motorway")))
        with osmium.SimpleWriter(ways_path) as writer:
            for way in ways:
                if way.id in seen or not open_way(way.tags):
                    continue
                writer.add_way(way)
                way_ids.add(way.id)
                wanted_nodes.add_references(way)
        members = relation_members(path, way_ids)
        coords = osmium.index.create_map("sparse_mem_array")
        for node in osmium.FileProcessor(path, osmium.osm.NODE).with_filter(wanted_nodes.id_filter()):
            coords.set(node.id, node.location)
        for way in osmium.FileProcessor(ways_path, osmium.osm.WAY):
            # A missing node is an invalid source for geometry, never join across it.
            xy = [(loc.lon, loc.lat) for n in way.nodes if (loc := coords.get(n.ref)).valid()]
            if len(xy) != len(way.nodes) or len(xy) < 2 or len(set(xy)) < 2:
                raise ValueError(f"Incomplete motorway way {way.id}")
            province = "71" if area == "taiwan" else provinces.locate(xy[len(xy)//2])
            if province is None:
                continue
            memberships = members.get(way.id, [])
            # Clipped extracts contain complete ways near borders. Keep locally signed
            # roads; exclude a neighboring motorway carrying only its foreign route ref.
            if area == "china" and province not in {"81", "82"}:
                foreign_ref = way.tags.get("ref") and not any(
                    NATIONAL.fullmatch(r) or PROVINCIAL.fullmatch(r) for r in refs(way.tags.get("ref")))
                if not memberships and foreign_ref and not CHINESE.search(way.tags.get("name", "")):
                    continue
            line = LineString(xy)
            name = road_name(way.tags)
            for key, ref, major, scope, relation_name in route_keys(way.tags, way.id, area, province, memberships, provinces):
                if ref == "G0711" and way.tags.get("tunnel") == "yes":
                    tunnel_name = next((v for k,v in way.tags if "胜利隧道" in v or "勝利隧道" in v), None)
                    if tunnel_name:
                        tunnel_sample.append({"wayId":way.id,"name":tunnel_name,"ref":ref,
                                              "sampleNode":list(xy[len(xy)//2]), "openingTag":way.tags.get("start_date")})
                route = routes.setdefault(key, Route(ref, major, scope))
                route.segments.append(line)
                if name and (not ref or re.search(r"高速|公路|幹線|干线", name)):
                    route.names[name] += line.length
                if relation_name:
                    route.names[relation_name] += line.length * 0.35
            seen.add(way.id)
            included.add(way.id)
    return {
        "waysWithEligibleStatus": len(way_ids),
        "motorwayWays": len(included),
        "waysWithRouteRelation": len(included.intersection(members)),
        "tianshanShengliTunnelWays": tunnel_sample,
    }


def feature(key, route, provinces):
    name = route.names.most_common(1)[0][0] if route.names else route.ref or "高速公路路段"
    props = {"id": f"transport-road-{key}", "name": name, "kind": "expressway", "major": route.major}
    if key.startswith("w") and not route.ref:
        props["unnamed"] = True
    if route.ref:
        props["ref"] = route.ref
    if key.startswith("hk-"):
        props["name"] = f"香港{route.ref}"
        props["sourceUrl"] = "https://www.td.gov.hk/sc/transport_in_hong_kong/hk_strategic_route_and_exit_number_system/map/index_t.html"
    if key.startswith("tw-"):
        props["sourceUrl"] = "https://www.freeway.gov.tw/Publish.aspx?cnid=1906"
        props["aliases"] = [route.ref.replace("國", "国").replace("號", "号")]
        simplified = name.translate(str.maketrans("臺國爾線環號蔣蘭連臺灣", "台国尔线环号蒋兰连台湾"))
        if simplified != name:
            props["aliases"].append(simplified)
    if route.area:
        props["region"] = provinces.names[route.area]
        if route.ref and route.ref.startswith("S"):
            region = provinces.names[route.area].removesuffix("省").removesuffix("市")
            region = re.sub(r"(?:壮族|维吾尔|回族)?自治区$", "", region)
            props.setdefault("aliases", []).append(f"{region}{route.ref}")
    if route.ref in SAMPLES:
        name, origin, end, cities, page = SAMPLES[route.ref]
        props.update({"name": name, "from": origin, "to": end, "cities": cities, "sourceUrl": f"{PLAN}#page={page}"})
        props.setdefault("aliases", []).append(f'{origin}至{end}高速公路')
        if route.ref == "G0711":
            props["aliases"].extend(["乌尉高速", "尉若高速"])
            props["sourceUrl"] = "https://jtyst.xinjiang.gov.cn/xjjtysj/yxfc/202512/564fc7565b0b41e480b9201df20b8250.shtml"
    merged = line_merge(MultiLineString(route.segments))
    parts = merged.geoms if merged.geom_type == "MultiLineString" else [merged]
    paths = []
    for part in parts:
        path = []
        for x,y in part.simplify(SIMPLIFY_TOLERANCE).coords:
            rounded = [round(x, POINT_PRECISION), round(y, POINT_PRECISION)]
            if not path or rounded != path[-1]:
                path.append(rounded)
        if len(path) >= 2:
            paths.append(path)
    if not paths:
        return None
    return {"type": "Feature", "properties": props, "geometry": {"type":"MultiLineString","coordinates":paths}}


def check_geography(features, inputs):
    # Compare against independent Natural Earth city points in the existing atlas.
    cities = {
        f["properties"]["name"]: shape(f["geometry"])
        for f in json.loads((ROOT / "public/data/auxiliary-cities.geojson").read_text())["features"]
        if f["properties"]["country"] == "China"
    }
    by_id = {f["properties"]["id"]: f for f in features}
    checks = []
    for key, places in {
        "g30": ["连云港", "郑州", "西安", "武威", "张掖", "乌鲁木齐"],
        "g2": ["北京", "济南", "上海"], "g4": ["石家庄", "武汉"],
        "g0711": ["乌鲁木齐", "库尔勒"],
    }.items():
        route = shape(by_id[f"transport-road-{key}"]["geometry"])
        distances = {city: round(route.distance(cities[city]), 4) for city in places}
        if max(distances.values()) > 0.35:
            raise ValueError(f"Route missing near its reference cities: {key} {distances}")
        checks.append({"ref": key.upper(), "cityPointDistanceDegrees": distances})
    tunnel_ways = inputs[0]["tianshanShengliTunnelWays"]
    if not {866931327, 866931328}.issubset({w["wayId"] for w in tunnel_ways}):
        raise ValueError("Missing one of the two mapped Tianshan Shengli Tunnel carriageways")
    return {
        "routeCityChecks": checks,
        "recentOpening": "G0711 乌尉段天山胜利隧道双向线均收录，OSM 标记 motorway、tunnel=yes、start_date=2025-12-26，与新疆交通运输厅通车公告相符。对应 way ID、取样节点见 inputs。",
        "unnumbered": "缺少明确路号或路线关联的部分线段保留单独标识，选中编号线路时仅高亮可确定归属的部分。",
    }


def main():
    RAW.mkdir(exist_ok=True, parents=True)
    PUBLIC.mkdir(exist_ok=True, parents=True)
    routes, inputs, seen = {}, [], set()
    provinces = Provinces()
    for area, md5 in EXTRACTS.items():
        path, info = get_input(area, md5)
        print(f"Reading {path.name}", flush=True)
        info.update(add_ways(area, path, routes, provinces, seen))
        inputs.append(info)
    features = [f for key, route in sorted(routes.items()) if (f := feature(key, route, provinces))]
    checks = check_geography(features, inputs)
    result = RAW / "roads.json.gz"
    temp = result.with_suffix(".tmp")
    with temp.open("wb") as target, gzip.GzipFile(fileobj=target, mode="wb", filename="", compresslevel=9, mtime=0) as compressed:
        compressed.write(json.dumps({"type":"FeatureCollection","features":features}, ensure_ascii=False, separators=(",",":")).encode())
    os.replace(temp, result)
    manifest = {
        "id": "china-expressways-osm", "title": "中国高速公路",
        "source": "OpenStreetMap contributors / Geofabrik", "license": "ODbL 1.0",
        "attribution": "© OpenStreetMap contributors", "licenseUrl": "https://www.openstreetmap.org/copyright",
        "licenseText": "https://opendatacommons.org/licenses/odbl/1-0/",
        "coverage": "Geofabrik 的 China（含香港、澳门）与 Taiwan 两个地理摘录，以快照中已有 motorway 线形为准。",
        "snapshotDate": SNAPSHOT_DATE, "inputs": inputs, "validation": checks,
        "method": [
            "筛选 highway=motorway 的道路主线，剔除通车日期晚于快照、禁止通行、施工、废弃等显式标签，省略匝道、普通公路及按 trunk 标记的城市快速路。剔除距本站参考陆地轮廓超过 0.09° 的境外溢出要素，以及邻国仅带外文编号与名称的路段。收录状态来自地图贡献者在快照中的标注。",
            "从道路自身或所属公路路线关系读取编号，共线段归入每条明确标记的路线。G 编号按国家路网归并；S 编号按省区归并，优先使用关系所属路网，缺失时查询本站省区范围。",
            "保留各段独立原始走向，合并首尾相连的线，采用 0.00015° 容差概化和五位小数坐标。在空白处不插值，双向分离的车道均保留。国家主干 G 号（一至两位数）及台湾 1、3、5 号为全国视野优先线。",
            "京沪、京港澳、连霍等十条主线及 G0711 联络线的起讫与部分沿途城市按《国家公路网规划》路线方案表核对，几何只取 OSM 快照中的通车分类路段。G0711 的全线名称为乌若高速，乌尉高速为其中一段，尉犁至若羌另段已于 2021 年通车。",
        ],
        "sources": [
            {"label":"Geofabrik 中国区域摘录","url":"https://download.geofabrik.de/asia/china.html"},
            {"label":"Geofabrik 台湾区域摘录","url":"https://download.geofabrik.de/asia/taiwan.html"},
            {"label":"台湾高速公路局交流道与服务区里程表，核对各线编号","url":"https://www.freeway.gov.tw/Publish.aspx?cnid=1906"},
            {"label":"香港运输署主要干线编号，根据实际 motorway 路段显示","url":"https://www.td.gov.hk/sc/road_safety/road_users_code/index/chapter_8_the_language_of_the_road/major_road_route_numbers_/index.html"},
            {"label":"新疆维吾尔自治区交通运输厅 G0711 乌尉高速通车公告","url":"https://jtyst.xinjiang.gov.cn/xjjtysj/zwgg/202512/e37737fc6a4d4092adc0f80403b99e34.shtml"},
            {"label":"新疆维吾尔自治区交通运输厅 G0711 尉若段通车信息","url":"https://jtyst.xinjiang.gov.cn/xjjtysj/jtyw/202112/a5c2a03f21134572a5769a5a3d69738b.shtml"},
            {"label":"OSM 中国高速公路标注","url":"https://wiki.openstreetmap.org/wiki/China/Transport/Expressways"},
            {"label":"国家发展改革委、交通运输部《国家公路网规划》（2022年），附表1","url":PLAN},
            {"label":"交通运输部、中国气象局公路气象预报，核查沪蓉、沪渝、杭瑞、沪昆高速的名称与编号","url":"https://www.mct.gov.cn/ggfw/cxts/glqxyb/202608/t20260831_967002.htm"},
            {"label":"交通运输部等发布的全国公路气象预报，核查 G2、G4、G30 部分路段名称编号","url":"https://www.mct.gov.cn/wlbphone/wlbydd/ggfw/cxts/202603/t20260303_964876.html"},
        ],
        "provinceAssignment": {"path":"public/data/learning-provinces.geojson","sha256": digest(PROVINCES)},
        "output": {"file":"data/raw/transport/roads.json.gz","sha256":digest(result),"features":len(features),
                   "majorFeatures":sum(f["properties"]["major"] for f in features),
                   "namedOrNumbered":sum(not f["properties"].get("unnamed", False) for f in features)},
        "rebuild": "python scripts/build-transport-roads.py",
    }
    (PUBLIC / "roads-sources.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
    print(result, manifest["output"], flush=True)


if __name__ == "__main__":
    main()
