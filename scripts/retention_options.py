"""Offline 2026-12-18 analysis. No D1 access, R2 access or policy changes."""
import csv
import hashlib
import json
from math import ceil
from pathlib import Path
import sys

from d1_budget import reserve
from plan_b_storage import BASE, RELEASED, REMOVED, WRITE_CAP, DOCS

ROOT = Path(__file__).resolve().parent / 'output'
CURRENT = 33_062_558
RATE = RELEASED / REMOVED


def inventory(months, root=ROOT):
    for key in months:
        manifest = root / f'manifest_{key}.json'
        if not resident(manifest):
            raise ValueError(f'No local manifest for {key}')
        m = json.loads(manifest.read_bytes())
        sha = m['checksum_sha256_etl_computed']
        if key != f"{m['year']}{m['month']:02}" or len(bytes.fromhex(sha)) != 32:
            raise ValueError(key)
        raw = root / 'raw-cache' / f'od_{key}.csv'
        status = 'missing'
        if raw.exists():
            status = 'placeholder'
            if resident(raw):
                with raw.open('rb') as f:
                    digest = hashlib.file_digest(f, 'sha256').hexdigest()
                status = 'verified' if digest == sha and raw.stat().st_size == m['bytes_read'] else 'mismatch'
        expected = f'raw/{key}/od_{key}_{sha[:16]}.csv'
        recorded = (m['r2_upload_status'] == 'success' and m['r2_object_key'] == expected
                    and m['r2_bucket'] == 'metropulse-raw-od-archive')
        yield dict(month=key, raw_bytes=m['bytes_read'], sha256=sha, local=status,
                   manifest_upload=m['r2_upload_status'], archive_key_matches=recorded)


def resident(path):
    return path.is_file() and not path.is_symlink() and not getattr(path.stat(), 'st_flags', 0) & 0x40000000


def options(history):
    if list(history) != [f'{2025+i//12}{1+i%12:02}' for i in range(20)] or sum(history.values()) != CURRENT+REMOVED:
        raise ValueError('Historical baseline changed')
    # Preserve both full boundary months for this comparison. No inferred daily counts.
    for months, first in [(12,'202512'), (6,'202606'), (0,None)]:
        kept = sum(n for k,n in history.items() if first and k >= first)
        drop = CURRENT-kept
        size = round(BASE-drop*RATE)
        # Steady state using the latest N full observed months, current permanent footprint.
        full = sum(list(history.values())[-months:]) if months else 0
        steady = round(BASE-(CURRENT-full)*RATE)
        yield dict(months=months, keep_from=first or 'none', kept=kept, removed=drop,
                   deletion_writes=4*drop, recovery_included=8*drop,
                   min_cycles=ceil(8*drop/WRITE_CAP), projected_bytes=size,
                   at_80pct_bytes=round(BASE-.8*drop*RATE), full_window_bytes=steady,
                   with_31d_reserve=steady+reserve(2026,12)['storage_bytes'])


if __name__ == '__main__':
    with (DOCS/'d1-history-2026-12-14.csv').open() as f:
        history = {r['month']:int(r['daily']) for r in csv.DictReader(f)}
    mode, = sys.argv[1:]
    rows = list({'inventory':inventory, 'options':options}[mode](history))
    writer = csv.DictWriter(sys.stdout, fieldnames=rows[0], lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
    if any(row.get('local') == 'mismatch' for row in rows):
        sys.exit('Original CSV mismatch')
