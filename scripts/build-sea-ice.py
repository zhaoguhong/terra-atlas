"""Check or regenerate the monthly NSIDC Sea Ice Index observations.

Python 3.10+, standard library only. Without flags, use the 24 cached CSVs.
--download obtains missing CSVs over HTTPS. --check verifies the published
matrix against the lock and any available raw data, without writing outputs.
Annual appends upstream are allowed only if the complete selected subset
still matches its own SHA-256 (including dataset identifiers and units).
"""
import argparse
import csv
import hashlib
import io
import json
from decimal import Decimal
from pathlib import Path
from statistics import linear_regression, mean
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/reading/explore/sea-ice.json'
LOCK = ROOT / 'data/reading/explore/sea-ice-sources.json'
RAW = ROOT / 'data/raw/sea-ice/g02135-v4'
HOST = 'https://noaadata.apps.nsidc.org/NOAA/G02135/'
FIRST, LAST = 1979, 2025
YEARS = list(range(FIRST, LAST + 1))
GAPS = {(1987, 12), (1988, 1)}


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def encode(value, compact=False):
    options = {'separators': (',', ':')} if compact else {'indent': 2}
    return (json.dumps(value, ensure_ascii=False, allow_nan=False, **options) + '\n').encode()


def extract(raw, pole, month):
    reader = csv.DictReader(io.StringIO(raw.decode('ascii')), skipinitialspace=True)
    assert reader.fieldnames == ['year', 'mo', 'source_dataset', 'region', 'extent', 'area']
    rows = {}
    for r in reader:
        year = int(r['year'])
        if not FIRST <= year <= LAST:
            continue
        assert r['region'] == pole and int(r['mo']) == month and year not in rows
        value = Decimal(r['extent'])
        source = r['source_dataset']
        if (year, month) in GAPS:
            assert value == -9999 and source == '-9999'
            number = None
        else:
            expected = 'NSIDC-0803' if year == 2025 else 'NSIDC-0051'
            if (pole, year, month) == ('S', 2024, 5):
                expected = 'NSIDC-0051,NSIDC-0081'
            assert source == expected
            assert 0 < value < 25 and value * 100 == int(value * 100)
            number = int(value * 100)  # million km² to ten thousand km²
        rows[year] = [year, month, pole, source, number]
    assert sorted(rows) == YEARS
    subset = {'unit': '10000 km2', 'extent': [rows[yr] for yr in YEARS]}
    return [rows[yr][-1] for yr in YEARS], digest(encode(subset, True))


def verify(matrix):
    for name in ['north', 'south']:
        table = matrix[name]
        assert len(table) == 12 and all(len(r) == len(YEARS) for r in table)
        for m, row in enumerate(table, 1):
            for y, val in zip(YEARS, row):
                assert (val is None) == ((y, m) in GAPS)
                assert val is None or isinstance(val, int) and 0 < val < 2500
    sep = matrix['north'][8]
    assert sep[0] == 705 and sep[-1] == 475 and min(sep) == 357
    assert matrix['north'][7][1987-FIRST] == 763  # missing area, valid extent
    assert matrix['south'][8][-1] == 1764
    assert matrix['north'][2][-1] == 1412 and matrix['south'][2][-1] == 300
    assert mean(sep[:10]) == 721.2 and mean(sep[-10:]) == 458.3
    assert round(linear_regression(YEARS, sep).slope * 10, 1) == -76.1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    article = json.loads(DEST.read_bytes())
    previous = json.loads(LOCK.read_bytes()) if LOCK.exists() else None
    if args.check and previous is None:
        raise ValueError('Missing Sea Ice Index input lock')
    matrix = {'first': FIRST, 'last': LAST, 'normal': [1981, 2010], 'unit': '万平方千米',
              'north': [], 'south': []}
    files = {}
    count = 0
    for side in ['north', 'south']:
        pole = side[0].upper()
        for month in range(1, 13):
            name = f'{pole}_{month:02d}_extent_v4.0.csv'
            url = HOST + side + '/monthly/data/' + name
            target = RAW / name
            if not target.exists() and args.check and not args.download:
                matrix[side].append(article['series'][side][month-1])
                continue
            fresh = not target.exists() and args.download
            if fresh:
                with urlopen(url, timeout=45) as response:
                    raw = response.read()
            else:
                raw = target.read_bytes()
            data, subset = extract(raw, pole, month)
            files[name] = {'url': url, 'sha256': digest(raw), 'subsetSha256': subset}
            if previous is not None:
                lock = previous['files'][name]
                assert lock['url'] == url and lock['subsetSha256'] == subset, name
                if lock['sha256'] != digest(raw):
                    print(name, 'full file changed, selected rows identical')
            if fresh:
                target.parent.mkdir(exist_ok=True, parents=True)
                target.write_bytes(raw)
            count += 1
            matrix[side].append(data)
    verify(matrix)
    matrix_hash = digest(encode(matrix, True))
    if previous is None:
        assert count == 24
        lock = {'title': 'Sea Ice Index, Version 4', 'dataset': 'G02135', 'accessed': '2026-12-26',
                'doi': '10.7265/a98x-0f50', 'variable': 'extent', 'sourceUnit': 'million km2',
                'yearRange': [FIRST, LAST], 'files': files, 'seriesSha256': matrix_hash}
        LOCK.write_bytes(encode(lock))
    else:
        assert previous['seriesSha256'] == matrix_hash and len(previous['files']) == 24
    refs = {LOCK.relative_to(ROOT).as_posix(): digest(LOCK.read_bytes())}
    if args.check:
        assert article['inputs'] == refs and article['series'] == matrix
    else:
        article['inputs'] = refs
        article['series'] = matrix
        # Keep a single readable row for each month.
        rows = [encode(row, True).decode().strip() for side in ['north','south'] for row in matrix[side]]
        blob = encode(article).decode()
        for side, offset in [('north', 0), ('south', 12)]:
            expanded = json.dumps(matrix[side], indent=2).replace('\n','\n    ')
            blob = blob.replace(expanded, '[\n      '+',\n      '.join(rows[offset:offset+12])+'\n    ]')
        DEST.write_text(blob, encoding='utf-8')
    print(f'Verified 1124 monthly extent values and 4 gaps, {count}/24 raw files, {matrix_hash}')


if __name__ == '__main__':
    main()
