import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

from build_corrected import IDS
from export_static import NO_ARRIVALS, day_kind, filename, statuses, write


def days(n):
    return {sid:set(range(n)) for sid in IDS}


class StaticExportTests(unittest.TestCase):
    def test_day_kind(self):
        self.assertEqual([day_kind(d) for d in ('2025-02-07','2025-02-08','2025-02-09','2025-02-28','2025-05-01','2026-05-01')],
                         ['weekday','weekday','weekend','weekend','weekday','weekend'])
        for year,off in ((2025,118),(2026,120),(2027,121)):  # totals published with each official calendar
            days = [(date(year,1,1)+timedelta(n)).isoformat() for n in range(365)]
            self.assertEqual(sum(day_kind(d)=='weekend' for d in days),off)
        with self.assertRaisesRegex(ValueError,'calendar'):
            day_kind('2031-01-01')

    def test_missing_data_is_never_guessed(self):
        came,left = days(31),days(31)
        for sid in NO_ARRIVALS:
            came[sid] = set()
        came['R01'] = left['R01'] = {30,31}
        found = statuses('2026-08-01','2026-08-31',31,came,left)
        self.assertEqual(found.pop('R01'),'partial_month')
        self.assertEqual(found,dict.fromkeys(NO_ARRIVALS,'no_arrivals'))
        came['BL07'] = set()
        with self.assertRaisesRegex(ValueError,'Unexpected gaps'):
            statuses('2026-08-01','2026-08-31',31,came,left)
        came['BL07'] = set(range(31))
        came['R01'] = left['R01'] = set()
        with self.assertRaisesRegex(ValueError,'Unexpected gaps'):
            statuses('2026-08-01','2026-08-31',31,came,left)
        self.assertEqual(statuses('2026-07-01','2026-07-31',31,came,left)['R01'],'not_open')

    def test_files(self):
        self.assertEqual(filename('台北101/世貿'),'台北101_世貿.json')
        with tempfile.TemporaryDirectory() as root:
            target = Path(root)/'202608'
            write({'stations.json':{'a':None},'od/西門.json':[]},target)
            self.assertEqual((target/'stations.json').read_text(),'{"a":null}')
            with self.assertRaisesRegex(ValueError,'exists'):
                write({},target)


if __name__=='__main__':
    unittest.main()
