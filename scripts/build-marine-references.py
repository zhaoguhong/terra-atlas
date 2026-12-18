#!/usr/bin/env python3
"""Select explicit public-domain marine reference polygons; never infer extents from points."""
import hashlib
import json
from pathlib import Path
from shapely.geometry import shape, mapping, Point
from shapely import set_precision
from opencc import OpenCC
from geographic_names import refresh_geographic_digests

ROOT = Path(__file__).resolve().parents[1]
def read(path): return json.loads((ROOT / path).read_text())
def sha(path): return hashlib.sha256((ROOT / path).read_bytes()).hexdigest()
def write(path, data): (ROOT / path).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
def rounded(value):
    if isinstance(value, (tuple,list)): return [rounded(item) for item in value]
    return round(value,4) if isinstance(value,float) else value

lock_path = 'scripts/marine-reference-inputs.lock.json'
lock = read(lock_path)
assert sha(lock['path']) == lock['sha256'], 'Marine input hash changed'
raw = read(lock['path'])
features = {}
for feature in raw['features']:
    features.setdefault(feature['properties']['ne_id'], []).append(feature)
note = 'Natural Earth 1:1000万海洋地理标注参考范围，用于辨认海域位置和展布；不是海域完整水面、法定界线、领海界线或航线。各海域相互连通，参考面之间的空隙不表示海洋中断。'
output = []
cc = OpenCC('t2s')
additional = [{'name': name, 'features': [[ne_id, original]]} for ne_id, original, name in lock['atlas']]
for member in [*lock['members'], *additional]:
    for ne_id, original_name in member['features']:
        source, = features[ne_id]
        assert source['properties']['name'] == original_name, (ne_id, original_name)
        geometry = set_precision(shape(source['geometry']), 0.0001, mode='valid_output')
        assert geometry.is_valid and not geometry.is_empty and geometry.geom_type in ['Polygon', 'MultiPolygon']
        center = geometry.representative_point()
        fid = 'region-marine-ne-' + str(ne_id)
        attrs = source['properties']
        label = [round(center.x, 4), round(center.y, 4)]
        assert geometry.covers(Point(label)), fid
        properties = {
            'id':fid, 'name':member['name'], 'nameEn':source['properties']['name_en'],
            'aliases':[member['name'], source['properties']['name_en']],
            'kind':source['properties']['featurecla'], 'sourceId':'natural-earth-10m-marine-v5.1.2',
            'sourceName':original_name, 'neId':ne_id,
            'center':label,
            'geometryNote':note, 'referenceExtent':True,
        }
        if 'cardId' in member:
            properties['cardId'] = member['cardId']
        else:
            assert cc.convert(attrs['name_zh']) == member['name'], fid
            properties.update(aliases=list(dict.fromkeys([*properties['aliases'], original_name, attrs['name_zh']])),
                              bbox=rounded(geometry.bounds), rank=attrs['scalerank'], minZoom=attrs['min_label'])
        output.append({'type':'Feature', 'id':fid, 'properties':properties,
                       'geometry':{'type':geometry.geom_type,'coordinates':rounded(mapping(geometry)['coordinates'])}})

assert len({f['id'] for f in output}) == len(output)
extra = [f for f in output if 'cardId' not in f['properties']]
# Keep the search index complete without downloading all marine polygons at startup.
index_path = 'public/data/gazetteer.json'
entries = [p for p in read(index_path) if not p['id'].startswith('region-marine-ne-')]
entries.extend({k: f['properties'][k] for k in ('id','name','nameEn','aliases','kind','center','bbox','sourceId')}
               for f in extra)
(ROOT / index_path).write_text(json.dumps(entries, ensure_ascii=False, separators=(',',':'))+'\n')
refresh_geographic_digests('gazetteer.json')
labels_path = 'src/data/marine-labels.json'
labels = [{k: f['properties'][k] for k in ('id','name','nameEn','center','minZoom','rank')} for f in extra]
(ROOT / labels_path).write_text(json.dumps(labels, ensure_ascii=False, separators=(',',':'))+'\n')

output_path = 'public/data/marine-reference-regions.geojson'
(ROOT / output_path).write_text(json.dumps({'type':'FeatureCollection','features':output},ensure_ascii=False,separators=(',',':'))+'\n')
manifest = {
    'id':'natural-earth-10m-marine-v5.1.2', 'reviewedAt':'2026-12-12',
    'title':'Natural Earth · 海洋与海峡概化标注参考范围',
    'homepage':'https://www.naturalearthdata.com/downloads/10m-physical-vectors/',
    'version':lock['version'], 'license':lock['license'], 'licenseUrl':lock['licenseUrl'],
    'inputs':[{'path':lock_path,'sha256':sha(lock_path)}, {k:lock[k] for k in ['path','url','sha256']}],
    'processing':'按锁定的 NE_ID 和原始名称核对参考面，保留大洋南北分片。新增海域采用原始中文名转简体，标注位置取自面内代表点，地名表与轮廓共用同一 ID。GEOS 保拓扑量化至 0.0001°。未用点位、外接框或行政界线推测海域。',
    'limitations':note,
    'validation':{'features':len(output),'cards':len(lock['members']),'additionalAreas':len(extra),'allGeometriesValid':True,'namesAndIdsMatch':True},
    'outputs':[{'path':labels_path,'sha256':sha(labels_path)}],
    'output':{'path':output_path,'sha256':sha(output_path)},
}
for folder in ['data/research','public/data']:
    write(folder+'/marine-reference-sources.json',manifest)
print(f"Built {len(output)} verified marine reference polygons for {len(lock['members'])} objects.")
