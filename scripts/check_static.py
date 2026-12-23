"""Check static files against the raw CSV and the 12/20 118-station database. Read-only.

    python3 scripts/check_static.py 202608          # one month, with sample and ranking tables
    python3 scripts/check_static.py 202501 202502   # several months, results only
    python3 scripts/check_static.py ranges          # year and holidays, from month files checked above
    python3 scripts/check_static.py 202609 mid-autumn-2026   # a month and a holiday added by update_month.py
    python3 scripts/check_static.py total           # every month added up, from all monthly databases
    python3 scripts/check_static.py 202612 total:<folder>   # the total before 202612, plus the raw CSV, is the total now
    STAGED=<scripts/output of another checkout>     # where the monthly databases are, when not here

Months after 2026-08 have no 118-station version, so that comparison is left out for them.

Reads the CSV by station name with its own parser. It shares no station map, PageRank or export code. Needs numpy.
"""
import csv
import json
import os
import re
import sqlite3
import sys
from collections import Counter, defaultdict
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
LOCAL = Path(os.environ.get('STAGED',ROOT/'scripts/output'))
OLD = LOCAL/'corrected-20261220.nosync'
NEW = LOCAL/'corrected-20261222-119.nosync'
LATER = LOCAL/'updates.nosync'   # months added by update_month.py
HOURS = dict(morning_peak=(7,9),morning=(9,12),noon=(12,14),afternoon=(14,17),evening_peak=(17,19),night=(19,23))
RING = '十四張 秀朗橋 景平 中和 橋和 中原 板新 新埔民生 幸福 新北產業園區'.split()
SAMPLE = '北投 新北投 板橋 西門 淡水'.split()
LINE = re.compile(r'^(BL|BR|R|G|O|Y)(?=[\u4e00-\u9fff])')
# Entered separately from export_static.py: single days and long weekends as published, make-up workday.
DAYS_OFF = """2025-01-01 2025-01-25:2025-02-02 2025-02-28:2025-03-02 2025-04-03:2025-04-06 2025-05-30:2025-06-01
2025-09-27:2025-09-29 2025-10-04:2025-10-06 2025-10-10:2025-10-12 2025-10-24:2025-10-26 2025-12-25
2026-01-01 2026-02-14:2026-02-22 2026-02-27:2026-03-01 2026-04-03:2026-04-06 2026-05-01:2026-05-03 2026-06-19:2026-06-21"""
MAKE_UP = {'2025-02-08'}
YEAR = 'year-2025'
LONG = """2025-01-25:2025-02-02 2025-02-28:2025-03-02 2025-04-03:2025-04-06 2025-05-30:2025-06-01 2025-10-04:2025-10-06 2025-10-10:2025-10-12
2026-02-14:2026-02-22 2026-02-27:2026-03-01 2026-04-03:2026-04-06 2026-06-19:2026-06-21"""


def span(text):
    first,_,last = text.partition(':')
    first,last = date.fromisoformat(first),date.fromisoformat(last or first)
    return [(first+timedelta(n)).isoformat() for n in range((last-first).days+1)]


CLOSED = {d for s in DAYS_OFF.split() for d in span(s)}
TYPED_UNTIL = '2026-06-30'   # later days off come from the stored official calendar
CLOSED |= {d for y in json.loads((ROOT/'scripts/office_calendar.json').read_text()).values() for d in y['off'] if d>TYPED_UNTIL}
MAKE_UP |= {d for y in json.loads((ROOT/'scripts/office_calendar.json').read_text()).values() for d in y['work'] if d>TYPED_UNTIL}


LONG_DAYS = {d for s in LONG.split() for d in span(s)}
LONG_DAYS |= {d for y in json.loads((ROOT/'scripts/office_calendar.json').read_text()).values() for a,b in y['events'].values() if a>TYPED_UNTIL for d in span(a+':'+b)}


def kind_of(day):
    if day in LONG_DAYS:
        return 'holiday'
    return 'weekend' if (date.fromisoformat(day).weekday()>4 or day in CLOSED) and day not in MAKE_UP else 'weekday'


def missing(start, end):
    """Stations that must be null in this range. 廣慈/奉天宮 opened on 2026-08-30."""
    late = 'not_open' if end<'2026-08-30' else 'partial_month' if start<'2026-08-30' else None
    return {**dict.fromkeys(RING,'no_arrivals'),**({'廣慈/奉天宮':late} if late else {})}


