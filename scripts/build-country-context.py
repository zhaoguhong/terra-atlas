"""Build small country context tables from attributed, cached public data."""
import hashlib
import html
import json
import re
import tarfile
from pathlib import Path
from country_languages import LABELS, parse_languages
from china_presentation import country_properties, PRESENTATION_NOTE

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw'
PUBLIC = ROOT / 'public/data'
RESEARCH = ROOT / 'data/research'
COMMIT = '144d6977b2b01ac1cbd220de754c0a005616760b'
ARCHIVE_HASH = '3e70c3008d32b670e6eb7be3f93f03b4a6ce368258a21d3d09f5d47409b41ece'
def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def normal(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())
countries = json.loads((PUBLIC/'countries.geojson').read_text())['features']
names = {}
for f in countries:
    p=f['properties']
    for n in [p['nameEn'], *p.get('aliases', [])]:
        if normal(n):names[normal(n)]=p
name_aliases = {
    'United States':'country-usa','Congo, Democratic Republic of the':'country-cod',
    'Congo, Republic of the':'country-cog','Cote d\'Ivoire':'country-civ',
    'Korea, North':'country-prk','Korea, South':'country-kor','Burma':'country-mmr',
    'Czechia':'country-cze','The Bahamas':'country-bhs','The Gambia':'country-gmb',
    'Timor-Leste':'country-tls','Holy See (Vatican City)':'country-vat',
    'Cabo Verde':'country-cpv','Curacao':'country-cuw','Eswatini':'country-swx',
    'North Macedonia':'country-mkd','Sao Tome and Principe':'country-stp',
}
by_id={f['properties']['id']:f['properties'] for f in countries}
for name, id in name_aliases.items():
    if id in by_id:names[normal(name)]=by_id[id]

# The snapshot sometimes has no short form, or the short form is ambiguous.
# Check the source file and the full name together, never the token "none".
# For the two entries without a full name, also check the seat of government.
verified_entries = {
    'africa/cf.json': ('country-cog', 'Republic of the Congo', 'Brazzaville'),
    'africa/cg.json': ('country-cod', 'Democratic Republic of the Congo', 'Kinshasa'),
    'africa/ct.json': ('country-caf', 'Central African Republic', 'Bangui'),
    'africa/iv.json': ('country-civ', "Republic of Côte d'Ivoire", 'Yamoussoukro'),
    'africa/sh.json': ('country-shn', 'Saint Helena, Ascension, and Tristan da Cunha', 'Jamestown'),
    'australia-oceania/fm.json': ('country-fsm', 'Federated States of Micronesia', 'Palikir'),
    'central-america-n-caribbean/dr.json': ('country-dom', 'Dominican Republic', 'Santo Domingo'),
    'central-america-n-caribbean/tb.json': ('country-blm', 'Overseas Collectivity of Saint Barthelemy', 'Gustavia'),
    'central-america-n-caribbean/vq.json': ('country-vir', 'Virgin Islands', 'Charlotte Amalie'),
    'middle-east/ae.json': ('country-are', 'United Arab Emirates', 'Abu Dhabi'),
    'south-america/fk.json': ('country-flk', 'Falkland Islands (Islas Malvinas)', 'Stanley'),
}

