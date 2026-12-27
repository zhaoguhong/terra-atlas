"""Rebuild the Bering Strait reference from the single locked SeaVoX record."""
import argparse
import hashlib
import json
from pathlib import Path

from shapely.geometry import Point, mapping, shape
from shapely.geometry.polygon import orient


ROOT = Path(__file__).resolve().parents[1]
LOCK = 'scripts/strait-reference-inputs.lock.json'
OUTPUT = 'public/data/strait-reference-regions.geojson'
SOURCE = 'strait-reference-sources.json'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(value, pretty=False):
    options = {'indent': 2} if pretty else {'separators': (',', ':')}
    return (json.dumps(value, ensure_ascii=False, allow_nan=False, **options) + '\n').encode()


def validate(condition, message):
    if not condition:
        raise ValueError(message)


def load_feature(lock, fetch):
    file = ROOT / lock['path']
    if fetch:
        import requests
        response = requests.get(lock['request'], timeout=30)
        response.raise_for_status()
        data = response.json()
        validate(data['numberMatched'] == data['numberReturned'] == 1, 'Expected one SeaVoX sub-region')
        validate(data['crs']['properties']['name'] == 'urn:ogc:def:crs:EPSG::4326', 'Unexpected WFS CRS')
        # The response envelope contains a changing timestamp. Preserve every
        # field of the feature itself, including the full original geometry.
        feature, = data['features']
        raw = (json.dumps(feature, sort_keys=True, separators=(',', ':'), allow_nan=False) + '\n').encode()
        validate(digest(raw) == lock['sha256'], 'Changed SeaVoX feature, review before updating')
        file.parent.mkdir(parents=True, exist_ok=True)
        if not file.exists():
            file.write_bytes(raw)
    raw = file.read_bytes()
    validate(digest(raw) == lock['sha256'], 'SeaVoX source hash mismatch')
    return json.loads(raw)


def build(lock, feature):
    props = feature['properties']
    validate(props['mrgid_sr'] == lock['subRegionId'] == '24122' and
             props['sub_region'] == lock['nameEn'].upper() == 'BERING STRAIT', 'Incorrect SeaVoX sub-region')
    original, = shape(feature['geometry']).geoms
    validate(original.is_valid and len(original.interiors) == 34, 'Unexpected strait geometry')
    simplified = orient(original.simplify(0.001, preserve_topology=True), sign=1.0)
    rings = [[[round(x, 5), round(y, 5)] for x, y in ring] for ring in mapping(simplified)['coordinates']]
    geometry = {'type': 'Polygon', 'coordinates': rings}
    polygon = shape(geometry)
    validate(polygon.is_valid and len(polygon.interiors) == 34, 'Lost an island or invalid ring')
    validate(original.symmetric_difference(polygon).area < original.area * .002, 'Excessive change in coverage')

    station = lock['station']
    def degrees(dm):
        return round(dm[0] + dm[1] / 60, 6)
    center = [-degrees(station['west']), degrees(station['north'])]
    land = json.loads((ROOT / 'public/data/land.geojson').read_bytes())
    validate(not any(shape(f['geometry']).covers(Point(center)) for f in land['features']), 'Station over land')
    for extent in [original, polygon]:
        validate(extent.contains(Point(center)), 'Mooring outside Bering Strait')
        for island in [(-169.05, 65.78), (-168.93, 65.76)]:
            validate(not extent.covers(Point(island)), 'Diomede Island covered by water')

    identifier = lock['featureId']
    note = '英国海洋数据中心 SeaVoX v19 的白令海峡分区包括两端较宽的水域。海岸经过概化，色面仅供辨认位置，不表示国界或航道。'
    properties = {
        'id': identifier, 'name': lock['name'], 'nameEn': lock['nameEn'],
        'sourceId': lock['id'], 'sourceName': props['sub_region'], 'mrgid': props['mrgid_sr'],
        'kind': 'Strait', 'cardId': lock['cardId'], 'center': center,
        'referenceExtent': True, 'geometryNote': note,
    }
    result = encode({'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'id': identifier, 'properties': properties, 'geometry': geometry},
    ]})
    manifest = {key: value for key, value in lock.items() if key not in ('path', 'sha256')}
    manifest.update({
        'inputs': [{'path': LOCK, 'sha256': digest((ROOT / LOCK).read_bytes())},
                   {'path': lock['path'], 'sha256': lock['sha256']}],
        'processing': '从 Marine Regions 的 seavox_v19 图层按 mrgid_sr=24122 提取唯一记录，核对英文名。保拓扑简化容差为 0.001°，坐标保留五位小数，保留全部 34 个内环。定位点取华盛顿大学航次报告中 A2-09 的经纬度，水深仅指该站。',
        'geometryNote': note, 'center': center,
        'output': {'path': OUTPUT, 'sha256': digest(result), 'interiorRings': len(rings) - 1},
    })
    return result, encode(manifest, pretty=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument('--fetch', action='store_true', help='Fetch the pinned WFS feature before rebuilding')
    options.add_argument('--check', action='store_true', help='Verify from the local cache without writing')
    args = parser.parse_args()
    lock = json.loads((ROOT / LOCK).read_bytes())
    result, manifest = build(lock, load_feature(lock, args.fetch))
    for path, content in [(OUTPUT, result), ('data/research/' + SOURCE, manifest), ('public/data/' + SOURCE, manifest)]:
        if args.check:
            validate((ROOT / path).read_bytes() == content, path + ' is out of date')
        else:
            (ROOT / path).write_bytes(content)
    print('Bering Strait verified: SeaVoX v19, MRGID 24122, 34 interior rings, A2-09 in open water')


if __name__ == '__main__':
    main()
