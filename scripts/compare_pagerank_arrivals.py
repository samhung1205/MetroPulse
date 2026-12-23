#!/usr/bin/env python3
"""PageRank against average daily arrivals, from the static files only.

With --write, refresh src/data/pagerank-arrivals.json, the numbers shown on /method.
"""
import json
import sys

import numpy as np

PAGE = "src/data/pagerank-arrivals.json"
MONTH = "src/data/month.json"
PERIODS = ("morning_peak", "morning", "noon", "afternoon", "evening_peak", "night")


def ranks(v):
    """Average ranks for ties."""
    _, inverse, count = np.unique(v, return_inverse=True, return_counts=True)
    last = np.cumsum(count)
    return (last - (count - 1) / 2)[inverse]


def compare(names, pr, arrivals):
    keep = [i for i in range(len(names)) if pr[i] is not None and arrivals[i] is not None]
    n = [names[i] for i in keep]
    p, a = (np.array([v[i] for i in keep], float) for v in (pr, arrivals))
    top = np.argsort(-a)[3:]
    slope, intercept = np.polyfit(a, p, 1)
    gap = (p / (slope * a + intercept) - 1) * 100
    order = np.argsort(gap)
    rank_shift = ranks(-a) - ranks(-p)
    return {
        "stations": len(n), "pearson": np.corrcoef(a, p)[0, 1],
        "without_top3": np.corrcoef(a[top], p[top])[0, 1],
        "rank": np.corrcoef(ranks(a), ranks(p))[0, 1],
        "low": [(n[i], round(float(gap[i]), 1)) for i in order[:5]],
        "high": [(n[i], round(float(gap[i]), 1)) for i in order[::-1][:5]],
        "over5": int((abs(gap) > 5).sum()), "over10": int((abs(gap) > 10).sum()),
        "max_rank_shift": (n[int(np.argmax(abs(rank_shift)))], float(max(abs(rank_shift)))),
        "gap": dict(zip(n, gap)),
    }


def page_data(s, out):
    """Everything /method needs. The page writes its sentences from these rows."""
    rows = []
    for label, r in out.items():
        kind, period = label.split()
        low, high = min(r["gap"], key=r["gap"].get), max(r["gap"], key=r["gap"].get)
        rows.append({"kind": kind, "period": period, "pearson": round(float(r["pearson"]), 4),
                     "low": [low, round(float(r["gap"][low]), 1)], "high": [high, round(float(r["gap"][high]), 1)],
                     "over10": r["over10"]})
    return {"month": s["month"], "stations": out["weekday noon"]["stations"], "rows": rows}


def main():
    s = json.load(open(f"public/data/{json.load(open(MONTH))['month']}/stations.json"))
    names, out = s["stations"], {}
    for kind in ("weekday", "weekend"):
        for period in PERIODS:
            out[f"{kind} {period}"] = compare(names, s["pagerank"][kind][period], s["arrivals"][kind][period])
    for label, r in out.items():
        print(f"{label:22} n={r['stations']} r={r['pearson']:.4f} no3={r['without_top3']:.4f} "
              f"rank={r['rank']:.4f} >5%:{r['over5']} >10%:{r['over10']} shift={r['max_rank_shift']}\n"
              f"    high {r['high']}\n    low  {r['low']}")
    print("\nConsistent direction in all 12, by mean gap:")
    mean = {n: [r["gap"][n] for r in out.values()] for n in names if all(n in r["gap"] for r in out.values())}
    steady = [(n, round(float(np.mean(g)), 1), round(min(g), 1), round(max(g), 1))
              for n, g in mean.items() if min(g) > 0 or max(g) < 0]
    steady.sort(key=lambda x: x[1])
    print(" low ", steady[:8], "\n high", steady[::-1][:8])
    if "--write" in sys.argv:
        with open(PAGE, "w") as f:
            f.write(json.dumps(page_data(s, out), ensure_ascii=False, indent=1) + "\n")
    elif len(sys.argv) > 1:
        json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False, indent=1, default=float)


if __name__ == "__main__":
    main()