def database(month):
    """The staged month: from the full build, or from the update that added it."""
    return next(p for p in (NEW/f'{month}.sqlite',LATER/f'{month}.sqlite') if p.exists())


def require(ok, message):
    if not ok:
        raise SystemExit(f'FAIL {message}')


def passed(message):
    print('PASS',message,flush=True)


def connect(path):
    require(not getattr(path.stat(),'st_flags',0) & 0x40000000,f'{path} is not stored locally')
    return closing(sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True))


def raw(month):
    path = next(p for p in (LOCAL/f'research-backup.nosync/od_{month}.csv',LATER/f'raw/od_{month}.csv') if p.exists())
    require(not getattr(path.stat(),'st_flags',0) & 0x40000000,'CSV is not stored locally')
    period = {f'{h:02}':p for p,(a,b) in HOURS.items() for h in range(a,b)}
    flows = Counter()
    clean = {}
    with path.open(encoding='utf-8-sig',newline='') as f:
        rows = csv.reader(f)
        require(next(rows)==['日期','時段','進站','出站','人次'],'header')
        for day,hour,a,b,n in rows:
            if n=='0' or hour not in period:
                continue
            for x in (a,b):
                if x not in clean:
                    clean[x] = LINE.sub('',x.strip()).replace('∕','/').replace('大橋頭站','大橋頭')
            flows[day,period[hour],clean[a],clean[b]] += int(n)
    return flows


def staged(path):
    with connect(path) as db:
        return {(p,a,b):n for a,b,p,n in db.execute('SELECT a,b,p,n FROM monthly')}


def ends(pairs):
    went,came = Counter(),Counter()
    for (p,a,b),n in pairs.items():
        went[a,p] += n
        came[b,p] += n
    return went,came


def compare(data, got, matrix, days, gaps, label):
    """PageRank, rank and arrivals of one period. Returns values, order and the largest rounding gap."""
    names = data['stations']
    value = rank(matrix)
    order = {i:r for r,i in enumerate(np.argsort(-value),1)}
    worst = 0
    for i,name in enumerate(names):
        pr,place,came = got[0][i],got[1][i],got[2][i]
        if name in gaps:
            require(pr is place is came is None,(label,name,'must be null'))
        else:
            worst = max(worst,abs(pr-value[i]))
            require(place==order[i] and came>0 and abs(came-matrix[:,i].sum()/days)<=.0501,(label,name,pr,place,came))
    require(worst<=6e-7,f'PageRank {label} {worst}')
    return value,order,worst


def rank(matrix):
    """Take the leading eigenvector instead of repeating the project's power iteration.

    A station with no entries keeps only the .15/n part of its row, as in the project formula.
    """
    n = len(matrix)
    total = matrix.sum(1,keepdims=True)
    step = .85*np.divide(matrix,total,out=np.zeros_like(matrix),where=total>0)+.15/n
    values,vectors = np.linalg.eig(step.T)
    value = vectors[:,np.argmax(values.real)].real
    return value/value.sum()