archive=RAW/'factbook-144d6977.tar.gz'
assert digest(archive)==ARCHIVE_HASH, 'Factbook snapshot hash mismatch'
records=[]
unmatched=[]
with tarfile.open(archive) as tar:
    for member in tar.getmembers():
        if not member.isfile() or not member.name.endswith('.json') or '/meta/' in member.name:continue
        d=json.load(tar.extractfile(member))
        government=d.get('Government',{})
        country=government.get('Country name',{})
        short=html.unescape(country.get('conventional short form',{}).get('text',''))
        source_file=member.name.split('/',1)[1]
        if source_file in verified_entries:
            destination,expected_name,seat=verified_entries[source_file]
            full=html.unescape(country.get('conventional long form',{}).get('text',''))
            assert (short if full=='none' else full)==expected_name,source_file
            assert government['Capital']['name']['text'].split(' (')[0]==seat,source_file
            p=by_id[destination]
        else:
            p=names.get(normal(short)) if short and short!='none' else None
        language=d.get('People and Society',{}).get('Languages',{})
        text=language.get('Languages',{}).get('text',language.get('text',''))
        if not text:continue
        if not p:
            unmatched.append({'sourceName':short,'file':member.name});continue
        text=html.unescape(re.sub('<[^>]+>',' ',text)).strip()
        # Do not import disputed regional official-status descriptions into the learning UI.
        text=text.split('; note -')[0]
        text=re.sub(r'\bofficial\b', 'source-described status', text, flags=re.I)
        languages, untranslated, entries = parse_languages(text)
        years=re.findall(r'\b((?:19|20)\d{2})\b',text)
        records.append({'countryId':p['id'],'iso3':p['id'].removeprefix('country-').upper(),'name':p.get('sourceName',p['name']),
            'languages':languages,'untranslatedEntries':untranslated,'sourceEntries':entries,'sourceText':text,'year':int(years[-1]) if years else None,
            'period':f'{years[-1]}年资料' if years else '条目未注明语言统计年份',
            'sourceId':'factbook-language-snapshot','sourceUrl':f'https://github.com/factbook/factbook.json/blob/{COMMIT}/'+member.name.split('/',1)[1]})
assert all(r['languages'] or r['untranslatedEntries'] for r in records), 'Empty language display'
assert len(records)==230, f'Unexpected language coverage in the pinned snapshot: {len(records)}'
assert {row[0] for row in verified_entries.values()}.issubset(r['countryId'] for r in records)
duplicates={r['countryId'] for r in records if sum(x['countryId']==r['countryId'] for x in records)>1}
assert not duplicates, [(r['countryId'],r['sourceUrl']) for r in records if r['countryId'] in duplicates]
language_output={'title':'国家与地区语言概览','snapshot':COMMIT,'categories':[{'id':id,'name':name} for id,name,_ in LABELS],
    'note':'资料列举的语言并不代表所有居民使用，也不是官方语言法律清单。地图上的语言参考点另来自Glottolog，不能据点位推算使用人口或精确边界。',
    'countries':sorted((country_properties(row) for row in records),key=lambda r:r['countryId']),'presentationNote':PRESENTATION_NOTE}
write(PUBLIC/'learning-country-languages.json',language_output)

# The WDI unit code and Natural Earth ADM0_A3 usually agree. These three
# exceptions are individual reporting units verified in the two source files.
wdi_code_by_country = {'country-sds': 'SSD', 'country-psx': 'PSE', 'country-kos': 'XKX'}
country_by_code = {wdi_code_by_country.get(id, id.removeprefix('country-').upper()): id for id in by_id}
assert len(country_by_code) == len(by_id)
scope_notes = {
    'country-psx': '世界银行此项的统计范围为约旦河西岸和加沙地带（West Bank and Gaza）。',
    'country-jey': '世界银行按海峡群岛合并统计泽西与根西，此处没有泽西单列值。',
    'country-ggy': '世界银行按海峡群岛合并统计泽西与根西，此处没有根西单列值。',
}
stats = {id: {'countryId': id, 'iso3': code, 'name': by_id[id].get('sourceName', by_id[id]['name']), 'population': None,
              'urbanPercent': None, 'year': 2024} for code, id in country_by_code.items()}
indicators = [
    ('SP.POP.TOTL', 'population', 'd6e16192cdf34009fffa8dfa042362b36c96690d86bc7e68c4b0d2de3d9e66ec'),
    ('SP.URB.TOTL.IN.ZS', 'urbanPercent', '67991a886d6b8478b496f7a7fa61772d64c2d714fb3bd0ec823a6fc6ec467a10'),
]
indicator_sources=[]
for indicator, key, expected_hash in indicators:
    path=RAW/(indicator+'-2024.json')
    assert digest(path) == expected_hash, f'{indicator}: unexpected WDI snapshot'
    d=json.loads(path.read_text())
    assert len(d)==2 and int(d[0]['pages'])==1 and len(d[1])==int(d[0]['total'])
    seen = set()
    for row in d[1]:
        code = row['countryiso3code']
        assert row['date'] == '2024' and row['indicator']['id'] == indicator
        id = country_by_code.get(code)
        if id is None:
            continue
        assert id not in seen, f'{indicator}: duplicate WDI code {code}'
        seen.add(id)
        stats[id][key]=row['value']
    assert set(wdi_code_by_country).issubset(seen)
    indicator_sources.append({'id':'worldbank-'+indicator,'title':'World Bank WDI · '+indicator,
        'url':f'https://api.worldbank.org/v2/country/all/indicator/{indicator}?date=2024&format=json&per_page=20000',
        'homepage':f'https://data.worldbank.org/indicator/{indicator}','period':'2024','version':d[0].get('lastupdated'),
        'license':'CC BY 4.0','licenseUrl':'https://datacatalog.worldbank.org/public-licenses',
        'inputPath':str(path.relative_to(ROOT)),'inputSha256':expected_hash,
        'processing':'提取2024年记录，按统计单元代码与地图要素明确连接，包括 SSD→SDS、PSE→PSX、XKX→KOS。海峡群岛 CHI 合计不拆分至泽西或根西，其他区域汇总不分摊。缺失保留为空，城镇定义因国家而异。'})
