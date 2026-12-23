"""Offline SQLite only. Each run requires new output files, never an existing DB."""
import calendar
import os
import sqlite3
import sys
from contextlib import closing
from datetime import date, datetime

from import_od_data import get_all_station_ids, compute_pagerank, normalize_pr
from rebuild_months import OUT, DOCS, DAILY, PERIODS, require, inventory, resident, selected

ROOT = DOCS.parents[1]
FULL = OUT/'research.sqlite'
SUMMARY = OUT/'aggregate.sqlite'
IDS = get_all_station_ids()


def research(records):
    """A subset of months gets its own file, so it never blocks or replaces the full build."""
    if len(records)==len(inventory()):
        return FULL
    return OUT/f"research-{'-'.join(r['month'] for r in records)}.sqlite"


STAMP = datetime.now().isoformat(timespec='seconds')


def schema(db):
    for i in range(1,8):
        file, = (ROOT/'migrations').glob(f'{i:04}_*.sql')
        text = file.read_text()
        if i==4:
            text = DAILY+text[text.index('CREATE TABLE IF NOT EXISTS date_ranges'):]
        db.executescript(text)
        if i==1:
            db.executescript((ROOT/'seed.sql').read_text())
    require(len(IDS)==119 and set(IDS)<=set(x[0] for x in db.execute('SELECT id FROM stations')),'stations')
    db.execute('CREATE TABLE archive_inputs(month TEXT PRIMARY KEY, sha256 TEXT NOT NULL) WITHOUT ROWID')


def catalog():
    src = 'production-batch5a-holiday.md'
    events = []
    for line in (ROOT/'docs/data'/src).read_text().splitlines():
        row = [x.strip() for x in line.strip('|').split('|')]
        if len(row)==5 and row[1] in ('2025','2026') and row[0] in (
                'peace-memorial-day','qingming-childrens-day','dragon-boat','mid-autumn','national-day'):
            events.append(row)
        elif len(row)==4 and row[0] in ('lunar-new-year:2025','lunar-new-year:2026'):
            events.append([*row[0].split(':'),'春節',*row[2:]])
    require(len(events)==len({(r[0],r[1]) for r in events})==12,'holiday catalog')
    return [(*r,src,STAMP) for r in events]


def ranges(db, key, start, end, label, event=None):
    kind = key.split(':')[0]
    require(not db.execute('SELECT 1 FROM date_ranges WHERE range_id=?',(key,)).fetchone(),'Duplicate '+key)
    expected = (date.fromisoformat(end)-date.fromisoformat(start)).days+1
    if kind=='year':
        months = db.execute("""SELECT range_id,day_count,is_complete FROM date_ranges
            WHERE range_type='month' AND start_date BETWEEN ? AND ? ORDER BY range_id""",(start,end)).fetchall()
        days = sum(row[1] for row in months)
        complete = days==expected and all(r[2] for r in months) and [r[0] for r in months]==[
            f'month:{start[:4]}-{m:02}' for m in range(1,13)]
    else:
        coverage = db.execute("""SELECT service_date,count(distinct period) FROM daily_od_flow
            WHERE service_date BETWEEN ? AND ? GROUP BY service_date""",(start,end)).fetchall()
        days = len(coverage)
        complete = days==expected and all(n==6 for _,n in coverage)
    db.execute("""INSERT INTO date_ranges(range_id,range_type,start_date,end_date,holiday_event_id,
        label,day_count,computed_at,is_complete,expected_day_count,coverage_note)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)""",(key,kind,start,end,event,label,days,STAMP,int(complete),expected,
                                        None if complete else f'{days}/{expected} days'))
    if not complete:
        require(kind!='month',key)
        return
    if kind=='year':
        db.execute("""INSERT INTO range_od_flow SELECT ?,from_station_id,to_station_id,period,sum(flow_count)
            FROM range_od_flow WHERE range_id BETWEEN ? AND ? GROUP BY period,from_station_id,to_station_id""",
            (key,months[0][0],months[-1][0]))
    else:
        db.execute("""INSERT INTO range_od_flow SELECT ?,from_station_id,to_station_id,period,sum(flow_count)
            FROM daily_od_flow WHERE service_date BETWEEN ? AND ? GROUP BY period,from_station_id,to_station_id""",
            (key,start,end))
    flows = {p:{} for p in PERIODS}
    for a,b,p,n in db.execute('SELECT from_station_id,to_station_id,period,flow_count FROM range_od_flow WHERE range_id=?',(key,)):
        flows[p][a,b] = n
    for p,pairs in flows.items():
        require(pairs and {sid for pair in pairs for sid in pair}<=set(IDS),key)
        rank = normalize_pr(compute_pagerank(IDS,pairs))
        db.executemany('INSERT INTO range_pagerank VALUES(?,?,?,?,?,?)',((key,s,p,*v) for s,v in rank.items()))


