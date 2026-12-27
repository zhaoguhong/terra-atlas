#!/usr/bin/env python3
"""Encode two complete CO-OPS station years without losing any millimetres.

Python 3.10+, standard library. Run with --fetch to request missing raw
files, then --check to compare a rebuild to the published data. New NOAA
datum epochs or revisions require an explicit review before refreshing locks.
"""
import argparse
from base64 import b64encode
from datetime import datetime, timedelta
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
from struct import pack
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/sea-level'
OUT = ROOT / 'data/reading/explore/sea-level.json'
ACCESSED = '2026-12-26'
STATIONS = [('9414290', '旧金山', 'San Francisco'), ('8443970', '波士顿', 'Boston')]
YEAR = 2022
START = datetime(YEAR, 1, 1)
HOURS = (datetime(YEAR + 1, 1, 1) - START).days * 24
LEVEL = 30  # centimetres above each station's own 1983–2001 MHHW
LOCKS = {
    '8443970-datums.json': '1be5e5d22f3e210a51696ad825624e9daac9081010e0a3224992ccbed74e3ae1',
    '8443970-hourly_height-2022.json': '42b5432193ce71eb9640696af254c16dc4583b2193ee5536b91ce074c81d0675',
    '8443970-metadata.json': '975508d05de341099b730a71f17e4e8eed6af69fa0636124c6b16fb107df114b',
    '8443970-predictions-2022.json': 'f7048da30958850c3aaaae455557b1adb82f4cce0f998d167ab8e0f0882eb28a',
    '9414290-datums.json': '7b5d1b79efb7656499fd91508fec05bce539f1eec177f42456ac6aa4b1b4c79f',
    '9414290-hourly_height-2022.json': '295e1593ca0a3322a1fcf2f4be40aa66377d2bf4d723adde9a03b64cd8e21836',
    '9414290-metadata.json': '23d1c617cdb91ed6b8f8082406cf1bb0d5e64d32f717bc6efcbf02d9d67c16a4',
    '9414290-predictions-2022.json': 'ae758da28248e48c86999a6f136b65eea98d7a22de86164a9838a6ba733498b7',
}
BASE = 'https://api.tidesandcurrents.noaa.gov/'
DOC = BASE + 'api/prod/'
DATUM = 'https://tidesandcurrents.noaa.gov/datum_options.html'
HARMONIC = 'https://tidesandcurrents.noaa.gov/about_harmonic_constituents'


def source(title, url, version, processing):
    return dict(title='NOAA CO-OPS · ' + title, url=url, accessedAt=ACCESSED,
                license='Public domain', licenseUrl='https://oceanservice.noaa.gov/about/faq.html',
                inputVersion=version, processing=processing)


def read(name, url, fetch):
    path = RAW / name
    download = fetch and not path.exists()
    if download:
        with urlopen(url, timeout=60) as response:
            raw = response.read()
    else:
        raw = path.read_bytes()
    if sha256(raw).hexdigest() != LOCKS[name]:
        raise ValueError(f'NOAA file changed; review before use: {name}')
    if download:
        RAW.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
    return json.loads(raw, parse_float=Decimal)


def mm(metres):
    value = Decimal(metres) * 1000
    if not value.is_finite() or value != int(value):
        raise ValueError(f'Unexpected millimetre value {value}')
    return int(value)


def timeline(rows, observed):
    if len(rows) != HOURS:
        raise ValueError('Incomplete station year')
    values = []
    for i, row in enumerate(rows):
        stamp = (START + timedelta(hours=i)).strftime('%Y-%m-%d %H:%M')
        if row['t'] != stamp or not row['v']:
            raise ValueError(f'Missing or non-hourly value at {stamp}')
        # CO-OPS hourly_height flags are inferred and outside expected limits.
        if observed and row['f'] != '0,0':
            raise ValueError(f'Flagged observation at {stamp}: {row["f"]}')
        values.append(mm(row['v']))
    return values


def encode(values):
    return b64encode(pack(f'<{HOURS}h', *values)).decode('ascii')


