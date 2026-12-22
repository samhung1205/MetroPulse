/** PageRank 和到站人次的對照。/method 的數字和句子從 pagerank-arrivals.json 產生，研究頁在瀏覽器即時計算，都不寫死。門檻怎麼影響結果，見 docs/research/pagerank-arrivals-threshold-2026-12-23.md。 */
import data from '../data/pagerank-arrivals.json';

export interface ArrivalRow {
  kind: string;
  period: string;
  pearson: number;
  low: (string | number)[];
  high: (string | number)[];
}

const KINDS: Record<string, string> = { weekday: '平日', weekend: '假日' };
const PERIODS: Record<string, string> = {
  morning_peak: '早上', morning: '上午', noon: '中午', afternoon: '下午', evening_peak: '傍晚', night: '晚上',
};
const nameOf = (r: ArrivalRow) => KINDS[r.kind] + PERIODS[r.period];
const signed = (v: number) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1) + '%';
/** 差距最大的站，和它差多少。 */
const widest = (r: ArrivalRow) => Math.abs(Number(r.low[1])) > Math.abs(Number(r.high[1])) ? r.low : r.high;
const side = (gap: number) => (gap < 0 ? '低 ' : '高 ') + Math.abs(gap).toFixed(1) + '%';

export interface ArrivalFit {
  pearson: number;
  slope: number;
  intercept: number;
  /** 由高到低。gap 是實際 PageRank 相對於推算值的差距，單位是 %。 */
  points: { name: string; arrivals: number; pagerank: number; gap: number }[];
}

/** 用到站人次對 PageRank 做一次線性迴歸。資料不足的站不算。算法和 scripts/compare_pagerank_arrivals.py 相同。 */
export function fitArrivals(names: string[], pagerank: (number | null)[], arrivals: (number | null)[]): ArrivalFit {
  const rows = names.flatMap((name, i) => pagerank[i] === null || arrivals[i] === null ? [] : [{ name, arrivals: arrivals[i]!, pagerank: pagerank[i]! }]);
  const mean = (f: (r: typeof rows[number]) => number) => rows.reduce((n, r) => n + f(r), 0) / rows.length;
  const ma = mean(r => r.arrivals), mp = mean(r => r.pagerank);
  const cov = mean(r => (r.arrivals - ma) * (r.pagerank - mp)), va = mean(r => (r.arrivals - ma) ** 2), vp = mean(r => (r.pagerank - mp) ** 2);
  const slope = cov / va, intercept = mp - slope * ma;
  const points = rows.map(r => ({ ...r, gap: (r.pagerank / (slope * r.arrivals + intercept) - 1) * 100 })).sort((a, b) => b.gap - a.gap);
  return { pearson: Number((cov / Math.sqrt(va * vp)).toFixed(4)), slope, intercept, points };
}

/** 研究頁對一個時段的說明。when 例如「平日下午」。只列數字，不用門檻判定像不像。 */
export function describeFit(when: string, { pearson, points }: ArrivalFit): string {
  const high = points[0], low = points.at(-1)!, far = Math.abs(low.gap) > Math.abs(high.gap) ? low : high;
  return `${when}，${points.length} 站的相關係數是 ${pearson.toFixed(4)}。差距最大的是${far.name}，PageRank 比人次推算的${side(far.gap)}。`;
}

export function describeArrivals(rows: ArrivalRow[]): string {
  const sorted = [...rows].sort((a, b) => b.pearson - a.pearson), top = sorted[0], last = sorted.at(-1)!;
  const far = [...rows].sort((a, b) => Math.abs(Number(widest(b)[1])) - Math.abs(Number(widest(a)[1])))[0];
  return `相關係數最高的是${nameOf(top)}（${top.pearson.toFixed(4)}），最低的是${nameOf(last)}（${last.pearson.toFixed(4)}）。單站差距最大的是${nameOf(far)}的${widest(far)[0]}，PageRank 比人次推算的${side(Number(widest(far)[1]))}。`;
}

export function arrivalsSection(): string {
  const month = `${data.month.slice(0, 4)} 年 ${Number(data.month.slice(4))} 月`;
  const rows = (data.rows as ArrivalRow[]).map(r => `<tr><th scope="row">${nameOf(r)}</th><td>${r.pearson.toFixed(4)}</td><td>${signed(Number(widest(r)[1]))}</td><td>${widest(r)[0]}</td></tr>`).join('');
  return `<p>${describeArrivals(data.rows)}</p>
      <div class="scroll" tabindex="0" role="region" aria-label="各時段的相關係數和最大差距"><table><caption>${month}，${data.stations} 站，依平日和假日分開計算</caption>
        <thead><tr><th scope="col">時段</th><th scope="col">相關係數</th><th scope="col">最大差距</th><th scope="col">是哪一站</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <p>相關係數越接近 1，兩者越像。差距是實際 PageRank 相對於用到站人次線性推算的值，不含資料不足的站。兩個數字算法不同，有差距不代表 PageRank 比較準。</p>`;
}
