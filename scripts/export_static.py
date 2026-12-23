"""Write static OD files from the local 119-station database. No network, no D1.

    python3 scripts/export_static.py 202608 202607   # months
    python3 scripts/export_static.py ranges          # complete years and holidays, needs the full build

Uses Taipei Metro ridership only: no place data, no preference scores. Refuses existing output.
"""
import json
import sqlite3
import sys
from collections import defaultdict
from contextlib import closing

from build_corrected import FULL, IDS, PERIODS, ROOT, require, research
from import_od_data import compute_pagerank, normalize_pr
from office_calendar import day_kind   # weekdays off count as weekend, a make-up workday counts as weekday
from rebuild_months import resident, selected

DATA = ROOT/'public/data'
KINDS = ('all','weekday','weekend')
SOURCE = '臺北捷運每日分時各站OD流量統計資料（臺北大眾捷運股份有限公司，政府資料開放授權條款第1版）'
# Never recorded as an exit in the source files. They still have entry data.
NO_ARRIVALS = {'Y08','Y09','Y10','Y12','Y13','Y14','Y15','Y17','Y19','Y20'}
OPENED = {'R01': '2026-08-30'}


def filename(name):
    return name.replace('/','_')+'.json'


def statuses(start, end, days, arrived, departed):
    """Missing data is decided from the data itself, then must match what is already known."""
    found = {}
    for sid in IDS:
        came,left = len(arrived[sid]),len(departed[sid])
        if not came and not left:
            found[sid] = 'not_open'
        elif not came and left==days:
            found[sid] = 'no_arrivals'
        elif came<days or left<days:
            found[sid] = 'partial_month'
    known = dict.fromkeys(NO_ARRIVALS,'no_arrivals')
    for sid,opened in OPENED.items():
        if opened>end:
            known[sid] = 'not_open'
        elif opened>start:
            known[sid] = 'partial_month'
    require(found==known,f'Unexpected gaps: {found}')
    return found


def station_names(db):
    names = dict(db.execute('SELECT id,name_zh FROM stations'))
    names = [names[sid] for sid in IDS]
    site = {s['name_zh'] for s in json.loads((ROOT/'public/static/stations-fallback.json').read_text())}
    require(len(IDS)==len(set(names))==119 and set(names)==site,'Station names differ from the site')
    return names


def results(pairs, days, status, saved=None):
    """PageRank, rank and average daily arrivals of one period. Stations without enough data stay null."""
    result = normalize_pr(compute_pagerank(IDS,pairs))
    require(set(result)==set(IDS) and sorted(r[1] for r in result.values())==list(range(1,120))
            and abs(sum(r[0] for r in result.values())-1)<1e-9,'PageRank')
    if saved is not None:
        require(all(abs(saved[s][0]-result[s][0])<1e-12 and saved[s][1]==result[s][1] for s in IDS),'PageRank changed')
    came = defaultdict(int)
    for (_,b),n in pairs.items():
        came[b] += n
    # Ranks keep their network-wide position. Null stations are not renumbered away.
    return ([None if s in status else round(result[s][0],6) for s in IDS],
            [None if s in status else result[s][1] for s in IDS],
            [None if s in status else round(came[s]/days,1) for s in IDS])


def saved_ranks(db, key, period):
    return {sid:(v,r) for sid,v,r in db.execute(
        'SELECT station_id,pr_value,pr_rank FROM range_pagerank WHERE range_id=? AND period=?',(key,period))}


