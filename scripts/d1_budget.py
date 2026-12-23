"""Local D1 planning only. Never opens a database, runs Wrangler or contacts an API."""
import argparse
import calendar
import csv
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
# Includes the row, composite PK and secondary indexes in migrations 0002/0004.
RANKS = 118 * 6
PAIRS = RANKS * 118
LIMITS = {'free': (5_000_000, 100_000), 'paid': (25_000_000_000, 50_000_000)}
STORAGE = 5_000_000_000


def monthly_writes(daily, monthly):
    return 4 * daily + 7 * (monthly + RANKS) + 5


def history(directory):
    for path in sorted(directory.glob('manifest_??????.json')):
        data = json.loads(path.read_text())
        key = f"{data['year']:04d}{data['month']:02d}"
        if data.get('db_name') != 'mrt-rank-db' or not data.get('imported_at'):
            continue
        if (path.stem != 'manifest_'+key or data['range']['range_id'] != f'month:{key[:4]}-{key[4:]}'
                or data['range']['range_pagerank_row_count'] != RANKS):
            raise ValueError(f'Unexpected manifest {path.name}')
        daily, monthly = data['daily_od_flow_row_count'], data['range']['range_od_flow_row_count']
        yield dict(month=key, imported_at=data['imported_at'], daily=daily, monthly=monthly,
                   indexed_daily=4*daily, estimated_writes=monthly_writes(daily,monthly))


def reserve(year, month, maintenance=False):
    # Planning envelope, not a D1 meter. Assume a full station matrix each day.
    daily = PAIRS * calendar.monthrange(year,month)[1]
    # Include a year and one holiday (delete + rebuild) and metadata headroom.
    writes = monthly_writes(daily, PAIRS) * (2 if maintenance else 1) + 12*(PAIRS+RANKS)+100
    # Allow for preflight, parity and additional range scans. Storage proxy includes indexes.
    return dict(reads=200_000_000, writes=writes, storage_bytes=(daily+4*(PAIRS+RANKS))*200)


def check_budget(raw, year, month, maintenance=False, now=None):
    """Reject unknown/stale data even before the existing remote preflight."""
    if not raw:
        raise ValueError('缺少本期帳戶額度，未授權連線')
    usage = json.loads(raw)
    if not isinstance(usage,dict) or usage.get('target') != f'{year:04d}-{month:02d}':
        raise ValueError('額度資料與目標月份不符')
    plan = usage.get('plan')
    if not isinstance(plan,str) or plan not in LIMITS:
        raise ValueError('缺少方案 free / paid')
    now = now or datetime.now(timezone.utc)
    stamp = usage.get('checked_utc')
    if not isinstance(stamp,str):
        raise ValueError('缺少 UTC 核對時間')
    checked = datetime.strptime(stamp,'%Y-%m-%dT%H:%MZ').replace(tzinfo=timezone.utc)
    if not timedelta(0) <= now-checked <= timedelta(minutes=30):
        raise ValueError('額度核對時間為未來或已超過 30 分鐘')
    limits = dict(zip(('reads','writes','storage_bytes'),(*LIMITS[plan],STORAGE)))
    needed = reserve(year, month, maintenance)
    errors = []
    for key, limit in limits.items():
        used = usage.get(key)
        if type(used) is not int or used < 0:
            raise ValueError(f'{key} 必須提供帳戶已使用量（非負整數）')
        if used + needed[key] >= limit:
            errors.append(f'{key} 已用 {used:,}，預留 {needed[key]:,}，內含 {limit:,}')
    if errors:
        raise ValueError(' / '.join(errors))
    return needed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--history', action='store_true', help='Print historical manifest estimates as CSV')
    parser.add_argument('--target', help='YYYY-MM for a new month')
    parser.add_argument('--usage', help='JSON snapshot of account usage, no credentials')
    args = parser.parse_args()
    if args.history:
        rows = list(history(ROOT/'scripts/output'))
        if not rows:
            parser.error('No local import manifests')
        writer = csv.DictWriter(sys.stdout,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
        return
    if not args.target:
        parser.error('Specify --target YYYY-MM or --history')
    try:
        target = datetime.strptime(args.target,'%Y-%m')
        print('預留情境',json.dumps(reserve(target.year,target.month)))
        check_budget(args.usage,target.year,target.month)
    except ValueError as exc:
        print(f'D1_BUDGET_BLOCKED {exc}',file=sys.stderr)
        return 2
    print('額度情境檢查通過，僅供估算，未連線或執行匯入。')


if __name__ == '__main__':
    sys.exit(main())
