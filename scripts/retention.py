#!/usr/bin/env python3
"""
MetroPulse — daily_od_flow rolling retention（decision 2）
================================================================

政策：`daily_od_flow`（逐日粒度）採 rolling N 個月（預設 18 個月）保留窗口；
`real_od_flow`／`real_pagerank`／`range_od_flow`／`range_pagerank`／`date_ranges`／`data_months`
（月度／未來的年度／連假聚合結果）**永久保留，這支腳本永遠不會、也沒有能力刪除它們**——
它產生的 SQL 只有一種形態：`DELETE FROM daily_od_flow WHERE service_date < ?`，
沒有任何路徑觸碰其他表。

這個政策也是 decision 3（custom date range 只保證在仍有逐日粒度的日期範圍內可計算）
的資料層基礎：`--dry-run`／`--purge` 都會回報「執行後，daily_od_flow 目前還涵蓋哪個
日期區間」，這個區間就是未來 custom range 功能應該拿來檢查查詢範圍是否可行的依據。

用法：
  python3 scripts/retention.py --dry-run                              # 預設：只回報，不刪除
  python3 scripts/retention.py --dry-run --window-months 24           # 調整保留窗口再預覽
  python3 scripts/retention.py --purge                                # 實際刪除窗口外的 daily_od_flow 列
  正式操作暫停，--remote 在連線前停止，包含 dry-run。
"""

import argparse
import json
import os
import subprocess
import sys
from datetime import date, timedelta


def _wrangler_bin(project_root: str) -> str:
    wrangler_local = os.path.join(project_root, 'node_modules', '.bin', 'wrangler')
    return wrangler_local if os.path.exists(wrangler_local) else 'wrangler'


def d1_query(sql: str, project_root: str, remote: bool, db_name: str) -> list[dict]:
    wrangler_bin = _wrangler_bin(project_root)
    cmd = [wrangler_bin, 'd1', 'execute', db_name, '--json',
           '--remote' if remote else '--local', '--command', sql]
    env = os.environ.copy()
    env.setdefault('CI', '1')
    result = subprocess.run(cmd, cwd=project_root, env=env, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"[錯誤] 查詢失敗：{sql[:160]}...", file=sys.stderr)
        print(result.stderr, file=sys.stderr)
        sys.exit(1)
    payload = json.loads(result.stdout)
    return payload[0]['results']


def d1_exec(sql: str, project_root: str, remote: bool, db_name: str) -> dict:
    wrangler_bin = _wrangler_bin(project_root)
    cmd = [wrangler_bin, 'd1', 'execute', db_name, '--json',
           '--remote' if remote else '--local', '--command', sql]
    env = os.environ.copy()
    env.setdefault('CI', '1')
    result = subprocess.run(cmd, cwd=project_root, env=env, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"[錯誤] 執行失敗：{sql[:160]}...", file=sys.stderr)
        print(result.stderr, file=sys.stderr)
        sys.exit(1)
    return json.loads(result.stdout)[0]


def months_ago(today: date, n: int) -> date:
    """回傳 today 往前推 n 個月的同一天（day-of-month 超過目標月天數時夾到月底）。"""
    year = today.year
    month = today.month - n
    while month <= 0:
        month += 12
        year -= 1
    import calendar as _cal
    last_day = _cal.monthrange(year, month)[1]
    day = min(today.day, last_day)
    return date(year, month, day)


