"""Write public/data/total: every month so far added up, split into weekdays, weekends and long holidays.

    python3 scripts/export_total.py <folder with one database per month> [<another folder>]   # all months again, local only

update_month.py adds each new month to the existing files with add() and never needs the older months.

The files hold whole passenger counts, not averages, so adding a month is exact. PageRank is never added up or averaged:
it is calculated again from the summed counts. Every day belongs to exactly one kind:
    holiday  the long holidays of the office calendar (three days or more), all of them together
    weekend  other Saturdays, Sundays and single days off
    weekday  the rest, make-up workdays included
Refuses existing output, a month that is already included, and a month that is not the next one.
"""
import json
import sqlite3
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from contextlib import closing
from pathlib import Path

from build_corrected import IDS, PERIODS, require
from check_latest_od_month import next_month
from export_static import DATA, NO_ARRIVALS, OPENED, SOURCE, filename, results, statuses, write
from office_calendar import day_kind, event_of
from rebuild_months import resident

TOTAL = DATA/'total'
KINDS = ('weekday','weekend','holiday')
AT = {s:i for i,s in enumerate(IDS)}


def kind_of(day):
    return 'holiday' if event_of(day) else day_kind(day)


def empty():
    return dict(months=[],days=dict.fromkeys(KINDS,0),events=[],opened={},
                counts={k:{p:[[0]*len(IDS) for _ in IDS] for p in PERIODS} for k in KINDS})


def month_counts(path, month):
    """One month as a total of its own, from the daily rows. Gaps in the data must be the known ones."""
    require(resident(path),path)
    out = empty()
    out['months'] = [month]
    first = f'{month[:4]}-{month[4:]}'
    arrived,departed,days = defaultdict(set),defaultdict(set),{}
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
        for day,n in db.execute("""SELECT service_date,count(DISTINCT period) FROM daily_od_flow
                                   WHERE substr(service_date,1,7)=? GROUP BY service_date""",(first,)):
            require(n==len(PERIODS),day)
            days[day] = kind_of(day)
            out['days'][days[day]] += 1
        for a,b,day,p,n in db.execute("""SELECT from_station_id,to_station_id,service_date,period,flow_count
                                         FROM daily_od_flow WHERE service_date BETWEEN ? AND ?""",(min(days),max(days))):
            out['counts'][days[day]][p][AT[a]][AT[b]] += n
            departed[a].add(day)
            arrived[b].add(day)
    y,m = next_month(int(month[:4]),int(month[4:]))
    require(len(days)==len({d for d in days if d.startswith(first)}) and max(days)<f'{y}-{m:02}','Days of another month')
    statuses(min(days),max(days),len(days),arrived,departed)
    out['events'] = sorted({e for e in map(event_of,days) if e})
    for sid,opened in OPENED.items():
        since = [k for d,k in days.items() if d>=opened]
        if since:
            out['opened'][sid] = {k:since.count(k) for k in KINDS}
    return out


def add(total, new):
    """total + one month. Neither argument is changed."""
    month, = new['months']
    if total['months']:
        want = '{}{:02}'.format(*next_month(int(total['months'][-1][:4]),int(total['months'][-1][4:])))
        require(month not in total['months'],f'{month} is already in the total')
        require(month==want,f'{month} cannot be added, the next month is {want}')
    plus = lambda a,b: {k:a[k]+b[k] for k in KINDS}
    return dict(months=[*total['months'],month],days=plus(total['days'],new['days']),
                events=sorted({*total['events'],*new['events']}),
                opened={s:plus(total['opened'].get(s,dict.fromkeys(KINDS,0)),new['opened'].get(s,dict.fromkeys(KINDS,0)))
                        for s in {**total['opened'],**new['opened']}},
                counts={k:{p:[[x+y for x,y in zip(r,q)] for r,q in zip(total['counts'][k][p],new['counts'][k][p])]
                           for p in PERIODS} for k in KINDS})


def status_of(total):
    """no_arrivals: never recorded as an exit. new: opened after the first day, so its counts cover fewer days than the others."""
    start = f"{total['months'][0][:4]}-{total['months'][0][4:]}-01"
    return {**dict.fromkeys(NO_ARRIVALS,'no_arrivals'),**{s:'new' for s,d in OPENED.items() if d>start and s in total['opened']}}


def ranked(job):
    matrix,days,status = job
    return results({(a,b):matrix[i][j] for i,a in enumerate(IDS) for j,b in enumerate(IDS) if matrix[i][j]},days,status)


def files(total, names):
    status,jobs = status_of(total),[(k,p) for k in KINDS for p in PERIODS]
    require(all(total['days'].values()),'A kind of day is missing')
    with ProcessPoolExecutor() as pool:
        found = dict(zip(jobs,pool.map(ranked,[(total['counts'][k][p],total['days'][k],status) for k,p in jobs])))
    part = lambda n: {k:{p:found[k,p][n] for p in PERIODS} for k in KINDS}
    out = {'stations.json':dict(months=total['months'],source=SOURCE,days=total['days'],events=total['events'],ids=IDS,stations=names,
                                status=[status.get(s) for s in IDS],
                                opened={s:dict(date=OPENED[s],days=d) for s,d in total['opened'].items()},
                                pagerank=part(0),rank=part(1))}
    for i,name in enumerate(names):
        out['od/'+filename(name)] = {k:{p:total['counts'][k][p][i] for p in PERIODS} for k in KINDS}
    require(len(out)==len(IDS)+1,'File names collide')
    return out


def read(folder=TOTAL):
    """The published files are the running total."""
    data = json.loads((folder/'stations.json').read_text())
    require(data['ids']==list(IDS),'Other stations')
    rows = [json.loads((folder/'od'/filename(n)).read_text()) for n in data['stations']]
    return dict(months=data['months'],days=data['days'],events=data['events'],
                opened={s:x['days'] for s,x in data['opened'].items()},
                counts={k:{p:[r[k][p] for r in rows] for p in PERIODS} for k in KINDS}),data['stations']


def main(folders):
    require(not TOTAL.exists(),f'{TOTAL} exists')
    months = sorted(d.name for d in DATA.iterdir() if d.name.isdigit())
    paths = [next(f/f'{m}.sqlite' for f in map(Path,folders) if (f/f'{m}.sqlite').exists()) for m in months]
    names = json.loads((DATA/months[-1]/'stations.json').read_text())['stations']
    total = empty()
    with ProcessPoolExecutor() as pool:
        for new in pool.map(month_counts,[p.resolve() for p in paths],months):
            total = add(total,new)
    write(files(total,names),TOTAL)
    print(total['months'][0],'to',total['months'][-1],total['days'],len(total['events']),'long holidays,',
          sum(f.stat().st_size for f in TOTAL.rglob('*.json')),'bytes')


if __name__=='__main__':
    if len(sys.argv)<2:
        raise SystemExit(__doc__)
    main(sys.argv[1:])
