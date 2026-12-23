"""The update command without network or real data: which periods a month completes, refusals, and the way back."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import export_total as t
import office_calendar
import update_month as u

ALL = [f'{2025+i//12}{i%12+1:02}' for i in range(20)]
CALENDAR = office_calendar.load()


class Response:
    def __init__(self, body, **headers):
        self.body,self.headers = body,{'Content-Length':str(len(body)),**{k.replace('_','-'):v for k,v in headers.items()}}
    def __enter__(self): return self
    def __exit__(self, *_): return False
    def read(self): return self.body


class UpdateTests(unittest.TestCase):
    def folder(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        return Path(root.name)

    def test_periods_completed_by_a_month(self):
        done = {f'{e}-{y}' for y,c in CALENDAR.items() for e,(_,b) in c['events'].items() if b<'2026-09'}|{'year-2025'}
        self.assertEqual(len(done),11)
        ids = lambda month,have: [x[0] for x in u.completed(month,have,done,CALENDAR)]
        self.assertEqual(ids('202609',ALL),['mid-autumn-2026'])
        self.assertEqual(ids('202610',[*ALL,'202609']),['mid-autumn-2026','national-day-2026'])   # still missing, so found again
        done |= {'mid-autumn-2026','national-day-2026'}
        eleven = [*ALL,'202609','202610']
        self.assertEqual(ids('202611',eleven),[])
        self.assertEqual(ids('202612',[*eleven,'202611']),['year-2026'])
        self.assertEqual(ids('202612',eleven),[])   # November missing: no year from 11 months
        self.assertEqual(ids('202701',[*ALL,*(f'2026{m:02}' for m in range(9,13))]),['year-2026'])

    def test_range_across_two_months(self):
        self.assertEqual(u.spanned('2025-01-25','2025-02-02'),{'202501','202502'})

    def test_calendar_rejects_a_broken_file(self):
        for text in ('西元日期,星期,是否放假,備註\n20280101,六,2,\n',''):
            with self.assertRaises(ValueError):
                office_calendar.parse(2028,text)
        with self.assertRaisesRegex(ValueError,'address'):
            office_calendar.fetch('http://example.test/x.csv')

    def test_download_in_parts(self):
        body = bytes(range(256))*70000   # three parts
        seen = []
        def answer(req, timeout):
            a,b = map(int,req.get_header('Range')[6:].split('-'))
            seen.append(req.get_header('If-match'))
            return Response(body[a:b+1],Content_Range=f'bytes {a}-{b}/{len(body)}',ETag='v1',Last_Modified='today')
        with mock.patch.object(u,'WORK',self.folder()), mock.patch.object(u.urllib.request,'urlopen',side_effect=answer) as web:
            got = u.download('202609')
            self.assertEqual((u.WORK/'raw/od_202609.csv').read_bytes(),body)
            self.assertEqual(seen,[None,'v1','v1','v1'])
            self.assertEqual(u.download('202609'),got)
            self.assertEqual(web.call_count,5)   # the second time only asks for the version
            (u.WORK/'raw/od_202609.csv').write_bytes(body[:-1]+b'x')
            self.assertEqual(u.download('202609'),got)   # a damaged copy is fetched again
            self.assertEqual((u.WORK/'raw/od_202609.csv').read_bytes(),body)

    def test_short_download_is_refused(self):
        def answer(req, timeout):
            r = Response(b'ab',Content_Range='bytes 0-0/9',ETag='v1',Last_Modified='today')
            r.body = b'a'
            return r
        with mock.patch.object(u,'WORK',self.folder()), mock.patch.object(u.time,'sleep'), \
                mock.patch.object(u.urllib.request,'urlopen',side_effect=answer), self.assertRaisesRegex(ValueError,'lost'):
            u.download('202609')

    def test_strange_totals_stop_the_update(self):
        d = lambda n: {'arrivals':{'all':{'night':[n,None]}}}
        root = self.folder()
        (root/'202608').mkdir()
        (root/'202608/stations.json').write_text(json.dumps(d(100)))
        with mock.patch.object(u,'DATA',root):
            self.assertEqual(u.plausible({'stations.json':d(90)},'202609','202608'),(90,100))
            for n in (20,200):
                with self.assertRaises(ValueError):
                    u.plausible({'stations.json':d(n)},'202609','202608')

    def month(self, name, n):
        new = t.empty()
        new['months'],new['days'],new['events'] = [name],{'weekday':20,'weekend':8,'holiday':3},['new-'+name]
        new['opened'] = {'R01':{'weekday':1,'weekend':1,'holiday':0}} if name>'202608' else {}
        new['counts']['holiday']['night'][0][1] = n
        return new

    def test_a_month_is_added_to_the_total_once_and_in_order(self):
        one = t.add(t.empty(),self.month('202608',5))
        two = t.add(one,self.month('202609',7))
        self.assertEqual((two['months'],two['days']),(['202608','202609'],{'weekday':40,'weekend':16,'holiday':6}))
        self.assertEqual(two['counts']['holiday']['night'][0][1],12)
        self.assertEqual(one['counts']['holiday']['night'][0][1],5)   # the total before is not touched
        self.assertEqual(two['opened'],{'R01':{'weekday':1,'weekend':1,'holiday':0}})
        for again in ('202608','202609','202611'):
            with self.assertRaises(ValueError):
                t.add(two,self.month(again,1))

    def test_every_day_has_one_kind(self):
        for day,kind in {'2026-02-16':'holiday','2026-11-07':'weekend','2026-11-09':'weekday','2026-10-10':'holiday'}.items():
            self.assertEqual(t.kind_of(day),kind,day)

    def test_way_back(self):
        root = self.folder()
        for f,s in {'public/data/202608/stations.json':'8','public/data/station/a.json':'old','public/data/total/od/a.json':'old','src/data/month.json':'08'}.items():
            (root/f).parent.mkdir(parents=True,exist_ok=True)
            (root/f).write_text(s)
        with mock.patch.multiple(u,ROOT=root,DATA=root/'public/data',WORK=root/'w',BEFORE=root/'w/before',call=mock.Mock()):
            u.WORK.mkdir()
            u.keep()
            (root/'public/data/202609').mkdir()
            (root/'public/data/202610.partial').mkdir()
            (root/'public/data/station/a.json').write_text('new')
            (root/'public/data/station/b.json').write_text('new')
            u.shutil.rmtree(root/'public/data/total')
            (root/'public/data/total').mkdir()
            (root/'public/data/total/stations.json').write_text('new')
            (root/'docs/operations').mkdir(parents=True)
            (root/'docs/operations/od-sources.csv').write_text('new')
            (root/'src/data/month.json').write_text('09')
            u.restore()
            self.assertFalse(u.BEFORE.exists())
        left = {str(f.relative_to(root)):f.read_text() for f in root.rglob('*') if f.is_file()}
        self.assertEqual(left,{'public/data/202608/stations.json':'8','public/data/station/a.json':'old','public/data/total/od/a.json':'old','src/data/month.json':'08'})
        self.assertEqual([d.name for d in (root/'public/data').iterdir() if d.name.startswith('2026')],['202608'])

    def test_failed_test_stops(self):
        with self.assertRaisesRegex(ValueError,'(?s)bad.*FAIL reason'), mock.patch.object(u,'say'):
            u.together({'good':(['true'],{}),'bad':(['sh','-c','echo noise; echo FAIL reason; exit 1'],{})})


if __name__=='__main__':
    unittest.main()