rows = [country_properties(row) for row in stats.values() if row['population'] is not None or row['urbanPercent'] is not None]
write(PUBLIC/'learning-country-indicators.json',{'year':2024,'note':'人口为年度估计。城镇人口占比按各国家与地区的城镇定义统计，跨地区比较须留意口径差异。与GHS-POP2020空间格网时期不同。'+PRESENTATION_NOTE,'scopeNotes':scope_notes,'countries':rows,'presentationNote':PRESENTATION_NOTE})
sources=[{'id':'factbook-language-snapshot','title':'CIA World Factbook · 历史国家语言资料（固定镜像快照）',
    'url':f'https://github.com/factbook/factbook.json/tree/{COMMIT}',
    'originalProvider':'CIA World Factbook','originalHomepage':'https://www.cia.gov/the-world-factbook/',
    'retirementNotice':'https://www.cia.gov/stories/story/spotlighting-the-world-factbook-as-we-bid-a-fond-farewell/',
    'version':COMMIT,'period':'条目各自注明年份；未注明保留未知，不视为2026现状',
    'license':'Public domain / mirror CC0 1.0','licenseUrl':f'https://github.com/factbook/factbook.json/blob/{COMMIT}/LICENSE.md',
    'inputPath':'data/raw/factbook-144d6977.tar.gz','inputSha256':ARCHIVE_HASH,
    'processing':'按括号之外的逗号和分号保留原文列举；仅对完整名称明确匹配中文标签，未匹配的名称及混合陈述保留为可见原文条目。词源说明和克里奥尔名称不映射为其词源语言；保留原文顺序与逐项摘录。按名称和已核实别名连接。对原先无法匹配的 11 条资料，逐项核对快照文件名、长名或短名、政府驻地和地图单元 ID。标签不代表法定地位、语言比例或地区边界；去除未核实的地区官方地位备注。'}]+indicator_sources
artifacts=[{'path':'/data/'+name,'sha256':digest(PUBLIC/name),'size':(PUBLIC/name).stat().st_size} for name in ['learning-country-languages.json','learning-country-indicators.json']]
manifest={'reviewedAt':'2026-12-12','sources':sources,'artifacts':artifacts,'coverage':{'languages':len(records),'indicators':len(rows),'population':sum(r['population'] is not None for r in rows),'urbanPercent':sum(r['urbanPercent'] is not None for r in rows),'mapUnits':len(by_id)}}
write(RESEARCH/'country-context-sources.json',manifest);write(PUBLIC/'country-context-sources.json',manifest)
write(RESEARCH/'country-context-validation.json',{'status':'passed','languageRecords':len(records),'verifiedSourceFiles':{path:row[0] for path,row in verified_entries.items()},'unmatchedSourceNames':unmatched,'checks':['fixed snapshot SHA256','unique exact country connections','verified file, name and capital for short-name exceptions','unknown years preserved','both 2024 WDI snapshot hashes and indicator IDs','single WDI reporting unit per map ID','World Bank aggregates omitted','null is not zero','whole-label translations preserve source order','untranslated and mixed entries remain visible','no empty language display'],'artifacts':artifacts})
print(f'Country context: {len(records)} language records, {len(stats)} country contexts; {len(unmatched)} source entries have no matching map unit.')