def check_month(month, tables):
    folder = ROOT/'public/data'/month
    data = json.loads((folder/'stations.json').read_text())
    names,ids = data['stations'],data['ids']
    code = dict(zip(ids,names))
    flows = raw(month)

    # 1. Old and new databases
    new = staged(database(month))
    require(sum(new.values())==sum(flows.values()),'network total')
    passed(f'network total {sum(new.values()):,} in raw CSV and database')
    went1,came1 = ends(new)
    if (OLD/f'{month}.sqlite').exists():
        old = staged(OLD/f'{month}.sqlite')
        merged = Counter()
        for (p,a,b),n in new.items():
            merged[p,'R22' if a=='R22A' else a,'R22' if b=='R22A' else b] += n
        require(merged==old,'pairs after merging')
        went0,came0 = ends(old)
        for before,after in ((went0,went1),(came0,came1)):
            for p in HOURS:
                require(before['R22',p]==after['R22',p]+after['R22A',p],('Beitou',p))
                require(all(before[s,p]==after[s,p] for s in ids if s not in ('R22','R22A')),p)
        passed(f'{len(ids)-2} other stations unchanged; 北投 + 新北投 = old 北投, entries and exits, 6 periods, every pair')

    # 2. Raw CSV against the new database, every station
    direct = Counter()
    for (_,p,a,b),n in flows.items():
        direct[p,a,b] += n
    require(direct=={(p,code[a],code[b]):n for (p,a,b),n in new.items()},'raw pairs')
    went,came = ends(direct)
    with connect(database(month)) as db:
        count = 0
        for a,b,d,p,n in db.execute('SELECT * FROM daily_od_flow'):
            require(flows[d,p,code[a],code[b]]==n,(d,p,a,b))
            count += 1
    require(count==len(flows),'daily rows')
    passed(f'raw CSV = new database for all {len(direct):,} station pairs and {count:,} daily rows')
    if tables:
        print('\n| 站 | 時段 | 進站 CSV | 進站資料庫 | 出站 CSV | 出站資料庫 |\n|---|---|---:|---:|---:|---:|')
    back = {n:s for s,n in code.items()}
    for s in SAMPLE:
        for p in HOURS:
            row = went[s,p],went1[back[s],p],came[s,p],came1[back[s],p]
            require(row[0]==row[1]>0 and row[2]==row[3]>0,(s,p))
            if tables:
                print(f'| {s} | {p} | '+' | '.join(f'{x:,}' for x in row)+' |')
    print()

    # 3. Static files
    site = json.loads((ROOT/'public/static/stations-fallback.json').read_text())
    require(len(names)==119 and set(names)=={s['name_zh'] for s in site},'site names')
    passed('119 names match the site, none missing')
    require(list(data)==['month','source','days','ids','stations','status','pagerank','rank','arrivals'],'unexpected fields')
    days = sorted({d for d,*_ in flows})
    off = {d for d in days if date.fromisoformat(d).weekday()>4 or d in CLOSED}-MAKE_UP
    groups = dict(all=set(days),weekday=set(days)-off,weekend=off)
    require(data['days']=={k:len(v) for k,v in groups.items()},'days')
    passed(f"days {data['days']}")
    gaps = missing(days[0],days[-1])
    silent = {n for n,s in gaps.items() if s!='no_arrivals'}
    require(dict((n,s) for n,s in zip(names,data['status']) if s)==gaps,'gaps')
    where = {n:i for i,n in enumerate(names)}
    single = (folder/'od').exists()   # months added by update_month.py have no lists of their own, the total has them
    lists = {n:json.loads((folder/'od'/(n.replace('/','_')+'.json')).read_text()) for n in names} if single else {}
    require(len(list(folder.rglob('*.*')))==(120 if single else 1),'file count')
    worst = 0
    kept = 0
    ranked = {}
    for kind,group in groups.items():
        cube = {p:np.zeros((119,119)) for p in HOURS}
        for (d,p,a,b),n in flows.items():
            if d in group:
                cube[p][where[a],where[b]] += n
        for p,m in cube.items():
            value,order,gap = compare(data,[data[f][kind][p] for f in ('pagerank','rank','arrivals')],m,len(group),gaps,(kind,p))
            worst = max(worst,gap)
            if kind=='all':
                ranked[p] = value,order
            for i,name in enumerate(names if single else ()):
                top = lists[name][kind][p]
                if name in silent:
                    require(top is None,name)
                    continue
                want = {names[j]:m[i,j]/len(group) for j in range(119) if m[i,j] and j!=i and names[j] not in silent}
                require(top and dict(top).keys()==want.keys() and len(top)==len(want),(name,kind,p,'every destination'))
                require(all(abs(want[n]-v)<=.00501 and v>0 for n,v in top),(name,kind,p))
                require([v for _,v in top]==sorted((v for _,v in top),reverse=True),(name,'order'))
                kept += len(top)
    passed(f'PageRank, rank and arrivals for 3 day types x 6 periods, 119 nodes before nulls, largest rounding gap {worst:.1e}')
    passed(f"null: {' '.join(gaps)}; without departure lists: {' '.join(silent) or 'none'}")
    for name in '板橋 大坪林 景安 頭前庄 新北投'.split():
        require(len({data['pagerank']['all'][p][where[name]] for p in HOURS})>1,(name,'constant'))
    passed('板橋, 大坪林, 景安, 頭前庄, 新北投 differ by period')
    if single:
        passed(f'departure lists hold every destination, {kept:,} entries')
    if not tables or not (OLD/f'{month}.sqlite').exists():
        return

    # 4. PageRank against the 118-station version
    with connect(OLD/'aggregate.sqlite') as db:
        before = {(p,code[s]):(v,r) for s,p,v,r in db.execute(
            'SELECT station_id,period,pr_value,pr_rank FROM real_pagerank WHERE year=? AND month=?',(int(month[:4]),int(month[4:])))}
    print('\n| 名次 | 站 | 119 站 | 118 站 | 舊名次 | 變動 |\n|---:|---|---:|---:|---:|---:|')
    value,order = ranked['afternoon']
    show = lambda i: f'| {order[i]} | {names[i]} | {value[i]:.5f} | {before["afternoon",names[i]][0]:.5f} | {before["afternoon",names[i]][1]} | {value[i]/before["afternoon",names[i]][0]-1:+.2%} |'
    for i in sorted(order,key=order.get)[:20]:
        print(show(i))
    print('北投',show(where['北投']),'新北投',f"{order[where['新北投']]} {value[where['新北投']]:.5f}")
    print()
    for p,(value,order) in ranked.items():
        moves = {n:value[i]/before[p,n][0]-1 for n,i in where.items() if n!='新北投'}
        low,high = sorted(moves,key=moves.get)[:3],sorted(moves,key=moves.get)[-3:]
        shifted = [n for n,i in where.items() if order[i]<=20 and before[p,n][1]!=order[i]]
        print(p,'最大降幅',[(n,f'{moves[n]:+.1%}') for n in low],'最大升幅',[(n,f'{moves[n]:+.1%}') for n in high],'前 20 名次改變',shifted)

    sizes = {f.relative_to(folder).as_posix():f.stat().st_size for f in folder.rglob('*.json')}
    big = max(sizes,key=sizes.get)
    print(f'\n{len(sizes)} files, {sum(sizes.values()):,} bytes, largest {big} {sizes[big]:,}')


