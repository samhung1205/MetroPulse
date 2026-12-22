"""Offline scenarios for the 2026-12-15 review. Never approves D1 operations."""
import csv
from pathlib import Path

DOCS = Path(__file__).resolve().parents[1] / 'docs/operations'


def project(samples, history):
    by_month = {r['month']: r for r in samples}
    if len(samples) != 3 or set(by_month) != {'202502', '202506', '202507'}:
        raise ValueError('Incomplete trial')
    if any(int(r['rows']) != history[m] for m, r in by_month.items()):
        raise ValueError('Row count mismatch')
    # September retention report. Assume no subsequent writes.
    original = 33_062_558
    purged = 4_739_203
    if sum(history.values()) != original + purged:
        raise ValueError('History changed')
    expired = sum(history[f'2025{m:02}'] for m in range(1, 6)) - purged
    expired += int(by_month['202506']['expired_sample'])
    remaining = original - expired
    baseline = 5_594_787_840
    retained = baseline - expired * 708_272_128 / purged
    def per_row(key):
        return sum(int(r[key]) for r in samples) / sum(int(r['rows']) for r in samples)
    index = per_row('index_bytes')
    candidate = per_row('candidate_bytes')
    daily = per_row('daily_od_flow_bytes')
    if not (0 < expired < original and 0 < index < daily and 0 < candidate < daily):
        raise ValueError('Invalid measurements')
    return dict(expired=expired, retention_writes=4*expired,
                index_only=round(baseline - original*index),
                retention_only=round(retained),
                retention_then_index=round(retained - remaining*index),
                lean_only=round(baseline - original*(daily-candidate)),
                lean_peak=round(baseline + original*candidate),
                lean_copy_writes=original,
                retention_then_lean_copy_writes=4*expired + remaining)


if __name__ == '__main__':
    with (DOCS/'storage-lean-2026-12-15.csv').open() as trial, (DOCS/'d1-history-2026-12-14.csv').open() as history:
        print(project(list(csv.DictReader(trial)), {r['month']:int(r['daily']) for r in csv.DictReader(history)}))
