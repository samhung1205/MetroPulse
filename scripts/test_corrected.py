import csv
import sqlite3
import unittest
from contextlib import closing
from build_corrected import DOCS, catalog, ranges, research, schema, FULL as NEW
from rebuild_months import LEGACY, OUT, selected

FULL,SUMMARY = LEGACY/'research.sqlite',LEGACY/'aggregate.sqlite'  # 12/20 baseline, 118 stations


class CorrectedTests(unittest.TestCase):
    def test_missing_year_and_duplicate_guard(self):
        with closing(sqlite3.connect(':memory:')) as db:
            schema(db)
            args = ('year:2026','2026-01-01','2026-12-31','2026年')
            ranges(db,*args)
            self.assertEqual(db.execute('SELECT is_complete,day_count FROM date_ranges').fetchone(),(0,0))
            self.assertEqual(db.execute('SELECT COUNT(*) FROM range_pagerank').fetchone(),(0,))
            db.execute('UPDATE date_ranges SET is_complete=1')
            with self.assertRaisesRegex(ValueError,'Duplicate'):
                ranges(db,*args)
            event = ('holiday:dragon-boat:2025','2025-05-30','2025-06-01','端午','dragon-boat')
            ranges(db,*event)
            db.execute('UPDATE date_ranges SET is_complete=1')
            with self.assertRaisesRegex(ValueError,'Duplicate'):
                ranges(db,*event)
            self.assertEqual(len(catalog()),12)

    def test_month_selection(self):
        self.assertNotEqual(OUT,LEGACY)
        self.assertEqual(research(selected([])),NEW)
        self.assertEqual(research(selected(['202608'])).name,'research-202608.sqlite')
        for bad in (['202609'],['202608','202608']):
            with self.assertRaises(ValueError):
                selected(bad)

    def test_baselines(self):
        with (DOCS/'corrected-flows-2026-12-20.csv').open() as f:
            rows = {(r['month'],r['period']):r for r in csv.DictReader(f)}
        self.assertEqual(len(rows),120)
        self.assertEqual(sum(int(r['corrected']) for r in rows.values()),1230517232)
        for r in rows.values():
            self.assertEqual(int(r['corrected']), sum(int(r[k]) for k in ['old_model','aliases','split_utf8']))
        with (DOCS.parent/'research/od-checks-2026-12-13.csv').open() as f:
            for ref in csv.DictReader(f):
                r = rows[ref['month'].replace('-',''),ref['period']]
                for a,b in [('old_model','old'),('corrected','raw'),('aliases','aliases'),('split_utf8','split_utf8')]:
                    self.assertEqual(r[a],ref[b])

    @unittest.skipUnless(FULL.is_file() and SUMMARY.is_file(),'Requires both local databases')
    def test_artifacts(self):
        for path,count in [(FULL,39442957),(SUMMARY,0)]:
            with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
                self.assertEqual(db.execute('SELECT COUNT(*) FROM daily_od_flow').fetchone()[0],count)
                self.assertEqual(db.execute('SELECT COUNT(*) FROM archive_inputs').fetchone()[0],20)
                self.assertEqual(db.execute('SELECT SUM(flow_count) FROM real_od_flow').fetchone()[0],1230517232)
                self.assertEqual(db.execute('SELECT COUNT(*) FROM range_pagerank').fetchone()[0],31*118*6)
                self.assertEqual(db.execute("SELECT SUM(flow_count) FROM range_od_flow WHERE range_id='year:2025'").fetchone()[0],739724167)
                self.assertEqual(db.execute('SELECT COUNT(*) FROM date_ranges WHERE is_complete=0').fetchone()[0],3)


if __name__ == '__main__':
    unittest.main()
