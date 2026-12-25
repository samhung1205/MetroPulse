#!/usr/bin/env python3
"""Add every new month Taipei Metro has published. No manual download, no Cloudflare, no deployment.

    npm run update:month              # find, download, check, calculate, write the static files, build and test
    npm run update:month -- --check   # only say whether a new month is available

One month at a time, oldest first. For each month: download the official CSV as one complete version and record its
SHA-256; parse and calculate in a separate local database; run the parity checks of AGENTS.md; write the month,
and any year or long holiday it completes; add the month to the total the recommendations use; verify those files again with a second, independent reader; build the site and
run its tests. If any step fails, every file goes back to what it was, and the command ends with an error.
Months, years and holidays that already exist are never recalculated. Publishing stays a separate decision.
"""
import argparse
import calendar
import csv
import fcntl
import hashlib
import http.client
import json
import os
import re
import shutil
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import traceback
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path

import office_calendar
from build_corrected import STAMP, load, ranges, schema
from check_corrected import parity
from check_latest_od_month import check_upstream_availability, next_month
from export_static import DATA, month_files, range_files, text, write
import export_total
from import_od_data import build_url
from rebuild_months import OUT as FIRST, inventory, require, resident, stage

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT/'scripts/output/updates.nosync'   # raw files, one database per month. Ignored by git.
BEFORE = WORK/'before'                        # copy of the generated files while an update is running
SOURCES = ROOT/'docs/operations/od-sources.csv'
MONTH = ROOT/'src/data/month.json'
GENERATED = [*(f'src/data/{n}.json' for n in ('month','study-index','pagerank-arrivals')),
             *(f'public/static/{n}.js' for n in ('home','study','city','station')),
             'public/data/station','public/data/ranges','public/data/total','scripts/office_calendar.json',
             'docs/research/pagerank-arrivals-threshold-2026-12-23.md','docs/operations/site-files.csv',
             'docs/operations/od-sources.csv']
FIELDS = ['month','raw_bytes','sha256','last_modified','passengers']


def say(*words): print(*words,flush=True)


# ---------- What exists, what is new
def months(): return sorted(d.name for d in DATA.iterdir() if re.fullmatch(r'\d{6}',d.name))


def sources():
    """Size and SHA-256 of every raw file used so far."""
    rows = inventory()
    if SOURCES.exists():
        with SOURCES.open() as f:
            rows += list(csv.DictReader(f))
    return {r['month']:r for r in rows}


def newest():
    have = months()
    require(have==sorted(sources()),'public/data and the list of source files hold different months')
    require(json.loads(MONTH.read_text())['month']==have[-1],'src/data/month.json is not the newest month')
    require(json.loads((DATA/'total/stations.json').read_text())['months']==have,'public/data/total holds other months')
    want = [have[0]]
    while want[-1]<have[-1]:
        want.append('{}{:02}'.format(*next_month(int(want[-1][:4]),int(want[-1][4:]))))
    require(have==want,'A month is missing in public/data')
    return have[-1]


def available(after):
    y,m = next_month(int(after[:4]),int(after[4:]))
    found,info = check_upstream_availability(y,m,20)
    return f'{y}{m:02}' if found else None, info


# ---------- Raw file
def sha256(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def request(url, tries=4, **headers):
    """One GET with retries. Returns the headers and the whole body."""
    for n in range(1,tries+1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'metropulse-updater',**headers}),timeout=60) as r:
                body = r.read()
                require(len(body)==int(r.headers['Content-Length']),'connection lost')
                return r.headers,body
        except (OSError,ValueError,http.client.HTTPException) as e:
            if n==tries or getattr(e,'code',500)<500:
                raise
            time.sleep(3*n)


def download(month):
    """The official CSV, kept in WORK/raw. A complete earlier copy of the same version is used again.

    The file comes in parts. If-Match makes every part belong to one version. The server's Content-MD5 is not used: for
    2026-08 it differs from the file whose SHA-256 and contents were verified, so it does not describe the contents.
    """
    target,note = WORK/f'raw/od_{month}.csv',WORK/f'raw/od_{month}.json'
    target.parent.mkdir(parents=True,exist_ok=True)
    url = build_url(int(month[:4]),int(month[4:])).replace('http://','https://')
    head,_ = request(url,Range='bytes=0-0')
    size,etag = int(head['Content-Range'].split('/')[1]),head['ETag']
    if target.exists() and note.exists():
        old = json.loads(note.read_text())
        if old['etag']==etag and target.stat().st_size==size and sha256(target)==old['sha256']:
            return {k:old[k] for k in FIELDS if k in old}
    part,step = target.with_suffix('.partial'),8<<20
    with part.open('wb') as f, ThreadPoolExecutor(6) as pool:
        def fetch(at):
            _,body = request(url,Range=f'bytes={at}-{min(at+step,size)-1}',**{'If-Match':etag})
            os.pwrite(f.fileno(),body,at)
            return len(body)
        require(sum(pool.map(fetch,range(0,size,step)))==size,f'{month}: the file is not complete')
    require(part.stat().st_size==size,f'{month}: the file is not complete')
    record = dict(month=month,raw_bytes=str(size),sha256=sha256(part),last_modified=head['Last-Modified'])
    part.replace(target)
    note.write_text(json.dumps({**record,'etag':etag}))
    return record


