"""Extract numeric tables from the annual NBS notices. No news HTML is published."""
import argparse
from hashlib import sha256
from html import unescape
from pathlib import Path
import json
import re
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/grain'
LOCK = 'scripts/grain-inputs.lock.json'
FEATURES = 'public/data/learning-provinces.geojson'
BINDINGS = 'src/data/feature-bindings.json'
OUTPUT = 'data/reading/explore/grain-stats.json'
NOTES = 'data/reading/explore/grain-sources.json'
URL = 'https://www.stats.gov.cn/'
hash_file = lambda name: sha256((ROOT/name).read_bytes()).hexdigest()
read = lambda name: json.loads((ROOT/name).read_text(encoding='utf8'))
args = argparse.ArgumentParser(description=__doc__)
args.add_argument('--download', action='store_true', help='Fetch missing inputs from the locked URLs')
args.add_argument('--check', action='store_true', help='Do not change tracked files')
options = args.parse_args()


def write(name, value, compact=False):
    encoded = json.dumps(value, ensure_ascii=False, allow_nan=False, indent=None if compact else 2,
                         separators=(',', ':') if compact else None) + '\n'
    if options.check:
        assert (ROOT/name).read_text(encoding='utf8') == encoded, 'Stale file: ' + name
    else:
        (ROOT/name).write_text(encoded, encoding='utf8')


def notice(year, ref):
    path = RAW / (year+'.html')
    if not path.exists() and options.download:
        assert ref['url'].startswith(URL)
        with urlopen(ref['url'], timeout=45) as response:
            data = response.read()
        assert sha256(data).hexdigest() == ref['sha256'], 'Recheck the source for '+year
        RAW.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    assert hash_file(path) == ref['sha256'], 'Changed source for '+year
    text = path.read_text(encoding='utf8')
    assert year+'年粮食产量数据的公告' in text
    tables = re.findall(r'<table\b.*?</table>', text, re.S|re.I)
    # These exact snapshots use flat table markup. Check headings before
    # interpreting any cell. Other copies later on the page are for mobile.
    def rows(table):
        def literal(cell):
            return re.sub(r'\s+', '', unescape(re.sub(r'<[^>]+>', '', cell)))
        values = [[literal(cell) for cell in re.findall(r'<td\b.*?>(.*?)</td>', row, re.S|re.I)]
                  for row in re.findall(r'<tr\b.*?</tr>', table, re.S|re.I)]
        heading = ''.join(values[0]).replace('（','(').replace('）',')')
        assert heading == '播种面积(千公顷)总产量(万吨)单位面积产量(公斤/公顷)', heading
        return [v for v in values[1:] if len(v)==4 and v[1]]
    return rows(tables[0]), rows(tables[1])


def row_values(row, error):
    area, total, unit = [float(v) if '.' in v else int(v) for v in row[1:]]
    # All three columns are published independently after rounding. Their
    # intervals must admit the identity before rounding.
    assert area > 0 and total > 0 and unit > 0
    assert (area-error)*(unit-error)/10000 <= total+error and (area+error)*(unit+error)/10000 >= total-error, row
    return [area,total,unit]


features = [f['properties'] for f in read(FEATURES)['features']]
names = {v[0]: k for k,v in read(BINDINGS).items() if len(v)==1 and v[0].startswith('province-cn-')}
assert len(names)==len(features)==34
records = []
sources = []
inputs = {name: hash_file(name) for name in (LOCK, FEATURES, BINDINGS)}
crops = ['全年粮食','夏粮','早稻','秋粮','谷物','稻谷','小麦','玉米','豆类','薯类']
for year, ref in read(LOCK).items():
    totals, data = notice(year, ref)
    assert len(data)==32 and data[0][0]=='全国总计'
    assert len(totals)==len(crops)
    error = .5 if year=='2020' else .05
    national = {}
    for row, name in zip(totals,crops):
        assert row[0].endswith(name), row[0]
        national[name] = row_values(row,error)
    assert national['全年粮食'] == row_values(data[0],error)
    provinces = {}
    for row in data[1:]:
        short = row[0]
        match = [f for f in features if f['name'].startswith(short)]
        assert len(match)==1,short
        feature = match[0]['id']
        provinces[feature] = {'id':names[feature],'name':short,'values':row_values(row,error)}
    assert len(provinces)==31 and set(names)-set(provinces)=={'province-cn-71','province-cn-81','province-cn-82'}
    for i in (0,1):
        assert abs(sum(item['values'][i] for item in provinces.values())-national['全年粮食'][i])<=32*error
        for group in (['夏粮','早稻','秋粮'],['谷物','豆类','薯类']):
            assert abs(sum(national[k][i] for k in group)-national['全年粮食'][i])<=4*error+1e-9
    records.append({'year':int(year),'national':national,'regions':provinces})
    sources.append({'title':'国家统计局 · '+year+' 年粮食产量数据公告','url':ref['url']})
    inputs['data/raw/grain/'+year+'.html']=ref['sha256']

write(OUTPUT, {'units':['千公顷','万吨','公斤/公顷'],'records':records}, compact=True)
write(NOTES, {
    'inputs':inputs, 'outputs':{OUTPUT:hash_file(OUTPUT)},
    'sources':sources+[{'title':'Natural Earth · 省级参考轮廓','url':'https://www.naturalearthdata.com/','license':'Public domain'}],
    'scope':'国家统计局各年公告表 1 和表 2。按年度公告的原始精度记录，不混用后续修订版。表 2 涵盖 31 个省级行政区。香港、澳门和台湾无对应数值。',
    'processing':'仅提取统计事实，保留原始单位。按公告地区短名逐一核对本站省级要素和知识卡片的 ID。全国值取自原表，省级加总、面积与单产乘积均按原表精度检查舍入误差。图中按指标对全部年份使用同一组阈值。',
    'script':'scripts/build-grain-data.py',
})
print('Checked',len(records)*31,'province-years and',len(crops)*len(records),'national records')
