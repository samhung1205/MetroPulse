"""Verify and recompute local monthly OD files without Wrangler, D1 or R2."""
import argparse
import csv
import json
import math
from pathlib import Path

from import_od_data import (PERIODS, compute_pagerank, get_all_station_ids,
                            normalize_pr, process_csv_stream, validate_od_month)


def verify(path, output):
    if getattr(path.stat(), 'st_flags', 0) & 0x40000000:  # macOS SF_DATALESS
        raise ValueError(f'File not stored locally: {path}')
    key = path.stem.removeprefix('od_')
    if not key.isdigit() or len(key) != 6:
        raise ValueError('Expected od_YYYYMM.csv')
    year, month = int(key[:4]), int(key[4:])
    print(f'{key} checking {path}', flush=True)
    flows, daily, rows, mapped, stats = process_csv_stream(year, month, False, str(path))
    validate_od_month(year, month, flows, daily, stats)
    del daily
    stations = get_all_station_ids()
    ranks = {}
    for period in PERIODS:
        pr = compute_pagerank(stations, flows[period])
        ranks[period] = normalize_pr(pr)
        if (len(pr) != len(stations) or set(pr) != set(stations)
                or not math.isclose(sum(pr.values()), 1.0, abs_tol=1e-9)
                or sorted(x[1] for x in ranks[period].values()) != list(range(1, len(stations) + 1))):
            raise ValueError(f'Invalid PageRank {period}')
    target = output / key
    target.mkdir(parents=True, exist_ok=False)
    with (target / 'monthly.csv').open('w', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['period', 'from_station_id', 'to_station_id', 'flow_count'])
        for period in PERIODS:
            for (start, end), n in sorted(flows[period].items()):
                writer.writerow([period, start, end, n])
    with (target / 'pagerank.csv').open('w', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['period', 'station_id', 'pr_value', 'pr_rank', 'normalized_score'])
        for period in PERIODS:
            for sid, values in ranks[period].items():
                writer.writerow([period, sid, *values])
    stats.update(rows=rows, mapped=mapped)
    (target / 'checks.json').write_text(json.dumps(stats, indent=2, ensure_ascii=False) + '\n')
    print(key, 'PASS', sum(sum(x.values()) for x in flows.values()), stats['r01'], flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    for path in args.files:
        verify(path, args.output)
