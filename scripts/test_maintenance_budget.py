from datetime import datetime, timezone
from unittest import TestCase, main
from unittest.mock import patch

import maintenance_budget as budget
import retention


class MaintenanceTests(TestCase):
    def setUp(self):
        self.now = datetime(2026,12,17,4,tzinfo=timezone.utc)
        self.data = dict(checked_utc='2026-12-17T03:55Z', plan='paid', rows=100, action='purge',
                         used=dict(reads=100,writes=0,storage_bytes=1000),
                         recovery=dict(reads=100,writes=400,storage_bytes=500),
                         verification=dict(reads=100,writes=0,storage_bytes=50))

    def test_recovery_and_peak(self):
        self.assertEqual(budget.assess(self.data,self.now), dict(reads=400,writes=800,storage_bytes=1550))
        for key, value in [('writes',39_999_200),('reads',24_999_999_700),('storage_bytes',4_999_999_450)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                budget.assess({**self.data,'used':{**self.data['used'],key:value}},self.now)

    def test_unknown_and_stale(self):
        for change in [dict(plan='free'),dict(rows=True),dict(used=None),dict(verification={}),
                       dict(action='drop_origin_index'),dict(recovery=None),dict(rows=-1),
                       dict(checked_utc='2026-12-17T03:29Z'),dict(checked_utc='2026-12-17T04:01Z')]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                budget.assess({**self.data,**change}, self.now)

    def test_index_and_purge_stress(self):
        self.data.update(action='drop_origin_index',ddl=dict(reads=100,writes=100,storage_bytes=100))
        self.assertEqual(budget.assess(self.data,self.now)['writes'],500)
        self.data['ddl']['writes']=99
        with self.assertRaises(ValueError):
            budget.assess(self.data,self.now)
        for action, rows, factor in [('purge',5_491_539,4),('drop_origin_index',27_571_019,1)]:
            self.data.update(action=action,rows=rows)
            self.data['ddl']['writes']=rows
            self.data['recovery']['writes']=rows*factor
            with self.assertRaisesRegex(ValueError,'reaches limits'):
                budget.assess(self.data,self.now)

    def test_no_remote_process(self):
        for action in ('--dry-run','--purge'):
            with patch('sys.argv',['retention.py','--remote',action]), patch('retention.subprocess.run') as run, patch('sys.stderr'), self.assertRaises(SystemExit) as stop:
                retention.main()
            self.assertEqual(stop.exception.code,2)
            run.assert_not_called()

    def test_forecast(self):
        rows = list(budget.forecast())
        self.assertEqual(len(rows),48)
        self.assertEqual({r['scenario']:r['period'] for r in rows if r['flag']=='STOP'},
                         dict(catch_up='2027-03',partial='2027-08',blocked='2027-04'))
        self.assertEqual(rows[11]['last'],'2027-08')
        self.assertEqual(rows[11]['end_bytes'],4_528_191_200)
        for i in range(0,48,12):
            for prev, current in zip(rows[i:i+11],rows[i+1:i+12]):
                self.assertEqual(prev['end_bytes'],current['start_bytes'])
                self.assertGreaterEqual(current['peak_reserved_bytes'],current['end_bytes'])


if __name__ == '__main__':
    main()