def staged(month, record):
    """One month as a small database. Rebuilt from the official file when this machine does not have it."""
    for path in (FIRST/f'{month}.sqlite',WORK/f'{month}.sqlite'):
        if path.exists() and resident(path):
            with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
                require(db.execute('SELECT sha FROM source').fetchone()[0]==record['sha256'],f'{month}: another source file')
            return path
    got = download(month)
    require(got['sha256']==record['sha256'],f'{month}: the official file changed since it was first used')
    WORK.joinpath(f'{month}.partial').unlink(missing_ok=True)
    stage(got,WORK/f'raw/od_{month}.csv',WORK)
    return WORK/f'{month}.sqlite'


# ---------- Calculation
def last_day(month): return date(int(month[:4]),int(month[4:]),calendar.monthrange(int(month[:4]),int(month[4:]))[1])


def completed(month, have, done, calendars):
    """Years and long holidays that can be calculated now and do not exist yet: (id, key, start, end, label, event)."""
    all_months,end = {*have,month},last_day(month).isoformat()
    found = []
    for y,entry in sorted(calendars.items()):
        if {f'{y}{m:02}' for m in range(1,13)}<=all_months:
            found.append((f'year-{y}',f'year:{y}',f'{y}-01-01',f'{y}-12-31',f'{y}年',None))
        for event,(a,b) in entry['events'].items():
            if b<=end and a[:7].replace('-','')>=min(all_months):
                found.append((f'{event}-{y}',f'holiday:{event}:{y}',a,b,f'{y}年{office_calendar.EVENTS[event][0]}',event))
    return [x for x in found if x[0] not in done]


def spanned(start, end):
    d,out = date.fromisoformat(start),set()
    while d.isoformat()<=end:
        out.add(f'{d:%Y%m}')
        d += timedelta(1)
    return out


def calculate(month, records, new, path):
    """A database with only what this update needs, checked with the project's own parity scripts."""
    needed = sorted({month}.union(*(spanned(a,b) for _,_,a,b,_,_ in new)))
    path.unlink(missing_ok=True)
    with closing(sqlite3.connect(path.as_uri(),uri=True)) as db:   # uri: load() attaches read-only
        db.executescript('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-300000;')
        schema(db)
        for m in needed:
            load(db,records[m],staged(m,records[m]))
        with db:
            for _,_,a,b,label,event in new:
                if event:
                    db.execute('INSERT INTO holiday_events VALUES(?,?,?,?,?,?,?)',
                               (event,int(label[:4]),label[5:],a,b,'data.gov.tw/dataset/14718',STAMP))
            for _,key,a,b,label,event in new:
                ranges(db,key,a,b,label,event)
        for row in parity(db,WORK/'checks'):
            require(row['complete'],row['range_id'])
        db.row_factory = None
        return month_files(db,month),range_files(db,len(new)),db.execute(
            'SELECT sum(flow_count) FROM range_od_flow WHERE range_id=?',(f'month:{month[:4]}-{month[4:]}',)).fetchone()[0]


def plausible(files, month, before):
    """A complete but wrong file should not pass: compare the daily average with the month before."""
    def per_day(d): return sum(v or 0 for p in d['arrivals']['all'].values() for v in p)
    now,then = per_day(files['stations.json']),per_day(json.loads((DATA/before/'stations.json').read_text()))
    require(.6<now/then<1.6,f'{month}: {now:,.0f} trips a day, {before} had {then:,.0f}. Look at the file first')
    return now,then


