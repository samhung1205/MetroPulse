/** 時段熱度：這個時段的 PageRank ÷ 這一站六個時段的平均。和推薦公式用同一個定義（lib/trial.ts）。站點頁和「城市的一天」共用。 */
export const PERIOD_IDS = ['morning_peak', 'morning', 'noon', 'afternoon', 'evening_peak', 'night'];
const NAMES = ['早上', '上午', '中午', '下午', '傍晚', '晚上'];
/** 各時段中點在 7 到 23 點之間的位置，0 到 1000。 */
export const X = [8, 10.5, 13, 15.5, 18, 21].map(h => (h - 7) / 16 * 1000);

export interface Day { heat: number[]; rank: number[] }
interface Ranked { stations: string[]; pagerank: Record<string, (number | null)[]>; rank: Record<string, (number | null)[]> }

/** 沒有到站資料的站是 null，不補 0。 */
export function dayOf(data: Ranked, name: string): Day | null {
  const i = data.stations.indexOf(name), pr = PERIOD_IDS.map(p => data.pagerank[p][i]);
  if (pr.some(v => v === null)) return null;
  const mean = (pr as number[]).reduce((a, b) => a + b, 0) / pr.length;
  return { heat: pr.map(v => v! / mean), rank: PERIOD_IDS.map(p => data.rank[p][i]!) };
}

/** 熱度的重心，0 到 1000。越小代表越早熱鬧。 */
export const middle = ({ heat }: Day) => heat.reduce((n, v, i) => n + v * X[i], 0) / heat.reduce((a, b) => a + b, 0);
/** 最熱鬧的時段。 */
export const peakOf = ({ heat }: Day) => heat.indexOf(Math.max(...heat));

/** 一道山稜。y 把熱度換成高度，foot 是山腳。 */
export function ridge(heat: number[], y: (v: number) => number, foot: number) {
  const p = [[0, heat[0]], ...X.map((x, i) => [x, heat[i]]), [1000, heat[5]]].map(([x, v]) => [x, y(v)]);
  let line = `M${p[0][0]} ${p[0][1].toFixed(1)}`;
  for (let i = 1; i < p.length; i++) {
    const m = (p[i - 1][0] + p[i][0]) / 2;
    line += `C${m} ${p[i - 1][1].toFixed(1)} ${m} ${p[i][1].toFixed(1)} ${p[i][0]} ${p[i][1].toFixed(1)}`;
  }
  return { line, fill: `${line}V${foot}H0Z` };
}

const ends = ({ heat }: Day) => [heat.indexOf(Math.max(...heat)), heat.indexOf(Math.min(...heat))];

/** 站點頁的一句話。 */
export function describeDay(day: Day): string {
  const { heat, rank } = day, [hi, lo] = ends(day);
  if (heat[hi] - heat[lo] < .2) return `一整天差不多熱門，名次在第 ${Math.min(...rank)} 到第 ${Math.max(...rank)} 名之間。`;
  if (rank[hi] === rank[lo]) return `${NAMES[hi]}最熱門，${NAMES[lo]}最冷清，但都是全路網第 ${rank[hi]} 名。`;
  const steady = (sign: number) => heat.every((v, i) => !i || (v - heat[i - 1]) * sign > -.03);
  const trend = hi === 5 && lo === 0 && steady(1) ? '越晚越熱門，' : hi === 0 && lo === 5 && steady(-1) ? '越早越熱門，' : '';
  return `${trend ? `${trend}${NAMES[hi]}排到全路網第 ${rank[hi]} 名` : `${NAMES[hi]}最熱門，全路網第 ${rank[hi]} 名`}。${NAMES[lo]}最冷清，第 ${rank[lo]} 名。`;
}

/** 「城市的一天」選站後的說明。hours 例如「晚上 19 到 23 點」。 */
export function describePeak(day: Day, hours: string[]): string {
  const [hi, lo] = ends(day);
  return `最熱的是${hours[hi]}，比自己六個時段的平均高 ${Math.round((day.heat[hi] - 1) * 100)}%，全路網第 ${day.rank[hi]} 名。最冷清的是${hours[lo]}，第 ${day.rank[lo]} 名。`;
}