def find_unmaterialized_ranges_at_risk(cutoff_str: str, project_root: str, remote: bool, db_name: str) -> dict:
    """
    Retention safety guard（Phase 3B，年度檢查於 Release Hardening 收緊）：

    daily_od_flow 是連假／年度 range materialization 的唯一輸入。如果一個連假事件已經登錄在
    holiday_events，但還沒被 materialize_holiday_range.py 成功算過（is_complete=1），這次
    purge 一旦刪掉它涵蓋的日期，這個連假就永遠無法被重新計算——不是「之後再補算」，是「資料
    已經不存在了」。同樣的風險也適用於年度：不管這個年度曾經被檢查過（date_ranges 有
    is_complete=0 的狀態列）、還是**從未執行過** materialize_year_range.py（date_ranges 完全
    沒有這個 range_id 的列），只要它還沒被標記為完整（is_complete=1），purge 掉它涵蓋的任何
    一天都可能讓這個年度永遠無法被完整計算。

    這裡回傳兩份清單：
      - holidays_at_risk：holiday_events 裡「起始日期落在 purge 範圍內」且尚未完整 materialize
        的事件。**只保護已登錄的連假**——holiday_events 是唯一的已知連假名冊，系統沒有辦法、
        也不假裝能保護一個從未登錄過的連假（例如還沒人力key進 holiday_events 的下一屆春節）。
      - years_at_risk：從**即將被這次 purge 刪除的 daily_od_flow 列**本身反推出受影響的曆年
        （`substr(service_date,1,4)`），再 LEFT JOIN `date_ranges` 檢查每個受影響年度是否已有
        `is_complete=1` 的永久 range。沒有 JOIN 到任何列（代表這個年度從未被 materialize 過）
        與 JOIN 到 `is_complete=0`（代表曾被檢查但不完整）都會被抓出來——這是這次修正的重點：
        舊版只查「date_ranges 裡已經有 is_complete=0 狀態列」的年度，會漏掉「連一次
        materialize_year_range.py 都沒跑過」的年度，因為那樣的年度在 date_ranges 完全沒有
        任何記錄可查。

    只要任一清單非空，--purge 就必須拒絕執行（除非明確傳入 override），--dry-run 則只是提前示警。
    """
    holidays_at_risk = d1_query(
        f"SELECT h.event_key, h.year, h.name_zh, h.start_date, h.end_date "
        f"FROM holiday_events h "
        f"WHERE h.start_date < '{cutoff_str}' "
        f"AND NOT EXISTS ("
        f"  SELECT 1 FROM date_ranges d "
        f"  WHERE d.range_id = 'holiday:' || h.event_key || ':' || h.year AND d.is_complete = 1"
        f") ORDER BY h.start_date",
        project_root, remote, db_name,
    )
    years_at_risk = d1_query(
        f"SELECT y.year, dr.is_complete, dr.start_date, dr.end_date, "
        f"dr.day_count, dr.expected_day_count, dr.coverage_note "
        f"FROM ("
        f"  SELECT DISTINCT substr(service_date, 1, 4) as year FROM daily_od_flow "
        f"  WHERE service_date < '{cutoff_str}'"
        f") y "
        f"LEFT JOIN date_ranges dr ON dr.range_id = 'year:' || y.year "
        f"WHERE dr.is_complete IS NULL OR dr.is_complete = 0 "
        f"ORDER BY y.year",
        project_root, remote, db_name,
    )
    return {'holidays_at_risk': holidays_at_risk, 'years_at_risk': years_at_risk}


def permanent_table_counts(project_root: str, remote: bool, db_name: str) -> dict:
    """永久保留表的列數快照，purge 前後都會印出來，讓「這些表完全沒被動過」肉眼可驗證。"""
    row = d1_query(
        "SELECT "
        "(SELECT COUNT(*) FROM real_od_flow) AS real_od_flow, "
        "(SELECT COUNT(*) FROM real_pagerank) AS real_pagerank, "
        "(SELECT COUNT(*) FROM range_od_flow) AS range_od_flow, "
        "(SELECT COUNT(*) FROM range_pagerank) AS range_pagerank, "
        "(SELECT COUNT(*) FROM date_ranges) AS date_ranges, "
        "(SELECT COUNT(*) FROM data_months) AS data_months",
        project_root, remote, db_name,
    )[0]
    return row