def load(db, record, source=None):
    k = record['month']
    y,m = int(k[:4]),int(k[4:])
    start = date(y,m,1).isoformat()
    end = date(y,m,calendar.monthrange(y,m)[1]).isoformat()
    label = f'{y}年{m}月'
    source = source or OUT/f'{k}.sqlite'
    require(resident(source),k)
    db.execute('ATTACH DATABASE ? AS stage',(source.as_uri()+'?mode=ro',))
    sha,n = db.execute('SELECT * FROM stage.source').fetchone()
    require(sha==record['sha256'],k)
    with db:
        db.execute('INSERT INTO archive_inputs VALUES (?,?)',(k,sha))
        db.execute('INSERT INTO data_months VALUES(?,?,?,?,?)',(y,m,label,n,STAMP))
        db.execute('INSERT INTO daily_od_flow SELECT * FROM stage.daily_od_flow ORDER BY service_date,period,from_station_id,to_station_id')
        db.execute('INSERT INTO real_od_flow SELECT a,b,p,?,?,n FROM stage.monthly',(y,m))
        for p in PERIODS:
            pairs = {(a,b):n for a,b,n in db.execute('SELECT a,b,n FROM stage.monthly WHERE p=?',(p,))}
            rank = normalize_pr(compute_pagerank(IDS,pairs))
            db.executemany('INSERT INTO real_pagerank VALUES(?,?,?,?,?,?,?)',((s,p,y,m,*v) for s,v in rank.items()))
        ranges(db,'month:'+start[:7],start,end,label)
    db.execute('DETACH DATABASE stage')
    print(k,'ready',flush=True)


def build(records):
    os.umask(0o077)
    full = research(records)
    whole = full==FULL
    tmp = full.with_suffix('.building')
    require(not any(f.exists() for f in (tmp,full,*([SUMMARY] if whole else []))),'Output exists')
    with closing(sqlite3.connect(tmp.as_uri(),uri=True)) as db:
        db.executescript('PRAGMA temp_store=MEMORY; PRAGMA cache_size=-150000;')
        schema(db)
        for record in records:
            load(db,record)
        if whole:
            with db:
                db.executemany('INSERT INTO holiday_events VALUES(?,?,?,?,?,?,?)',catalog())
                for y in (2025,2026):
                    ranges(db,f'year:{y}',f'{y}-01-01',f'{y}-12-31',f'{y}年')
                for event,y,name,start,end in db.execute('SELECT event_key,year,name_zh,start_date,end_date FROM holiday_events ORDER BY start_date'):
                    ranges(db,f'holiday:{event}:{y}',start,end,f'{y}年{name}',event)
        require(db.execute('SELECT sum(is_complete) FROM date_ranges').fetchone()==(31 if whole else len(records),), 'Coverage')
        require(not db.execute('PRAGMA foreign_key_check').fetchone(),'Foreign key violation')
        db.execute('VACUUM')
        require(db.execute('PRAGMA quick_check').fetchone()==('ok',),'Integrity')
    tmp.rename(full)
    print(full.name,'bytes',full.stat().st_size,flush=True)
    if not whole:
        return
    with closing(sqlite3.connect(SUMMARY.as_uri(),uri=True)) as db:
        schema(db)
        db.execute('ATTACH DATABASE ? AS research',(FULL.as_uri()+'?mode=ro',))
        with db:
            for table in ('archive_inputs','data_months','real_od_flow','real_pagerank','holiday_events',
                          'date_ranges','range_od_flow','range_pagerank'):
                db.execute(f'INSERT INTO main.{table} SELECT * FROM research.{table}')
        db.execute('VACUUM main')
        require(db.execute('PRAGMA quick_check').fetchone()==('ok',),'Integrity')
    print('Aggregate bytes',SUMMARY.stat().st_size)


if __name__=='__main__':
    build(selected(sys.argv[1:]))
