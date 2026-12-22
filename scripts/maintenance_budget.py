"""Offline D1 maintenance estimates. No remote execution or authorization."""
import argparse
import csv
from datetime import date, datetime, timedelta, timezone
import json
import sys

from d1_budget import LIMITS, PAIRS, RANKS, STORAGE, monthly_writes, reserve
from storage_projection import DOCS, project

WRITE_CAP = 40_000_000
READ_CAP = LIMITS['paid'][0]
FIELDS = ('reads', 'writes', 'storage_bytes')


def cost(data):
    if not isinstance(data, dict) or any(type(data.get(k)) is not int or data[k] < 0 for k in FIELDS):
        raise ValueError('Missing or invalid reads, writes or storage_bytes')
    return tuple(data[k] for k in FIELDS)


def assess(data, now=None):
    if not isinstance(data, dict) or data.get('plan') != 'paid':
        raise ValueError('Only reviewed Paid limits supported')
    now = now or datetime.now(timezone.utc)
    stamp = data.get('checked_utc')
    if not isinstance(stamp, str):
        raise ValueError('Missing UTC timestamp')
    checked = datetime.strptime(stamp, '%Y-%m-%dT%H:%MZ').replace(tzinfo=timezone.utc)
    if not timedelta(0) <= now-checked <= timedelta(minutes=30):
        raise ValueError('Stale or future account usage')
    rows = data.get('rows')
    if type(rows) is not int or rows <= 0:
        raise ValueError('Expected positive row count')
    action = data.get('action')
    if action == 'purge':
        work = (rows, 4*rows, 0)
    elif action == 'drop_origin_index':
        work = cost(data.get('ddl'))
        if work[1] < rows:
            raise ValueError('Reserve at least one stress write per index entry')
    else:
        raise ValueError('Unknown action')
    recovery = cost(data.get('recovery'))
    if not all(recovery) or recovery[1] < (rows if action == 'drop_origin_index' else 4*rows):
        raise ValueError('Incomplete recovery reserve')
    verify = cost(data.get('verification'))
    if not verify[0] or not verify[2]:
        raise ValueError('Missing read or temporary space reserve')
    totals = tuple(map(sum, zip(cost(data.get('used')), work, recovery, verify)))
    errors = [key for key, value, cap in zip(FIELDS, totals, (READ_CAP, WRITE_CAP, STORAGE)) if value >= cap]
    if errors:
        raise ValueError(f'{dict(zip(FIELDS, totals))} reaches limits: {errors}')
    return dict(zip(FIELDS, totals))


def month(offset):
    # Zero is the first missing data month under the historical snapshot.
    year, m = divmod(2026*12+8+offset, 12)
    return date(year, m+1, 1)


def forecast():
    with (DOCS/'storage-lean-2026-12-15.csv').open() as f:
        trial = list(csv.DictReader(f))
    with (DOCS/'d1-history-2026-12-14.csv').open() as f:
        history = {r['month']: int(r['daily']) for r in csv.DictReader(f)}
    base = project(trial, history)['retention_then_index']
    per_day = sum(history.values()) / (month(0)-date(2025,1,1)).days
    daily_bytes = sum(int(r['daily_od_flow_bytes'])-int(r['index_bytes']) for r in trial) / sum(int(r['rows']) for r in trial)
    for scenario, initial, released in [('monthly',1,1), ('catch_up',4,1), ('partial',1,0.7), ('blocked',1,0)]:
        size = base
        stopped = False
        offset = 0
        cutoff = date(2025,6,15)
        for period in range(1,13):
            end = date(2025+(5+period)//12, (5+period)%12+1, 15)
            expired = round((end-cutoff).days*per_day) if released else 0
            cutoff = end
            start = size
            writes = 3*expired
            reads = 200_000_000 if expired else 0
            size -= round(expired*daily_bytes*released)
            peak = start
            first = month(offset)
            for _ in range(initial if period == 1 else 1):
                target = month(offset)
                budget = reserve(target.year, target.month)
                daily = round(per_day*(month(offset+1)-target).days)
                reads += budget['reads']
                writes += monthly_writes(daily, PAIRS)-daily + 12*(PAIRS+RANKS)+100
                peak = max(peak, size+budget['storage_bytes'])
                size += round(daily*daily_bytes) + 4*(PAIRS+RANKS)*200
                offset += 1
            stop = peak >= STORAGE or writes >= WRITE_CAP or reads >= READ_CAP
            flag = 'AFTER_STOP' if stopped else ('STOP' if stop else 'REVIEW')
            stopped |= stop
            # Counterfactual unit-rate estimate only, even after a stop.
            storage_fee = max(0, (start+size)/2-STORAGE)*0.75/1e9
            read_fee = max(0, reads-READ_CAP)*0.001/1e6
            write_fee = max(0, writes-LIMITS['paid'][1])/1e6
            yield dict(period=f'2027-{period:02}', scenario=scenario, first=first.strftime('%Y-%m'),
                       last=target.strftime('%Y-%m'), start_bytes=start, expired_rows=expired,
                       reads_reserved=reads, writes_est=writes, peak_reserved_bytes=peak, end_bytes=size,
                       usage_usd_model=round(storage_fee+read_fee+write_fee,6), flag=flag)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    option = parser.add_mutually_exclusive_group(required=True)
    option.add_argument('--forecast', action='store_true')
    option.add_argument('--estimate', help='JSON budget scenario without credentials')
    args = parser.parse_args()
    if args.forecast:
        rows = list(forecast())
        writer = csv.DictWriter(sys.stdout, fieldnames=rows[0], lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    else:
        try:
            print('REVIEW ONLY', assess(json.loads(args.estimate)))
        except ValueError as exc:
            print('D1_BUDGET_BLOCKED', exc, file=sys.stderr)
            return 2


if __name__ == '__main__':
    sys.exit(main())