# ---------- Files, with a way back
def keep():
    shutil.rmtree(BEFORE,ignore_errors=True)
    part = BEFORE.with_name('before.partial')
    shutil.rmtree(part,ignore_errors=True)
    for name in GENERATED:
        source,copy = ROOT/name,part/name
        copy.parent.mkdir(parents=True,exist_ok=True)
        if source.is_dir():
            shutil.copytree(source,copy)
        elif source.exists():
            shutil.copy2(source,copy)
    (part/'months.json').write_text(json.dumps(months()))
    part.rename(BEFORE)


def restore():
    old = json.loads((BEFORE/'months.json').read_text())
    for m in months():
        if m not in old:
            shutil.rmtree(DATA/m)
    for f in DATA.glob('*.partial'):
        shutil.rmtree(f)
    for name in GENERATED:
        target,copy = ROOT/name,BEFORE/name
        shutil.rmtree(target) if target.is_dir() else target.unlink(missing_ok=True)
        if copy.is_dir():
            shutil.copytree(copy,target)
        elif copy.exists():
            shutil.copy2(copy,target)
    shutil.rmtree(BEFORE)
    call('restore the site',['node','--no-warnings','scripts/build_site.mjs'])


def call(label, command, env=None, timeout=600):
    r = subprocess.run(command,cwd=ROOT,env={**os.environ,**(env or {})},capture_output=True,text=True,timeout=timeout)
    require(r.returncode==0,f'{label} failed\n{(r.stdout+r.stderr)[-3000:]}')
    return r.stdout


def together(jobs, limit=None):
    """Run independent commands at the same time. All of them must pass. {label: (command, env)}"""
    logs,running,waiting,bad = tempfile.mkdtemp(prefix='metro-tests-'),{},list(jobs.items()),[]
    try:
        while waiting or running:
            while waiting and len(running)<(limit or os.cpu_count()):
                label,(command,env) = waiting.pop(0)
                log = open(Path(logs)/re.sub(r'\W+','-',label),'w+')
                running[label] = subprocess.Popen(command,cwd=ROOT,env={**os.environ,**env},stdout=log,stderr=subprocess.STDOUT),log,time.time()
            for label,(p,log,began) in list(running.items()):
                if p.poll() is None and time.time()-began<900:
                    continue
                if p.poll() is None:
                    p.kill()
                    p.wait()
                log.seek(0)
                out = log.read()
                log.close()
                del running[label]
                say('  ','pass' if p.returncode==0 else 'FAIL',label,'' if p.returncode else out.strip().splitlines()[-1][:110] if out.strip() else '')
                if p.returncode:
                    bad.append(label+'\n'+'\n'.join([l for l in out.splitlines() if l.startswith('FAIL')] or out.splitlines()[-30:]))
            time.sleep(.2)
    finally:
        for p,log,_ in running.values():
            p.kill()
        shutil.rmtree(logs,ignore_errors=True)
    require(not bad,'Tests failed:\n'+'\n'.join(bad))


