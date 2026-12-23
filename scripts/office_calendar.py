"""Days off, make-up workdays and long holidays from the government office calendar (data.gov.tw dataset 14718).

scripts/office_calendar.json holds the years already checked. A new year is downloaded once, when the first month of it arrives.
    python3 scripts/office_calendar.py 2027    # download, check and store one year
"""
import csv
import io
import json
import re
import sys
import urllib.request
from datetime import date, timedelta
from pathlib import Path

FILE = Path(__file__).with_name('office_calendar.json')
DATASET = 'https://data.gov.tw/api/v2/rest/dataset/14718'
# event key -> name on the site, and the words the calendar uses for the day itself
EVENTS = {
    'lunar-new-year': ('春節', '春節'), 'peace-memorial-day': ('和平紀念日', '和平紀念日'),
    'qingming-childrens-day': ('兒童節及清明節', '清明節|民族掃墓節'), 'dragon-boat': ('端午節', '端午節'),
    'mid-autumn': ('中秋節', '中秋節'), 'national-day': ('國慶日', '國慶日'),
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fetch(url):
    require(re.match(r'https://(data|www\.dgpa)\.gov\.tw/', url), f'Unexpected calendar address {url}')
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'metropulse-updater'}), timeout=60) as r:
        return r.read()


def parse(year, text):
    """One year of the official file -> days off on weekdays, make-up workdays, and the long holidays."""
    rows = {}
    for r in csv.DictReader(io.StringIO(text)):
        day = r['西元日期'].strip()
        rows[date(int(day[:4]), int(day[4:6]), int(day[6:]))] = (r['是否放假'].strip(), (r['備註'] or '').strip())
    first, last = date(year, 1, 1), date(year, 12, 31)
    require(sorted(rows) == [first+timedelta(n) for n in range((last-first).days+1)], f'Calendar {year}: days are missing')
    require({v for v, _ in rows.values()} == {'0', '2'}, f'Calendar {year}: unknown codes')
    off = {d for d, (v, _) in rows.items() if v == '2'}
    events = {}
    for key, (_, word) in EVENTS.items():
        named = [d for d, (_, note) in rows.items() if d in off and re.search(word, note)]
        require(named, f'Calendar {year}: no {word}')
        start = end = named[0]
        while start-timedelta(1) in off:
            start -= timedelta(1)
        while end+timedelta(1) in off:
            end += timedelta(1)
        require((end-start).days < 12, f'Calendar {year}: {word} is {start} to {end}')
        if (end-start).days >= 2:   # a single day off in the middle of a week is not a long holiday
            events[key] = [start.isoformat(), end.isoformat()]
    return {'off': [d.isoformat() for d in sorted(off) if d.weekday() < 5],
            'work': [d.isoformat() for d in sorted(rows) if d.weekday() > 4 and d not in off], 'events': events}


def download(year):
    data = json.loads(fetch(DATASET))
    files = [x for x in data.get('result', data)['distribution']
             if x['resourceDescription'].startswith(f'{year-1911}年') and 'Google' not in x['resourceDescription']]
    require(files, f'The {year} office calendar is not published yet')
    files.sort(key=lambda x: re.search(r'files/(\d{6})/', x['resourceDownloadUrl'])[1])   # a revised file has a later folder
    raw = fetch(files[-1]['resourceDownloadUrl'])
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('big5')
    return parse(year, text)


def load(): return json.loads(FILE.read_text())


def ensure(year):
    """The stored year, or download and store it. Returns True when the file changed."""
    known = load() if FILE.exists() else {}
    if str(year) in known:
        return False
    known[str(year)] = download(year)
    FILE.write_text(json.dumps(dict(sorted(known.items())), ensure_ascii=False, indent=1)+'\n')
    return True


def day_kind(day):
    year = load_cached().get(day[:4])
    require(year, f'No office calendar for {day[:4]}')
    if day in year['work']:
        return 'weekday'
    return 'weekend' if day in year['off'] or date.fromisoformat(day).weekday() >= 5 else 'weekday'


def event_of(day):
    """'lunar-new-year-2026' when the day belongs to a long holiday, else None."""
    year = load_cached().get(day[:4])
    require(year, f'No office calendar for {day[:4]}')
    return next((f'{key}-{day[:4]}' for key, (a, b) in year['events'].items() if a <= day <= b), None)


_cache = {}
def load_cached():
    stamp = FILE.stat().st_mtime_ns
    if _cache.get('stamp') != stamp:
        _cache.update(stamp=stamp, data=load())
    return _cache['data']


if __name__ == '__main__':
    for y in sys.argv[1:]:
        print(y, 'stored' if ensure(int(y)) else 'already stored', load()[y])
