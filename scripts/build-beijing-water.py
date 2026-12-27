"""Reproduce the published Beijing water figures from six pinned municipal PDFs."""
import argparse
import hashlib
import io
import json
from decimal import Decimal
from pathlib import Path
import re
from urllib.request import urlopen

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / 'data/raw/beijing-water'
OUTPUT = ROOT / 'data/reading/explore/beijing-water.json'
BASE = 'https://swj.beijing.gov.cn/zwgk/'
BULLETINS = {
    2021: ('202304/P020230725429520428983.pdf', '3882aa2e61f420103f20045f03376cf5f84a0b93e6d3a745ab7269f828eb6262'),
    2022: ('202307/P020230725429321354629.pdf', '4dbde7768fddca63dcf0e913811586253b3932b69522f0c903db174c0660d080'),
    2023: ('202404/P020240430629863402602.pdf', '2051b3b035df840afca27ce425e167f57622a1a86e116c26dd344f1871cbc500'),
    2024: ('202504/P020250428362976968562.pdf', 'c24ac7bfe9894d1d14fd9272032a613f46b314e84be9aa4660dba3d872db86d0'),
    2025: ('202605/P020260520541745105564.pdf', '087736b1a3feb4da4d7b1d7eedddd782d0f19419177ff10562cad0d4d0a89c9b'),
}
YEARBOOK = ('swtjnj/202608/P020260812621092343468.pdf', '76cc3dd76bd36ef7395e066052a78a45d9a75efcc0f0212771bf1ae0fcaf8305')


def read_file(path, url, expected, download):
    if path.exists():
        data = path.read_bytes()
    elif download:
        with urlopen(url, timeout=90) as source:
            data = source.read()
    else:
        raise FileNotFoundError(f'Missing {path.name}. Run with --download to fetch the pinned PDFs.')
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'{path.name} has changed. Review the new edition before rebuilding.')
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return PdfReader(io.BytesIO(data))


def hundredths(value):
    units = Decimal(value) * 100
    if not units.is_finite() or units != int(units) or units < 0:
        raise ValueError(value)
    return int(units)


def column(text, label):
    match = re.search(re.escape(label) + r'(\d+(?:\.\d+)?)亿', text)
    if not match:
        raise ValueError('Missing quantity for ' + label)
    return hundredths(match[1])


def bulletin(reader, year):
    page, next_page = (re.sub(r'\s+', '', reader.pages[i].extract_text()) for i in (15, 16))
    if f'{year}年全市水资源配置总量' not in page:
        raise ValueError(f'Wrong bulletin for {year}')
    total = column(page, '水资源配置总量为')
    sources = [column(page, key) for key in ('地表水', '地下水', '再生水', '南水北调水')]
    uses = [column(page, key) for key in ('农业用水', '工业用水', '生活用水', '人工生态环境补水')]
    reused = next_page.split(f'{year}年全市再生水', 1)[1].split('（五）', 1)[0]
    river = column(reused, '河湖补水量')
    if (abs(sum(sources) - total) > 1 or abs(sum(uses) - total) > 1 or
            column(reused, '利用量') != sources[2] or river > sources[2]):
        raise ValueError(f'Check water accounts for {year}')
    return dict(year=year, total=total, supply=sources, uses=uses, river=river)


def reservoir_series(reader):
    lines = [re.sub(r'\s+', '', line) for line in reader.pages[2].extract_text().splitlines()]
    if not any('2021年2022年2023年2024年2025年' in line for line in lines):
        raise ValueError('Unexpected reporting years')
    rows = {}
    for key, label in [('inflow', '全市大中型水库可利用来水量'), ('stock', '年末大中型水库蓄水量')]:
        index = next(i for i, line in enumerate(lines) if line.startswith(label))
        for offset, (name, place) in enumerate([('密云水库', 'miyun'), ('官厅水库', 'guanting')], 1):
            line = lines[index + offset]
            if name not in line:
                raise ValueError(f'{name} missing after {label}')
            values = [hundredths(v) for v in re.findall(r'\d+\.\d{2}', line.split('立方米')[1])]
            if len(values) != len(BULLETINS):
                raise ValueError(f'{name} {label}: incomplete time series')
            rows.setdefault(place, {})[key] = values
    return rows


def build(download):
    inputs = {'scripts/build-beijing-water.py': hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
    records, refs = [], []
    for year, (url, digest) in BULLETINS.items():
        path = CACHE / f'bulletin-{year}.pdf'
        inputs[path.relative_to(ROOT).as_posix()] = digest
        url = BASE + 'szygb/' + url
        reader = read_file(path, url, digest, download)
        records.append(bulletin(reader, year))
        refs.append(dict(title=f'北京市水务局 · {year} 年度水资源公报，第 12～13 页', url=url))
    path = CACHE / 'yearbook-2025.pdf'
    url, digest = YEARBOOK
    inputs[path.relative_to(ROOT).as_posix()] = digest
    series = reservoir_series(read_file(path, BASE + url, digest, download))
    refs.append(dict(title='北京市水务局 · 2025 年北京市水务统计年鉴，表 1 及指标解释', url=BASE + url))
    return dict(
        annual=records, reservoirs=series, sources=refs, inputs=inputs,
        processing=[
            '北京市水务局公开的年度统计数值，按原表保留至 0.01 亿立方米，以百万立方米为整数单位存放。原文件不随站点提供。',
            '水源、用途和再生水补给河湖的水量取自各年水资源公报。按公报总量计算占比，保留分项的取整差额。用途为含输水损失的毛用水量。',
            '密云、官厅两库的可利用来水量和年末蓄水量取自 2025 年水务统计年鉴表 1。统计包括调水。年鉴注 8 说明配置量等指标与公报口径有别，未用年鉴替换公报的分项。',
        ])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download', action='store_true', help='fetch missing PDFs')
    parser.add_argument('--check', action='store_true', help='verify the published data without rewriting it')
    args = parser.parse_args()
    output = json.dumps(build(args.download), ensure_ascii=False, indent=2) + '\n'
    if args.check:
        if OUTPUT.read_text(encoding='utf-8') != output:
            raise SystemExit('Rebuild the Beijing water series.')
    else:
        OUTPUT.write_text(output, encoding='utf-8')
    print('Verified five annual water accounts and ten reservoir records from six official PDFs.')
