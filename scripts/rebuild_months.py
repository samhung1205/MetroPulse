"""Isolated staging for the 20 verified CSVs. No remote client or source fallback."""
import csv
import sqlite3
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from contextlib import closing
from import_od_data import process_csv_stream, validate_od_month, PERIODS
from verify_research_backup import BACKUP, DOCS, resident
from plan_storage import CANDIDATE

LEGACY = BACKUP.parent/'corrected-20261220.nosync'   # 118 stations, 新北投 merged into 北投. Keep, never rewrite.
OUT = BACKUP.parent/'corrected-20261222-119.nosync'
DAILY = CANDIDATE.split('CREATE INDEX')[0].replace('candidate','daily_od_flow')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def inventory():
    with (DOCS/'research-inventory-2026-12-18.csv').open() as f:
        rows = list(csv.DictReader(f))
    require([r['month'] for r in rows]==[f'{2025+i//12}{i%12+1:02}' for i in range(20)],'Months changed')
    return rows


def selected(argv):
    """All 20 months, or only the YYYYMM arguments. Months can be staged in separate runs."""
    rows = inventory()
    require(set(argv)<={r['month'] for r in rows} and len(set(argv))==len(argv),f'Unknown month {argv}')
    return [r for r in rows if not argv or r['month'] in argv]


def stage(record, raw=None, out=None):
    key = record['month']
    raw = raw or BACKUP/f'od_{key}.csv'
    target = (out or OUT)/f'{key}.sqlite'
    tmp = target.with_suffix('.partial')
    require(resident(raw) and raw.stat().st_size==int(record['raw_bytes']),key)
    require(not target.exists() and not tmp.exists(),'Stage exists '+key)
    y,m = int(key[:4]),int(key[4:])
    monthly,daily,count,_,stats = process_csv_stream(y,m,verbose=False,local_path=str(raw))
    require(stats['checksum_sha256']==record['sha256'],key)
    validate_od_month(y,m,monthly,daily,stats)
    with closing(sqlite3.connect(tmp)) as db:
        db.executescript(DAILY+"""
        CREATE TABLE monthly(a TEXT,b TEXT,p TEXT,n INTEGER,PRIMARY KEY(p,a,b)) WITHOUT ROWID;
        CREATE TABLE source(sha TEXT,raw_rows INTEGER);
        """)
        db.execute('INSERT INTO source VALUES (?,?)',(record['sha256'],count))
        for period in PERIODS:
            db.executemany('INSERT INTO monthly VALUES(?,?,?,?)',((a,b,period,n) for (a,b),n in monthly[period].items()))
            db.executemany('INSERT INTO daily_od_flow VALUES(?,?,?,?,?)',((a,b,d,period,n) for (d,a,b),n in daily[period].items()))
        db.commit()
    tmp.rename(target)
    print(key, sum(map(len,daily.values())),sum(sum(v.values()) for v in monthly.values()),flush=True)


if __name__=='__main__':
    os.umask(0o077)
    records = selected(sys.argv[1:])
    OUT.mkdir(exist_ok=True)
    with ProcessPoolExecutor(3) as pool:
        list(pool.map(stage,records))