def check_ranges(chosen=None):
    """All ranges of the full build, or the chosen later ones."""
    folder = ROOT/'public/data/ranges'
    files = {f.stem:json.loads(f.read_text()) for f in folder.glob('*.json')}
    files = {k:v for k,v in files.items() if (k in chosen if chosen else v['end']<'2026-09')}
    require(len(files)==(len(chosen) if chosen else 11),'range files')
    history = {s:json.loads((ROOT/'public/data/station'/(s.replace('/','_')+'.json')).read_text())['ranges'] for s in next(iter(files.values()))['stations']}
    for name,data in files.items():
        names = data['stations']
        where = {s:i for i,s in enumerate(data['ids'])}
        dates = span(data['start']+':'+data['end'])
        require(data['days']==len(dates),name)
        cube = {p:np.zeros((119,119)) for p in HOURS}
        months = sorted({d[:7].replace('-','') for d in dates})
        for month in months:
            if data['type']=='year':   # 12 monthly totals, never one scan of the year
                rows = ((p,a,b,n) for (p,a,b),n in staged(database(month)).items())
            else:
                with connect(database(month)) as db:
                    rows = db.execute("""SELECT period,from_station_id,to_station_id,flow_count FROM daily_od_flow
                                         WHERE service_date BETWEEN ? AND ?""",(dates[0],dates[-1])).fetchall()
            for p,a,b,n in rows:
                cube[p][where[a],where[b]] += n
        require(data['type']!='year' or len(months)==12,'12 months')
        gaps = missing(dates[0],dates[-1])
        require({n:s for n,s in zip(names,data['status']) if s}==gaps,(name,'gaps'))
        worst = max(compare(data,[data[f][p] for f in ('pagerank','rank','arrivals')],m,len(dates),gaps,(name,p))[2]
                    for p,m in cube.items())
        for i,station in enumerate(names):
            for side,axis in (('in',0),('out',1)):
                want = [None if station in gaps and (side=='in' or gaps[station]!='no_arrivals') else int((m[:,i] if axis==0 else m[i]).sum()) for m in cube.values()]
                require(history[station][name][side]==want,(name,station,side,'station file'))
        if chosen:
            passed(f"{name}: {len(dates)} days, {sum(int(m.sum()) for m in cube.values()):,} trips, station totals equal, PageRank gap {worst:.1e}")
            continue
        key = 'year:2025' if name==YEAR else 'holiday:'+':'.join(name.rsplit('-',1))
        totals = []
        for path in (OLD,NEW):
            with connect(path/'aggregate.sqlite') as db:
                totals.append({p:n for p,n in db.execute(
                    'SELECT period,sum(flow_count) FROM range_od_flow WHERE range_id=? GROUP BY period',(key,))})
        require(totals[0]==totals[1]=={p:int(m.sum()) for p,m in cube.items()},(name,'totals'))
        if name==YEAR:
            with connect(NEW/'aggregate.sqlite') as db:
                year = {(p,where[a],where[b]):n for p,a,b,n in db.execute(
                    'SELECT period,from_station_id,to_station_id,flow_count FROM range_od_flow WHERE range_id=?',(key,))}
            require(year=={(p,int(i),int(j)):int(m[i,j]) for p,m in cube.items() for i,j in zip(*m.nonzero())},'year pairs')
        passed(f"{name}: {len(dates)} days, {sum(totals[1].values()):,} trips as before, PageRank gap {worst:.1e}")


