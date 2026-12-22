"""All database calls here run in SQLite memory or are prevented by mocks."""
import contextlib
import csv
from datetime import datetime, timezone
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

import d1_budget as budget
import import_od_data as etl
import verify_range_parity as parity

ROOT = Path(__file__).resolve().parents[1]
NOW = datetime(2026,12,14,1,10,tzinfo=timezone.utc)
SNAPSHOT = dict(plan='paid',target='2026-09',checked_utc='2026-12-14T01:00Z',
                reads=5000,writes=100,storage_bytes=1000)


class BudgetTests(unittest.TestCase):
    def test_history(self):
        with (ROOT/'docs/operations/d1-history-2026-12-14.csv').open() as f:
            rows = list(csv.DictReader(f))
        self.assertEqual(len(rows),20)
        for r in rows:
            self.assertEqual(budget.monthly_writes(int(r['daily']),int(r['monthly'])),int(r['estimated_writes']))
        self.assertEqual(sum(int(r['estimated_writes']) for r in rows),161281537)
        self.assertEqual(budget.monthly_writes(1934412,71199),8241002)

    def test_reserves(self):
        def check(**change):
            return budget.check_budget(json.dumps({**SNAPSHOT,**change}),2026,9,now=NOW)
        required = check()
        self.assertGreater(required['writes'],budget.monthly_writes(1952732,74165))
        self.assertGreater(budget.reserve(2026,9,True)['writes'],required['writes'])
        for change in (dict(plan='free'),dict(plan='unknown'),dict(checked_utc='2026-12-14T00:00Z'),
                       dict(checked_utc='2026-12-14T01:11Z'),dict(target='2026-10'),
                       dict(reads=-1),dict(writes=True),dict(storage_bytes=5594787840),
                       dict(writes=50000000-required['writes']),dict(reads=24999999999)):
            with self.subTest(change=change), self.assertRaises(ValueError):
                check(**change)

    def test_no_external_io_without_fresh_budget(self):
        for raw in ['', '{', '{}', json.dumps({**SNAPSHOT,'plan':'free'})]:
            argv = ['etl','--apply-remote','--year','2026','--month','9','--archive-to-r2']
            with (patch.dict(os.environ,{'D1_ACCOUNT_USAGE':raw}),patch.object(sys,'argv',argv),
                  patch.object(etl,'run_month_import_preflight') as preflight,
                  patch.object(etl,'process_csv_stream') as parse,patch.object(etl,'_upload_to_r2') as upload,
                  patch('subprocess.run',side_effect=AssertionError('remote call')),
                  contextlib.redirect_stderr(io.StringIO()) as err,self.assertRaises(SystemExit) as caught):
                etl.main()
            self.assertEqual(caught.exception.code,2)
            self.assertIn('D1_BUDGET_BLOCKED',err.getvalue())
            preflight.assert_not_called()
            parse.assert_not_called()
            upload.assert_not_called()

    def test_workflow(self):
        workflow = (ROOT/'.github/workflows/monthly-data-import.yml').read_text()
        self.assertLess(workflow.index('scripts/d1_budget.py'),workflow.index('scripts/import_od_data.py'))
        self.assertEqual(workflow.count('D1_ACCOUNT_USAGE: ${{ inputs.d1_account_usage }}'),2)
        with patch.object(etl,'_run_wrangler') as run, contextlib.redirect_stdout(io.StringIO()):
            etl._apply_remote_wrangler('ignored.sql',str(ROOT),'mock-db')
        self.assertEqual(run.call_count,1)
        self.assertNotIn('migrations',run.call_args.args[0])


class DatabaseTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        for p in sorted((ROOT/'migrations').glob('*.sql')):
            self.db.executescript(p.read_text())

    def query(self,sql,*args):
        return [dict(r) for r in self.db.execute(sql)]

    def test_indexed_coverage(self):
        def coverage():
            with patch.object(etl,'_d1_json_query',side_effect=self.query) as query:
                result = etl.compute_service_date_period_coverage('2024-02-28','2024-03-01',3,'','',False)
                query.assert_called_once()
                plan = self.query('EXPLAIN QUERY PLAN '+query.call_args.args[0])
                daily = [r['detail'] for r in plan if 'daily_od_flow' in r['detail']]
                self.assertTrue(daily and all('idx_daily_od_date' in p and 'SEARCH' in p for p in daily))
                return result
        self.assertFalse(coverage()['is_complete'])
        for d in ('2024-02-28','2024-02-29','2024-03-01'):
            for p in etl.PERIODS:
                for station in ['BL12','BL11']:
                    self.db.execute("INSERT INTO daily_od_flow VALUES (?, 'R11', ?, ?, 1)",(station,d,p))
        self.assertTrue(coverage()['is_complete'])
        self.db.execute("UPDATE daily_od_flow SET period='unexpected' WHERE service_date='2024-02-29' AND period='night'")
        missing = coverage()
        self.assertFalse(missing['is_complete'])
        self.assertEqual(missing['incomplete_period_days_sample'][0]['missing_periods'],['night'])
        self.db.execute("DELETE FROM daily_od_flow WHERE service_date='2024-02-29'")
        self.assertFalse(coverage()['is_complete'])

    def test_month_parity_detects_different_pairs_and_daily_sums(self):
        with tempfile.TemporaryDirectory() as tmp,contextlib.redirect_stdout(io.StringIO()):
            monthly = {p:{('BL11','BL12'):4} for p in etl.PERIODS}
            daily = {p:{('2026-01-01','BL11','BL12'):4} for p in etl.PERIODS}
            sql = etl.generate_sql(2026,1,monthly,6)
            sql += '\n'+etl.generate_daily_sql(2026,1,daily)[0]
            sql += '\n'+etl.generate_range_sql(2026,1,monthly,etl.get_all_station_ids(),
                day_count=1,data_start_date='2026-01-01',data_end_date='2026-01-01')[0]
            self.db.executescript(etl.insert_only(sql))
            for edit,code in [('',0),("UPDATE range_od_flow SET to_station_id='G12'",1),
                              ("UPDATE range_od_flow SET to_station_id='BL12'; UPDATE daily_od_flow SET flow_count=3",1)]:
                self.db.executescript(edit)
                with (patch.object(parity,'__file__',tmp+'/scripts/verify.py'),
                      patch.object(sys,'argv',['verify','--year','2026','--month','1']),
                      patch.object(parity,'d1_query',side_effect=self.query) as query,
                      self.assertRaises(SystemExit) as exit_status):
                    parity.main()
                self.assertEqual(exit_status.exception.code,code)
                self.assertEqual(sum('FROM real_od_flow' in c.args[0] for c in query.call_args_list),1)
                self.assertEqual(sum('FROM daily_od_flow' in c.args[0] for c in query.call_args_list),1)


if __name__ == '__main__':
    unittest.main()