def month_files(db, month):
    key = f'month:{month[:4]}-{month[4:]}'
    row = db.execute('SELECT start_date,end_date,day_count,is_complete FROM date_ranges WHERE range_id=?',(key,)).fetchone()
    require(row and row[3],'Incomplete month')
    start,end,total,_ = row
    names = station_names(db)
    order = {sid:i for i,sid in enumerate(IDS)}

    days = dict.fromkeys(KINDS,0)
    kinds = {}
    for day,n in db.execute("""SELECT service_date,count(distinct period) FROM daily_od_flow
                               WHERE service_date BETWEEN ? AND ? GROUP BY service_date""",(start,end)):
        require(n==len(PERIODS),day)
        kinds[day] = day_kind(day)
        days['all'] += 1
        days[kinds[day]] += 1
    require(days['all']==total and days['weekday'] and days['weekend'],'Day coverage')

    flows = {k:{p:defaultdict(int) for p in PERIODS} for k in KINDS}
    arrived,departed = defaultdict(set),defaultdict(set)
    for a,b,day,p,n in db.execute("""SELECT from_station_id,to_station_id,service_date,period,flow_count
                                     FROM daily_od_flow WHERE service_date BETWEEN ? AND ?""",(start,end)):
        flows['all'][p][a,b] += n
        flows[kinds[day]][p][a,b] += n
        departed[a].add(day)
        arrived[b].add(day)
    status = statuses(start,end,total,arrived,departed)
    no_lists = {sid for sid,s in status.items() if s!='no_arrivals'}

    pagerank,ranks,arrivals = ({k:{} for k in KINDS} for _ in range(3))
    lists = {sid:{k:{} for k in KINDS} for sid in IDS}
    for k in KINDS:
        for p in PERIODS:
            pairs = flows[k][p]
            pagerank[k][p],ranks[k][p],arrivals[k][p] = results(
                pairs,days[k],status,saved_ranks(db,key,p) if k=='all' else None)
            rows = defaultdict(list)
            for (a,b),n in pairs.items():
                if a!=b and b not in no_lists:
                    rows[a].append((-n,order[b]))
            for s in IDS:
                lists[s][k][p] = None if s in no_lists else [
                    [names[i],round(-n/days[k],2)] for n,i in sorted(rows[s])]
    files = {'stations.json': dict(month=month,source=SOURCE,days=days,ids=IDS,stations=names,
                                   status=[status.get(s) for s in IDS],pagerank=pagerank,rank=ranks,arrivals=arrivals)}
    for sid,name in zip(IDS,names):
        files['od/'+filename(name)] = lists[sid]
    require(len(files)==120,'File names collide')
    return files


def range_files(db, count=11):
    """Totals come from range_od_flow, where a year is already the sum of its 12 months."""
    names = station_names(db)
    files = {}
    for key,kind,label,start,end,days in db.execute("""SELECT range_id,range_type,label,start_date,end_date,day_count
            FROM date_ranges WHERE is_complete=1 AND range_type!='month' ORDER BY start_date,range_id""").fetchall():
        arrived,departed = defaultdict(set),defaultdict(set)
        for a,b,p in db.execute('SELECT from_station_id,to_station_id,period FROM range_od_flow WHERE range_id=?',(key,)):
            departed[a].add(p)
            arrived[b].add(p)
        # Whole range: a station with data in all six periods is covered. Openings are dated in OPENED.
        full = lambda seen: {s:range(days if len(x)==len(PERIODS) else 0) for s,x in seen.items()}
        blank = dict.fromkeys(IDS,())
        status = statuses(start,end,days,{**blank,**full(arrived)},{**blank,**full(departed)})
        pagerank,ranks,arrivals = {},{},{}
        for p in PERIODS:
            pairs = {(a,b):n for a,b,n in db.execute("""SELECT from_station_id,to_station_id,flow_count
                                                        FROM range_od_flow WHERE range_id=? AND period=?""",(key,p))}
            pagerank[p],ranks[p],arrivals[p] = results(pairs,days,status,saved_ranks(db,key,p))
        name = '-'.join(key.split(':')[0 if kind=='year' else 1:])
        files[name+'.json'] = dict(id=name,type=kind,label=label,start=start,end=end,source=SOURCE,days=days,ids=IDS,
                                   stations=names,status=[status.get(s) for s in IDS],
                                   pagerank=pagerank,rank=ranks,arrivals=arrivals)
    require(len(files)==count,'Unexpected number of years and holidays')
    return files


def text(value): return json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False)


def write(files, target):
    require(not target.exists(),f'{target} exists')
    tmp = target.with_name(target.name+'.partial')
    for name,value in files.items():
        (tmp/name).parent.mkdir(parents=True,exist_ok=True)
        (tmp/name).write_text(text(value),encoding='utf-8')
    tmp.rename(target)


def main(args):
    if args==['ranges']:
        records = selected([])
        path = FULL
    else:
        records = selected(args)
        path = FULL if FULL.exists() else research(records)
    require(resident(path),path)
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
        require(dict(db.execute('SELECT * FROM archive_inputs')).items()>={r['month']:r['sha256'] for r in records}.items(),'Source')
        for name in ['ranges'] if args==['ranges'] else [r['month'] for r in records]:
            write(range_files(db) if name=='ranges' else month_files(db,name),DATA/name)
            sizes = [f.stat().st_size for f in (DATA/name).rglob('*.json')]
            print(name,len(sizes),'files',sum(sizes),'bytes, largest',max(sizes),flush=True)


if __name__=='__main__':
    if len(sys.argv)<2:
        raise SystemExit(__doc__)
    main(sys.argv[1:])