def test():
    node = lambda name,*more: (['node','--no-warnings',f'scripts/{name}.mjs',*more],{})
    together({'station and period files':node('export_station_history','--check'),'threshold table':node('nearly_same','--check'),
              'homepage data':node('test_home'),'research data':node('test_study'),'station and city data':node('test_pages'),
              'network':node('test_network'),'site files':node('check_site','--check')})
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        port = s.getsockname()[1]
    with tempfile.TemporaryDirectory(prefix='metro-site-') as empty:   # no wrangler.jsonc here, so no D1 binding
        log = open(Path(empty)/'server.log','w+')
        server = subprocess.Popen([ROOT/'node_modules/.bin/wrangler','pages','dev',ROOT/'scripts/output/site.nosync','--port',str(port),
                                   '--ip','127.0.0.1','--persist-to',empty+'/state','--compatibility-date','2026-04-01'],
                                  cwd=empty,env={**os.environ,'WRANGLER_SEND_METRICS':'false','CI':'1'},stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
        try:
            base = f'http://127.0.0.1:{port}'
            for _ in range(120):
                try:
                    urllib.request.urlopen(base+'/',timeout=2).close()
                    break
                except OSError:
                    require(server.poll() is None,'The local preview did not start')
                    time.sleep(.5)
            shots = WORK/'screenshots'
            page = lambda name,*part: ([sys.executable,f'scripts/{name}.py',base,str(shots),*part],{})
            together({'browser: homepage':page('test_home_browser'),'browser: English homepage':page('test_home_browser','en'),'browser: research':page('test_study_browser'),
                      **{f'browser: {p}':page('test_pages_browser',p) for p in ('layout','stations','links','city','method','menus','english','enstudy')}},limit=4)
        finally:
            os.killpg(server.pid,signal.SIGTERM)
            server.wait(20)
            log.close()


# ---------- One month
def update(month, before):
    began = time.time()
    say(f'\n== {month}')
    office_calendar.ensure(int(month[:4]))
    record = download(month)
    say(f"  downloaded {int(record['raw_bytes']):,} bytes, sha256 {record['sha256'][:16]}")
    records = {**sources(),month:record}
    done = {f.stem for f in (DATA/'ranges').glob('*.json')}
    require(month not in months() and month not in sources(),f'{month} was already imported')
    new = completed(month,months(),done,office_calendar.load())
    if not (WORK/f'{month}.sqlite').exists():
        (WORK/f'{month}.partial').unlink(missing_ok=True)
        stage(record,WORK/f'raw/od_{month}.csv',WORK)
    work = WORK/'calculation.sqlite'
    files,extra,trips = calculate(month,records,new,work)
    now,then = plausible(files,month,before)
    say(f'  {trips:,} trips, {now:,.0f} a day ({now/then-1:+.1%} from {before}); completed: {[x[0] for x in new] or "no year or holiday"}')

    running,names = export_total.read()
    grown = export_total.add(running,export_total.month_counts(staged(month,record),month))
    say(f"  the total now holds {len(grown['months'])} months, {grown['days']} days")

    write({'stations.json':files['stations.json']},DATA/month)   # departures of a single month are not published, the total has them
    shutil.rmtree(DATA/'total')                                  # keep() has a copy
    write(export_total.files(grown,names),DATA/'total')
    for name,value in extra.items():
        require(not (DATA/'ranges'/name).exists(),name)
        (DATA/'ranges'/name).write_text(text(value),encoding='utf-8')
    MONTH.write_text(json.dumps({**json.loads(MONTH.read_text()),'month':month})+'\n')
    rows = [r for m,r in sources().items() if m not in {x['month'] for x in inventory()}]+[{**record,'passengers':trips}]
    with SOURCES.open('w') as f:
        out = csv.DictWriter(f,FIELDS,lineterminator='\n')
        out.writeheader()
        out.writerows(rows)
    node = lambda name,*more: call(name,['node','--no-warnings',f'scripts/{name}.mjs',*more])
    node('export_station_history','--db',str(work))
    node('nearly_same')
    call('compare_pagerank_arrivals',[sys.executable,'scripts/compare_pagerank_arrivals.py','--write'])
    say(call('independent check',[sys.executable,'scripts/check_static.py',month,*(x[0] for x in new),f"total:{BEFORE/'public/data/total'}"]).rstrip().replace('PASS','  pass'))
    node('build_home_js')
    node('build_site')
    say('  '+node('check_site').strip().splitlines()[-1])
    test()
    work.unlink()
    say(f'  {month} is ready, {time.time()-began:.0f} s')
    return [x[0] for x in new]


def main():
    args = argparse.ArgumentParser(description='Add new months from the official data. Never deploys.')
    args.add_argument('--check',action='store_true',help='only look for a new month')
    only = args.parse_args().check
    WORK.mkdir(parents=True,exist_ok=True)
    signal.signal(signal.SIGTERM,lambda *_: sys.exit('stopped'))
    with (WORK/'lock').open('w') as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError:
            raise SystemExit('Another update is running')
        if BEFORE.exists():
            say('The last update was interrupted. Going back to the files from before it.')
            restore()
        added,failed = {},None
        try:
            while True:
                have = newest()
                month,info = available(have)
                if not month:
                    say(f"\nNo newer month: {info['url'].rsplit('_',1)[1]} is not published yet. The website has {have}.")
                    break
                say(f"New: {month}, {info['content_length_bytes']:,} bytes, published {info['last_modified']}")
                if only:
                    added[month] = None
                    break
                keep()
                try:
                    added[month] = update(month,have)
                    shutil.rmtree(BEFORE)
                except BaseException:
                    restore()
                    raise
        except Exception as e:
            failed = e
            if not isinstance(e,(ValueError,urllib.error.URLError,RuntimeError)):
                traceback.print_exc()
        if out := os.environ.get('GITHUB_OUTPUT'):
            with open(out,'a') as f:
                f.write(f"months={' '.join(added)}\n")
        if failed:
            say(f'\nSTOPPED, the files are as they were before this month. {failed}')
        if added and not only:
            say(f"\nAdded {', '.join(added)}. Nothing was deployed. Review the change, commit it, then publish scripts/output/site.nosync.")
        return 1 if failed else 0


if __name__=='__main__':
    sys.exit(main())
