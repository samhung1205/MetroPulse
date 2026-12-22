"""Fixed 2026-12-17 offline study. No SQL execution, D1 connection or maintenance permit."""
from collections import Counter
import csv
from datetime import date, timedelta
import re
import sys

from maintenance_budget import WRITE_CAP
from storage_projection import DOCS

# Last measured production reduction and post-retention size, September 2026.
REMOVED = 4_739_203
RELEASED = 708_272_128
BASE = 5_594_787_840
LIMIT = 5_000_000_000


def june_counts(lines, expected):
    counts = Counter()
    for line in lines:
        if re.match(r'INSERT (?:OR REPLACE )?INTO daily_od_flow ', line):
            counts.update(re.findall(r"'(2025-06-\d\d)'", line))
    if set(counts) != {f'2025-06-{d:02}' for d in range(1,31)} or sum(counts.values()) != expected:
        raise ValueError('June sample missing or inconsistent')
    return counts


def scenarios(history, june):
    if sum(history.values()) != 33_062_558 + REMOVED:
        raise ValueError('Historical snapshot changed')
    march_april = sum(history[f'20250{m}'] for m in range(1,5)) - REMOVED
    through_may = march_april + history['202505']
    for cutoff in (date(2025,5,1),date(2025,6,1),date(2025,6,17)):
        rows = march_april if cutoff.month == 5 else through_may + sum(
            n for day,n in june.items() if day < cutoff.isoformat())
        recovered = rows * RELEASED / REMOVED
        yield dict(last_day=cutoff-timedelta(days=1), rows=rows, writes=rows*4,
                   with_recovery=rows*8, write_margin=WRITE_CAP-rows*8,
                   projected_bytes=round(BASE-recovered),
                   at_80pct_bytes=round(BASE-0.8*recovered),
                   required_recovery_pct=round(100*(BASE-LIMIT)/recovered,2))


if __name__ == '__main__':
    with (DOCS/'d1-history-2026-12-14.csv').open() as f:
        history = {r['month']:int(r['daily']) for r in csv.DictReader(f)}
    with (DOCS.parents[1]/'scripts/output/od_202506.sql').open() as f:
        june = june_counts(f, history['202506'])
    rows = list(scenarios(history,june))
    writer = csv.DictWriter(sys.stdout, fieldnames=rows[0],lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
