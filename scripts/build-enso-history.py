"""Prepare or check CPC's historical ONI article extract (Python 3.10+).

Use --download to fetch missing originals, then run with no options to
rebuild. --check also works offline without raw data. CPC appends new rows
monthly, so the public input locks refer to canonical, fixed date slices.
Never silently adopt revisions to the historical period.
"""
import argparse
from decimal import Decimal
from hashlib import sha256
from itertools import groupby
import json
from pathlib import Path
import re
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/enso-history'
META = ROOT / 'data/reading/explore/enso-history.json'
OUT = ROOT / 'src/components/reading-labs/EnsoHistoryData.json'
INPUTS = [
    ('oni.ascii.txt', 'oni-1950-2025.txt'),
    ('detrend.nino34.ascii.txt', 'monthly-194912-202601.txt'),
    ('oni-v6.html', 'episodes-1950-2025.txt'),
]
N = 76*12
SEASONS = 'DJF JFM FMA MAM AMJ MJJ JJA JAS ASO SON OND NDJ'.split()


def name(file):
    return file.relative_to(ROOT).as_posix()


def digest(data):
    return sha256(data).hexdigest()


def verify(data, key, locks):
    if digest(data) != locks[key]:
        raise ValueError(f'{key} differs from the reviewed historical slice')


def extract(source, raw):
    if source == 'oni-v6.html':
        html = raw.decode('latin-1')
        assert 'ERSSTv6' in html and '5 consecutive overlapping seasons' in html
        years = re.findall(r'<strong>(\d{4})</strong>', html)
        assert years[:76] == [str(y) for y in range(1950, 2026)]
        cells = re.findall(r'<span style="color:(red|blue|black)">(?:<strong>)?'
                           r'<font [^>]+>(-?\d+\.\d)</font>', html)
        assert len(cells) >= N
        lines = [f'{1950+i//12} {SEASONS[i%12]} {v} {c}' for i,(c,v) in enumerate(cells[:N])]
    else:
        limit = N if source == 'oni.ascii.txt' else N+2
        lines = [' '.join(r.split()) for r in raw.decode('ascii').splitlines()[1:limit+1]]
        assert len(lines) == limit
    return ('\n'.join(lines)+'\n').encode('ascii')


def scaled(value, factor=100):
    v = Decimal(value)*factor
    assert v == int(v)
    return int(v)


def transform(parts):
    seasons, months, table = [[s.split() for s in text.decode('ascii').splitlines()] for text in parts]
    output = dict(first=1950, last=2025, monthly=[], index=[], labels=[], phase='')
    for i,(y,m,t,b,v) in enumerate(months):
        assert (int(y)-1950)*12+int(m) == i
        assert abs(scaled(t)-scaled(b)-scaled(v)) <= 1
        output['monthly'].append(scaled(v))
    for i,(official,classified) in enumerate(zip(seasons,table,strict=True)):
        three,y,_,v = official
        year,season,value,color = classified
        assert int(y) == int(year) == 1950+i//12 and three == season == SEASONS[i%12]
        output['index'].append(scaled(v))
        output['labels'].append(scaled(value,10))
        output['phase'] += {'red':'W','blue':'C','black':'.'}[color]
    return output


def validate(data):
    assert (data['first'],data['last']) == (1950,2025)
    monthly, oni = data['monthly'],data['index']
    labels, phase = data['labels'],data['phase']
    assert len(monthly) == N+2 and len(oni) == len(labels) == len(phase) == N
    for i,value in enumerate(oni):
        assert -300 < value < 300 and abs(value-10*labels[i]) <= 5
        assert abs(round(sum(monthly[i:i+3])/3)-value) <= 1
        assert phase[i] in '.WC'
        if phase[i] == 'W':
            assert labels[i] >= 5
        if phase[i] == 'C':
            assert labels[i] <= -5
    for color,run in groupby(phase):
        assert color == '.' or len(list(run)) >= 5
    for y,month,expected,tag in [(1950,1,-132,'C'),(1973,12,-204,'C'),(1997,12,237,'W'),
            (1998,7,-63,'C'),(2015,12,259,'W'),(2016,7,-19,'.'),(2025,12,-60,'.')]:
        i = (y-1950)*12+month-1
        assert (oni[i],phase[i]) == (expected,tag)
    assert monthly[575:578] == [242,236,233]
    assert phase[567:581] == '.'+'W'*12+'.'
    assert phase[776:798] == '.'+'W'*20+'.'


def main():
    if not __debug__:
        raise RuntimeError('Run without -O to keep integrity checks enabled.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--download', action='store_true')
    args = parser.parse_args()
    meta = json.loads(META.read_bytes())
    key = name(OUT)
    if args.check:
        payload = OUT.read_bytes()
        verify(payload, key, meta['outputs'])
        validate(json.loads(payload))
    parts = []
    locks = {}
    for i,(source,destination) in enumerate(INPUTS):
        original, cutoff = RAW/source, RAW/destination
        if not original.exists() and args.download:
            with urlopen(meta['sources'][i]['url'], timeout=60) as response:
                raw = response.read()
        elif original.exists():
            raw = original.read_bytes()
        else:
            raw = None
        if raw is None and args.check and not cutoff.exists():
            continue
        part = extract(source,raw) if raw else cutoff.read_bytes()
        verify(part,name(cutoff),meta['inputs'])
        if cutoff.exists():
            verify(cutoff.read_bytes(),name(cutoff),meta['inputs'])
        if raw:
            locks[source] = digest(raw)
        if args.download or not args.check:
            RAW.mkdir(parents=True,exist_ok=True)
            if raw and not original.exists():
                original.write_bytes(raw)
            cutoff.write_bytes(part)
        parts.append(part)
    if len(parts) == len(INPUTS):
        data = transform(parts)
        validate(data)
        if args.check:
            assert data == json.loads(payload)
        else:
            encoded = (json.dumps(data,separators=(',',':'))+'\n').encode('ascii')
            OUT.write_bytes(encoded)
            meta['outputs'] = {key:digest(encoded)}
            META.write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    if locks and (args.download or not args.check):
        (RAW/'sha256.json').write_text(json.dumps(locks,indent=2)+'\n',encoding='utf-8')
    print('NOAA CPC ERSSTv6 · 914 monthly anomalies and 912 ONI seasons checked')


if __name__ == '__main__':
    main()
