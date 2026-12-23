"""Compare identical monthly inserts in isolated SQLite memory. No D1 client."""
import argparse
import csv
import re
import sqlite3
import sys
from pathlib import Path
from statistics import median
from time import perf_counter

ROOT = Path(__file__).resolve().parents[1]
MONTHS = ('202502', '202506', '202507')
CANDIDATE = """
CREATE TABLE candidate (
    from_station_id TEXT NOT NULL, to_station_id TEXT NOT NULL,
    service_date TEXT NOT NULL, period TEXT NOT NULL,
    flow_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(service_date, period, from_station_id, to_station_id)
) WITHOUT ROWID;
CREATE INDEX candidate_from ON candidate(from_station_id, service_date, period);
"""


def size(db):
    def pragma(name):
        return db.execute('PRAGMA '+name).fetchone()[0]
    return (pragma('page_count') - pragma('freelist_count')) * pragma('page_size')


def measure(month, expected, covering=False, lean=False):
    schema = CANDIDATE
    if lean:
        schema = schema.split('CREATE INDEX candidate_from')[0]
    elif covering:
        schema = schema.replace('candidate(from_station_id, service_date, period)',
                                'candidate(from_station_id, service_date, period, flow_count)')
    db = sqlite3.connect(':memory:', cached_statements=0)
    try:
        db.executescript((ROOT/'migrations/0004_daily_range.sql').read_text()+schema)
        sql = ROOT / f'scripts/output/od_{month}.sql'
        result = dict(month=month, rows=expected)
        tables = ['daily_od_flow', 'candidate']
        for table in tables:
            start = size(db)
            with sql.open() as f:
                for line in f:
                    if re.match(r'INSERT (?:OR REPLACE )?INTO daily_od_flow ', line):
                        db.execute(line.replace('daily_od_flow', table, 1))
            db.commit()
            result[table+'_bytes'] = size(db)-start
            if db.execute(f'SELECT count(*) FROM {table}').fetchone()[0] != expected:
                raise ValueError('Unexpected row count')
        if lean:
            result['expired_sample'] = db.execute(
                "SELECT COUNT(*) FROM daily_od_flow WHERE service_date < '2025-06-15'"
            ).fetchone()[0]
            db.execute('SAVEPOINT index_trial')
            before = size(db)
            db.execute('DROP INDEX idx_daily_od_from')
            result['index_bytes'] = before - size(db)
            db.execute('ROLLBACK TO index_trial')
            db.execute('RELEASE index_trial')
            if size(db) != before or result['index_bytes'] <= 0:
                raise ValueError('Index rollback failed')
        result['saved_pct'] = round(100*(1-result['candidate_bytes']/result['daily_od_flow_bytes']), 2)
        prefix = month[:4]+'-'+month[4:]
        # Simulate a failed retention batch, then verify the entire restored table.
        db.execute('SAVEPOINT interrupted')
        deleted = db.execute('DELETE FROM candidate WHERE service_date < ?', (prefix+'-03',)).rowcount
        if not 0 < deleted < expected:
            raise ValueError('Missing retention fixture')
        db.execute('ROLLBACK TO interrupted')
        db.execute('RELEASE interrupted')
        if db.execute('SELECT 1 FROM daily_od_flow a LEFT JOIN candidate b USING(service_date,period,from_station_id,to_station_id) WHERE b.flow_count IS NOT a.flow_count LIMIT 1').fetchone():
            raise ValueError('OD mismatch')
        if db.execute('SELECT count(*) FROM candidate').fetchone()[0] != expected:
            raise ValueError('Rollback failed')
        for key, condition in {
            'cutoff': f"service_date < '{prefix}-14'",
            'night': f"service_date = '{prefix}-01' AND period='night'",
            'origin': f"from_station_id='BL11' AND service_date BETWEEN '{prefix}-01' AND '{prefix}-31'"
        }.items():
            answers = []
            for table in (tables + ['no_origin_index'] if lean else tables):
                source = table
                if table == 'no_origin_index':
                    db.execute('SAVEPOINT no_origin')
                    db.execute('DROP INDEX idx_daily_od_from')
                    source = 'daily_od_flow'
                query = f'SELECT SUM(flow_count) FROM {source} WHERE {condition}'
                plan = db.execute('EXPLAIN QUERY PLAN '+query).fetchone()[3]
                if lean and key == 'origin':
                    if table == 'no_origin_index' and 'idx_daily_od_from' in plan:
                        raise ValueError('Stale query plan')
                    result[table+'_plan'] = plan
                if 'SEARCH' not in plan:
                    raise ValueError('Unexpected scan')
                answers.append(db.execute(query).fetchone()[0])
                times = []
                for _ in range(5):
                    start = perf_counter()
                    db.execute(query).fetchone()
                    times.append((perf_counter()-start)*1000)
                result[key+'_'+table+'_ms'] = round(median(times), 3)
                if table == 'no_origin_index':
                    db.execute('ROLLBACK TO no_origin')
                    db.execute('RELEASE no_origin')
            if answers[0] is None or len(set(answers)) != 1:
                raise ValueError('Query mismatch')
        return result
    finally:
        db.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--lean', action='store_true', help='Compare removing the origin index and a primary-key-only table')
    modes.add_argument('--covering', action='store_true', help='Include flow_count in origin index')
    args = parser.parse_args()
    with (ROOT/'docs/operations/d1-history-2026-12-14.csv').open() as f:
        counts = {r['month']: int(r['daily']) for r in csv.DictReader(f)}
    for i, month in enumerate(MONTHS):
        row = measure(month, counts[month], args.covering, args.lean)
        if not i:
            writer = csv.DictWriter(sys.stdout, fieldnames=row, lineterminator='\n')
            writer.writeheader()
        writer.writerow(row)
        sys.stdout.flush()
