"""Use project parity checks with read-only SQLite in place of Wrangler."""
import csv
import io
import sqlite3
import sys
from contextlib import closing,redirect_stdout
from unittest.mock import patch

from build_corrected import OUT,FULL,require,PERIODS,IDS,research
from rebuild_months import selected
import verify_range_parity as month
import verify_holiday_parity as holiday
import verify_year_parity as year


def run(db, module, args, out=OUT):
    def query(sql, root, remote, db_name):
        require(not remote and sql.strip().upper().startswith('SELECT'),'Only local reads allowed')
        return [dict(r) for r in db.execute(sql)]
    log = io.StringIO()
    with patch.object(module,'d1_query',query), patch.object(module,'__file__',str(out/'checks'/module.__name__)), \
            patch.object(sys,'argv',[module.__name__,*args]),redirect_stdout(log):
        try:
            module.main()
        except SystemExit as e:
            require(e.code==0,log.getvalue())
        else:
            raise ValueError('Missing parity status')


def parity(db, out=OUT):
    """The project's month, holiday and year parity checks for every range in this database."""
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA query_only=ON')
    db.execute('PRAGMA temp_store=MEMORY')
    rows = []
    for row in db.execute('SELECT * FROM date_ranges ORDER BY range_type,start_date'):
        rid,kind = row['range_id'],row['range_type']
        params = ['--year',row['start_date'][:4]]
        if kind=='month':
            run(db,month,params+['--month',row['start_date'][5:7]],out)
        else:
            params += ['--local']
            if not row['is_complete']:
                params += ['--expect-incomplete']
            if kind=='holiday':
                params += ['--event-key',row['holiday_event_id']]
            run(db,year if kind=='year' else holiday,params,out)
        pr = list(db.execute('SELECT period,station_id,pr_rank,pr_value FROM range_pagerank WHERE range_id=?',(rid,)))
        if row['is_complete']:
            for p in PERIODS:
                ranks = [r for r in pr if r[0]==p]
                require({r[1] for r in ranks}==set(IDS) and sorted(r[2] for r in ranks)==list(range(1,len(IDS)+1))
                        and abs(sum(r[3] for r in ranks)-1)<1e-8, (rid,p))
        pairs, passengers = db.execute('SELECT count(*),sum(flow_count) FROM range_od_flow WHERE range_id=?',(rid,)).fetchone()
        rows.append(dict(range_id=rid,days=row['day_count'],expected=row['expected_day_count'],
                         complete=row['is_complete'],od_pairs=pairs,ranks=len(pr),passengers=passengers,
                         check='pass' if row['is_complete'] else 'incomplete_no_results'))
        print(rid,rows[-1]['check'],flush=True)
    return rows


def verify(db,records):
    rows = parity(db)
    path = research(records)
    expected = (34,31) if path==FULL else (len(records),)*2
    require((len(rows),sum(r['complete'] for r in rows))==expected,'Wrong coverage')
    (OUT/'checks').mkdir(exist_ok=True)
    with (OUT/'checks'/(path.stem+'.csv')).open('w') as f:
        writer = csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__=='__main__':
    chosen = selected(sys.argv[1:])
    with closing(sqlite3.connect(research(chosen).as_uri()+'?mode=ro',uri=True)) as db:
        verify(db,chosen)
