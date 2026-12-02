"""Build a static vector archive and a searchable route index from the OSM extracts."""
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw/transport"
PUBLIC = ROOT / "public/data/transport"


def compact(record):
    return json.dumps(record, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def raw_features():
    for source in ("rail", "roads"):
        with gzip.open(RAW / f"{source}.json.gz", "rt") as stream:
            yield from json.load(stream)["features"]


def update_index(feature, routes):
    properties = feature["properties"]
    identifier = properties["id"]
    route = routes.setdefault(identifier, {
        key: properties[key] for key in ("id", "name", "kind", "major", "ref", "from", "to", "cities", "region", "sourceUrl", "unnamed")
        if key in properties and properties[key] not in (None, "")
    })
    if route["kind"] != properties["kind"] or route["name"] != properties["name"]:
        raise ValueError(f"Inconsistent identity for {identifier}")
    aliases = list(properties.get("aliases", []))
    name = properties["name"]
    if properties["kind"] == "rail" and name.endswith("线"):
        aliases.append(name[:-1] + "铁路")
    if properties["kind"] == "highspeed" and "高速" in name:
        aliases.append(name.replace("高速铁路", "高铁").replace("高速线", "高铁"))
    aliases = sorted(set(route.get("aliases", []) + aliases) - {name, properties.get("ref"), ""})
    if aliases:
        route["aliases"] = aliases
    # Accumulate bounds across all pieces. Preserve a point on the geometry as
    # the selection anchor, even for fragmented and curving routes.
    geometry = feature["geometry"]
    lines = [geometry["coordinates"]] if geometry["type"] == "LineString" else geometry["coordinates"]
    bounds = route.setdefault("bounds", [180, 90, -180, -90])
    for line in lines:
        if len(line) < 2:
            raise ValueError(f"Empty segment in {identifier}")
        for x, y in line:
            if not (math.isfinite(x) and math.isfinite(y)):
                raise ValueError(identifier)
            bounds[:] = min(bounds[0], x), min(bounds[1], y), max(bounds[2], x), max(bounds[3], y)
        if len(line) > route.get("_points", 0):
            route["_points"] = len(line)
            route["center"] = line[len(line) // 2]


def build():
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (ROOT / ".local").mkdir(exist_ok=True)
    with TemporaryDirectory(dir=ROOT / ".local") as directory:
        work = Path(directory)
        routes = {}
        with (work / "routes.ndjson").open("w") as output:
            for feature in raw_features():
                update_index(feature, routes)
                props = feature["properties"]
                tile_props = {key:props[key] for key in ("id", "name", "kind", "major", "ref", "unnamed") if key in props}
                output.write(compact({"type":"Feature", "properties":tile_props, "geometry":feature["geometry"]}) + "\n")
        if not routes:
            raise ValueError("Empty transport index")
        rows = sorted(routes.values(), key=lambda row:(not row["major"], row["kind"], row["name"], row["id"]))
        for row in rows:
            row.pop("_points")
        (work / "routes.json.gz").write_bytes(gzip.compress(compact(rows).encode(), compresslevel=9, mtime=0))
        args = ["tippecanoe","--quiet","--output=network.pmtiles","--layer=routes","--name=中国交通路网",
                "--attribution=© OpenStreetMap contributors · ODbL 1.0","--minimum-zoom=0","--maximum-zoom=8",
                "--full-detail=14","--low-detail=12","--no-feature-limit","--no-tile-size-limit",
                "--no-tile-stats","routes.ndjson"]
        subprocess.run(args,cwd=work,check=True,env={**os.environ,"TIPPECANOE_MAX_THREADS":"4"})
        inputs = {}
        for source in ("rail", "roads"):
            path = PUBLIC / f"{source}-sources.json"
            provenance = json.loads(path.read_text())
            inputs[source] = {"manifest": f"/data/transport/{path.name}", "manifestSha256": sha256(path),
                              "snapshot": provenance.get("snapshot") or provenance["snapshotDate"],
                              "geometrySha256": sha256(RAW / f"{source}.json.gz")}
        manifest = {
            "title":"中国铁路与高速公路", "license":"ODbL 1.0",
            "licenseUrl":"https://opendatacommons.org/licenses/odbl/1-0/",
            "attribution":"© OpenStreetMap contributors",
            "source":"https://www.openstreetmap.org/copyright",
            "inputs":inputs,
            "routeCounts":{kind:sum(row["kind"]==kind for row in rows) for kind in ("highspeed","rail","expressway")},
            "processing":"按数据源路线标识聚合检索条目，保留全部实际路段与分隔线形。使用 Tippecanoe 生成 0 至 8 级矢量瓦片，更大比例尺沿用最详细一级。计数单位为收录的路线标识，包括单独识别的路段。",
            "tiler":subprocess.check_output(["tippecanoe","--version"],stderr=subprocess.STDOUT,text=True).strip(),
            "outputs":{file:{"bytes":(work / file).stat().st_size,"sha256":sha256(work / file)} for file in ("network.pmtiles","routes.json.gz")},
        }
        for file in manifest["outputs"]:
            shutil.move(work / file, PUBLIC / file)
    text = json.dumps(manifest,ensure_ascii=False,indent=2)+"\n"
    (PUBLIC / "sources.json").write_text(text)
    (ROOT / "data/research/transport-sources.json").write_text(text)
    print(manifest["routeCounts"], manifest["outputs"])


if __name__ == "__main__":
    build()