def total_counts(folder):
    data = json.loads((folder/'stations.json').read_text())
    lists = [json.loads((folder/'od'/(n.replace('/','_')+'.json')).read_text()) for n in data['stations']]
    require(len(list(folder.rglob('*.*')))==len(lists)+1,'files of the total')
    return data,{(k,p):np.array([x[k][p] for x in lists]) for k in ('weekday','weekend','holiday') for p in HOURS}


def check_total(before=None, month=None):
    """Counts from every monthly database, or the total before one month plus that month's raw CSV. Then PageRank from the counts."""
    data,got = total_counts(ROOT/'public/data/total')
    names,where = data['stations'],{s:i for i,s in enumerate(data['ids'])}
    want,days = {x:np.zeros((119,119),int) for x in got},Counter()
    if before:
        old,want = total_counts(Path(before))
        days.update(old['days'])
        require([*old['months'],month]==data['months'],'months')
        at = {n:i for i,n in enumerate(names)}
        flows = raw(month)
        for (d,p,a,b),n in flows.items():
            want[kind_of(d),p][at[a],at[b]] += n
        days.update(kind_of(d) for d in {d for d,*_ in flows})
    else:
        require(data['months']==sorted(d.name for d in (ROOT/'public/data').iterdir() if d.name.isdigit()),'months')
        for m in data['months']:
            with connect(database(m)) as db:
                for (d,) in db.execute('SELECT DISTINCT service_date FROM daily_od_flow').fetchall():
                    days[kind_of(d)] += 1
                    for p,a,b,n in db.execute('SELECT period,from_station_id,to_station_id,flow_count FROM daily_od_flow WHERE service_date=?',(d,)):
                        want[kind_of(d),p][where[a],where[b]] += n
    require(data['days']==dict(days),('days',data['days'],days))
    require(all((want[x]==got[x]).all() for x in got),'counts')
    passed(f"total of {len(data['months'])} months, {dict(days)} days: {sum(int(m.sum()) for m in got.values()):,} trips, every pair equal")
    gaps = {**dict.fromkeys(RING,'no_arrivals'),**({'廣慈/奉天宮':'new'} if data['months'][-1]>='202608' else {})}
    require({n:s for n,s in zip(names,data['status']) if s}==gaps,'gaps of the total')
    first,last = date(2026,8,30),date(int(data['months'][-1][:4])+int(data['months'][-1][4:])//12,int(data['months'][-1][4:])%12+1,1)
    since = Counter(kind_of((first+timedelta(n)).isoformat()) for n in range((last-first).days))
    require(data['opened']=={'R01':dict(date='2026-08-30',days={k:since[k] for k in ('weekday','weekend','holiday')})},'days since R01 opened')
    worst = 0
    for (k,p),m in got.items():
        value = rank(m.astype(float))
        order = {i:r for r,i in enumerate(np.argsort(-value),1)}
        for i,n in enumerate(names):
            pr,place = data['pagerank'][k][p][i],data['rank'][k][p][i]
            if n in gaps:
                require(pr is place is None,(k,p,n))
            else:
                require(place==order[i],(k,p,n))
                worst = max(worst,abs(pr-value[i]))
    require(worst<=6e-7,worst)
    passed(f'PageRank and rank of the total, 3 kinds of day x 6 periods, largest rounding gap {worst:.1e}')


if __name__=='__main__':
    if len(sys.argv)<2:
        raise SystemExit(__doc__)
    if sys.argv[1:]==['ranges']:
        check_ranges()
    elif sys.argv[1:]==['total']:
        check_total()
    else:
        for item in (a for a in sys.argv[1:] if a.isdigit()):
            print('==',item,flush=True)
            check_month(item,len(sys.argv)==2 and (OLD/f'{item}.sqlite').exists())
        if later := [a for a in sys.argv[1:] if not a.isdigit() and not a.startswith('total:')]:
            check_ranges(later)
        for item in (a for a in sys.argv[1:] if a.startswith('total:')):
            check_total(item[6:],max(a for a in sys.argv[1:] if a.isdigit()))