def main():
    parser = argparse.ArgumentParser(description='daily_od_flow rolling retention（永久保留 monthly/range 聚合）')
    parser.add_argument('--window-months', type=int, default=18, help='保留窗口（月），預設 18')
    action = parser.add_mutually_exclusive_group()
    action.add_argument('--dry-run', action='store_true', help='只回報，不刪除（未指定 --purge 時的預設行為）')
    action.add_argument('--purge', action='store_true', help='實際執行刪除')
    parser.add_argument('--remote', action='store_true')
    parser.add_argument(
        '--batch-days', type=int, default=7,
        help='PURGE 分批天數，預設 7 天一批（production hotfix，2026-09）：單一 DELETE 涵蓋整個保留窗口外'
             '的資料（production 規模可達數百萬列）會讓 remote D1 觸發「D1 DB exceeded its CPU time '
             'limit and was reset」（code 7429）——這是 Cloudflare 官方對此錯誤的建議處理方式'
             '（split the query into smaller shards）。dry-run 不受影響，只有 --purge 實際執行時才分批。'
    )
    parser.add_argument('--db-name', dest='db_name', type=str, default='mrt-rank-db')
    parser.add_argument('--as-of', type=str, default='', help='以指定日期（YYYY-MM-DD）取代「今天」計算窗口，供測試使用')
    parser.add_argument(
        '--acknowledge-unmaterialized-ranges', action='store_true',
        help='明確承認並略過 unmaterialized holiday/year range 的 purge 保護（不是預設行為，'
             '每次都要明確傳入——不要 silent purge）'
    )
    args = parser.parse_args()

    if args.remote:
        parser.error('D1_BUDGET_BLOCKED 正式清理與遠端試跑暫停。請先用 maintenance_budget.py 離線評估。')
    do_purge = args.purge
    project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    today = date.fromisoformat(args.as_of) if args.as_of else date.today()
    cutoff = months_ago(today, args.window_months)
    cutoff_str = cutoff.isoformat()

    print(f"\n{'='*64}")
    print(f"  daily_od_flow retention — 保留窗口 {args.window_months} 個月")
    print(f"  基準日：{today.isoformat()}　cutoff（含 cutoff 當天在內都保留)：{cutoff_str}")
    print(f"  模式：{'PURGE（實際刪除）' if do_purge else 'DRY-RUN（不會刪除任何資料）'}")
    print(f"{'='*64}\n")

    before = permanent_table_counts(project_root, args.remote, args.db_name)
    print("[確認] 永久保留表目前列數（操作前）：")
    print(f"  {json.dumps(before, ensure_ascii=False)}")

    scope = d1_query(
        f"SELECT COUNT(*) as rows_to_purge, MIN(service_date) as earliest, MAX(service_date) as latest, "
        f"COUNT(DISTINCT substr(service_date,1,7)) as distinct_months "
        f"FROM daily_od_flow WHERE service_date < '{cutoff_str}'",
        project_root, args.remote, args.db_name,
    )[0]

    remaining_window = d1_query(
        f"SELECT MIN(service_date) as earliest, MAX(service_date) as latest, COUNT(*) as rows "
        f"FROM daily_od_flow WHERE service_date >= '{cutoff_str}'",
        project_root, args.remote, args.db_name,
    )[0]

    print(f"\n[範圍] 窗口外（service_date < {cutoff_str}），將{'被刪除' if do_purge else '會被刪除（dry-run，尚未執行）'}：")
    print(f"  {scope['rows_to_purge']:,} 列，涵蓋 {scope['distinct_months']} 個月份"
          f"（{scope['earliest']} ~ {scope['latest']}）" if scope['rows_to_purge'] else "  0 列——目前沒有任何資料落在保留窗口之外。")

    print(f"\n[範圍] 窗口內（service_date >= {cutoff_str}），{'將' if not do_purge else '執行後仍'}保留：")
    print(f"  {remaining_window['rows']:,} 列（{remaining_window['earliest']} ~ {remaining_window['latest']}）")

    # Retention safety guard：在決定是否清理之前，先確認 purge 範圍內沒有「已登錄但尚未
    # materialize」的連假／年度 range——這些 range 一旦連 daily_od_flow 都被刪了，就永遠無法
    # 重新計算，不是「之後再補」的問題。
    at_risk = find_unmaterialized_ranges_at_risk(cutoff_str, project_root, args.remote, args.db_name)
    holidays_at_risk = at_risk['holidays_at_risk']
    years_at_risk = at_risk['years_at_risk']
    if holidays_at_risk or years_at_risk:
        print(f"\n⚠️  [Retention safety guard] 偵測到尚未 materialize、且會被這次 purge 波及的 range：")
        for h in holidays_at_risk:
            print(f"  - 連假 {h['name_zh']}（{h['event_key']}:{h['year']}）：{h['start_date']} ~ {h['end_date']}"
                  f" — 已登錄 holiday_events，但尚未完整 materialize")
        for y in years_at_risk:
            if y.get('start_date') is None:
                print(f"  - 年度 year:{y['year']}：從未執行過 materialize_year_range.py，"
                      f"date_ranges 沒有任何記錄")
            else:
                note = f"（{y['coverage_note']}）" if y.get('coverage_note') else ''
                print(f"  - 年度 year:{y['year']}：{y['start_date']} ~ {y['end_date']} — 曾被計算但尚未完整{note}")
        print(f"  這次 purge 若執行，這些 range 涵蓋的 daily_od_flow 會被永久刪除，之後無法再重新計算。")
        print(f"  建議：先執行 materialize_holiday_range.py / materialize_year_range.py 把這些 range 算完，")
        print(f"        或使用 --acknowledge-unmaterialized-ranges 明確承認並略過這個保護。")

    if not scope['rows_to_purge']:
        print("\n沒有需要清理的資料，結束。")
        return

    if do_purge and (holidays_at_risk or years_at_risk) and not args.acknowledge_unmaterialized_ranges:
        print(f"\n🚫 [Retention safety guard] 拒絕執行 purge——不要 silent purge。", file=sys.stderr)
        print(f"   請先把上方列出的 range materialize 完成，或明確加上 --acknowledge-unmaterialized-ranges。", file=sys.stderr)
        sys.exit(1)

    if not do_purge:
        print(f"\n這是 dry-run：以上是「如果現在執行 --purge」會發生的事，尚未刪除任何資料。")
        print(f"monthly/range 聚合表（real_*/range_*/date_ranges/data_months）不受任何影響——")
        print(f"這支腳本產生的唯一 DELETE 目標是 daily_od_flow，其餘表完全沒有對應的刪除路徑。")
        return

    # 分批 DELETE（production hotfix，2026-09）：語意仍然只有「service_date < cutoff」，只是
    # 拆成多個獨立 commit 的 [batch_start, batch_end) 區間依序執行，避免單一大範圍 DELETE 在
    # remote D1 觸發 code 7429（CPU time limit）。每批各自 commit，任一批失敗立即中止（d1_exec
    # 內部已經是 sys.exit(1)），批次邊界資訊會先印出，失敗時能清楚看到卡在哪一天。
    #
    # Rerun-safe：batch_start 一律取「這次執行當下」scope['earliest']（已受 cutoff 篩選的
    # daily_od_flow 實際最早日期），如果上次執行只刪到一半就中斷，重新執行時 scope['earliest']
    # 會自動反映「還剩下哪些日期沒刪」，批次排程從那裡重新開始，不會重複刪除、也不需要人工指定
    # 從哪裡接續。
    print(f"\n[執行] 分批 DELETE FROM daily_od_flow WHERE service_date < '{cutoff_str}'"
          f"（每批 {args.batch_days} 天，batch commit）...")
    total_deleted = 0
    batch_num = 0
    current = date.fromisoformat(scope['earliest'])
    while current < cutoff:
        batch_end = min(current + timedelta(days=args.batch_days), cutoff)
        batch_num += 1
        print(f"  [批次 {batch_num}] {current.isoformat()} ~ {batch_end.isoformat()}（不含）... ", end='', flush=True)
        result = d1_exec(
            f"DELETE FROM daily_od_flow WHERE service_date >= '{current.isoformat()}' "
            f"AND service_date < '{batch_end.isoformat()}'",
            project_root, args.remote, args.db_name,
        )
        changes = result.get('meta', {}).get('changes')
        if changes is None:
            # 本地 wrangler d1 execute 的 meta 不含 changes 欄位（remote 才有）；不要把
            # 「不知道」誤報成「刪了 0 列」。
            print("已刪除（本地 wrangler 未回報確切列數，remote 執行時才會有 changes）")
        else:
            total_deleted += changes
            print(f"已刪除 {changes:,} 列")
        current = batch_end

    print(f"\n  分批 purge 完成：共 {batch_num} 批，總計刪除 {total_deleted:,} 列。")

    after = permanent_table_counts(project_root, args.remote, args.db_name)
    print("\n[確認] 永久保留表列數（操作後，必須與操作前完全相同）：")
    print(f"  {json.dumps(after, ensure_ascii=False)}")
    if after != before:
        print("\n🚨 CRITICAL：永久保留表的列數在 purge 前後不一致！這不應該發生，", file=sys.stderr)
        print("   請立即停止使用這個結果並回報——retention 腳本理論上不可能觸碰這些表。", file=sys.stderr)
        sys.exit(1)
    print("  ✅ 與操作前完全相同，monthly/range 聚合資料未受影響。")

    final_window = d1_query(
        "SELECT MIN(service_date) as earliest, MAX(service_date) as latest, COUNT(*) as rows FROM daily_od_flow",
        project_root, args.remote, args.db_name,
    )[0]
    print(f"\n[結果] daily_od_flow 目前可用的逐日粒度範圍（decision 3 custom range 的可行性依據）：")
    print(f"  {final_window['earliest']} ~ {final_window['latest']}（共 {final_window['rows']:,} 列）")
    print()


if __name__ == '__main__':
    main()