def station(number, label, english, refs, fetch):
    query = DOC + f'datagetter?begin_date={YEAR}0101&end_date={YEAR}1231&station={number}&product='
    options = '&datum=MHHW&time_zone=gmt&units=metric&format=json&application=TerraAtlas'
    loc = BASE + 'mdapi/prod/webapi/stations/' + number
    observed_url = query + 'hourly_height' + options
    predicted_url = query + 'predictions&interval=h' + options
    station_url = loc + '.json'
    datum_url = loc + '/datums.json?units=metric'
    metadata = read(number+'-metadata.json', station_url, fetch)['stations'][0]
    levels = read(number+'-datums.json', datum_url, fetch)
    series = read(f'{number}-hourly_height-{YEAR}.json', observed_url, fetch)
    predicted = read(f'{number}-predictions-{YEAR}.json', predicted_url, fetch)
    if metadata['id'] != number or metadata['name'] != english or series['metadata']['id'] != number:
        raise ValueError(f'Station mismatch: {number}')
    if levels['epoch'] != '1983-2001' or levels['units'] != 'meters':
        raise ValueError(f'Datum mismatch: {number}')
    datums = {item['name']: mm(item['value']) for item in levels['datums']}
    if datums['MHW'] - datums['MLW'] != datums['MN']:
        raise ValueError(f'Mean range mismatch: {number}')
    obs = timeline(series['data'], True)
    pred = timeline(predicted['predictions'], False)
    refs.extend([
        source(label+'站已核验逐时水位', observed_url, f'{number} hourly_height / {YEAR} GMT / MHHW',
               '仅收录完整、未标为推算或越出预期范围的整点原值。米换算为整数毫米。'),
        source(label+'站逐时天文潮预报', predicted_url, f'{number} predictions / h / {YEAR} GMT / MHHW',
               '与实测逐时对齐，只用于逐点对读，不参与越线计数。'),
        source(label+'站位置', station_url, f'{number} station metadata / {ACCESSED}',
               '采用站点的经纬度，不代指港区或城市范围。'),
        source(label+'站潮位基准', datum_url, f'{number} tidal datums / 1983–2001 / metric',
               '取 MN 平均潮差，计算 MHHW 与 MSL 之间的高度差。'),
    ])
    counts = [sum(v + lift*10 > LEVEL*10 for v in obs) for lift in [0, 40, 41, 100]]
    print(english, 'hours above +30 cm after lifts 0/40/41/100 cm', counts)
    return dict(number=number, name=label, coordinates=[float(metadata[k]) for k in ('lng', 'lat')],
                meanRangeMm=datums['MN'], mhhwAboveMslMm=datums['MHHW'] - datums['MSL'],
                observed=encode(obs), predicted=encode(pred))


def generate(fetch):
    refs = [
        source('验潮数据产品', DOC, 'Data API，hourly_height 与 predictions',
               '选用核验后的整点水位与同年逐时潮汐预报，统一 GMT、公制和当地 MHHW。'),
        source('逐时数据与质量标志', DOC+'responseHelp.html', 'Hourly Height / I, L',
               '核对时间、读数与推算及越出预期范围两个数据标志。'),
        source('各潮位基准的定义', DATUM, 'Tidal Datums / MHHW, MSL, MN',
               '解释平均高高潮面、平均海平面与平均潮差。'),
        source('如何推算天文潮', HARMONIC, 'About Harmonic Constituents',
               '说明利用分潮的振幅和相位计算潮高的过程。'),
    ]
    stations = [station(*s, refs, fetch) for s in STATIONS]
    return dict(year=YEAR, hours=HOURS, referenceCm=LEVEL, stations=stations,
                processing=(
                    'NOAA CO-OPS 两站各取 2022 年 1 月 1 日 00 时至 12 月 31 日 23 时的 8760 个整点，'
                    '统一为格林尼治时间。两站每个整点均有核验值，推算标志和限值标志均为 0。'
                    '零点为各站 1983–2001 年平均高高潮面（MHHW）。observed 和 predicted 依次为'
                    '实测和天文潮预报，均以小端 16 位有符号整数毫米按时序存储，使用 Base64 编码。'
                    '假设实测序列各时刻都加上相同高度，逐点统计严格高于当地 MHHW 以上 30 厘米的整点数。'
                    '预报值不参加计数。30 厘米为本站教学参考，没有采用当地警戒线。'
                    '未模拟风浪、潮汐、岸线与地面条件随海面变化的响应，不能据此推测淹没范围。'
                ), sources=refs, inputs={f'data/raw/sea-level/{k}': v for k, v in LOCKS.items()})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch', action='store_true', help='request missing files using NOAA APIs')
    parser.add_argument('--check', action='store_true', help='compare generated data without writing it')
    args = parser.parse_args()
    document = generate(args.fetch)
    payload = (json.dumps(document, ensure_ascii=False, indent=2)+'\n').encode()
    if args.check:
        if OUT.read_bytes() != payload:
            raise SystemExit('Rebuild sea-level.json')
    else:
        OUT.write_bytes(payload)
    print(len(payload), 'bytes')
