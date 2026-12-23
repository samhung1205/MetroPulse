"""Offline, read-only verification against the historical ETL inventory."""
import csv
import hashlib
import sys
from retention_options import ROOT, DOCS, resident

BACKUP = ROOT/'research-backup.nosync'


def verify(rows, directory=BACKUP):
    if [r['month'] for r in rows] != [f'{2025+i//12}{i%12+1:02}' for i in range(20)]:
        raise ValueError('Invalid month sequence')
    results = []
    for r in rows:
        key = r['month']
        path = directory/f'od_{key}.csv'
        if not resident(path) or path.stat().st_size!=int(r['raw_bytes']):
            raise ValueError(f'Missing or unexpected length: {key}')
        with path.open('rb') as f:
            digest = hashlib.file_digest(f,'sha256').hexdigest()
        if digest != r['sha256']:
            raise ValueError(f'SHA-256 mismatch: {key}')
        results.append(dict(month=key,bytes=path.stat().st_size,sha256=digest))
    return results


def restore_sample(key, expected):
    from import_od_data import process_csv_stream, validate_od_month
    y,m = int(key[:4]), int(key[4:])
    path = BACKUP/f'od_{key}.csv'
    if not resident(path):
        raise ValueError('Resident CSV required')
    monthly,daily,_,_,stats = process_csv_stream(y,m,verbose=False,local_path=str(path))
    if stats['checksum_sha256']!=expected:
        raise ValueError('Source changed')
    validate_od_month(y,m,monthly,daily,stats)
    print(key,'pair checks passed',len(monthly),'periods',sum(map(len,daily.values())),'daily rows')
    return {p:sum(n for (d,_,_),n in flows.items() if '2025-05-30'<=d<='2025-06-01')
            for p,flows in daily.items()}


if __name__=='__main__':
    with (DOCS/'research-inventory-2026-12-18.csv').open() as f:
        inventory = list(csv.DictReader(f))
    if sys.argv[1:]==['--sample']:
        checks = {r['month']:r['sha256'] for r in inventory}
        from collections import Counter
        holiday = Counter()
        for key in ('202505','202506'):
            holiday.update(restore_sample(key,checks[key]))
        if len(holiday)!=6 or sum(holiday.values())!=4_413_480:
            raise ValueError('Holiday recovery mismatch')
        print('2025 Dragon Boat',dict(holiday),sum(holiday.values()))
    elif not sys.argv[1:]:
        results = verify(inventory)
        writer = csv.DictWriter(sys.stdout,fieldnames=results[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(results)
    else:
        raise SystemExit('Use --sample or no arguments')
