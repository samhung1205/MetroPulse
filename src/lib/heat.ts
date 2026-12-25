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

const EN = ['in the early morning', 'in the late morning', 'at midday', 'in the afternoon', 'in the early evening', 'at night'];
/** 站點頁的一句話。英文接在 On weekdays, 後面。 */
export function describeDay(day: Day, lang: 'zh' | 'en' = 'zh'): string {
  const { heat, rank } = day, [hi, lo] = ends(day);
  const flat = heat[hi] - heat[lo] < .2, tied = rank[hi] === rank[lo];
  const steady = (sign: number) => heat.every((v, i) => !i || (v - heat[i - 1]) * sign > -.03);
  const later = hi === 5 && lo === 0 && steady(1), earlier = hi === 0 && lo === 5 && steady(-1);
  if (lang === 'en') {
    if (flat) return `it is about equally popular all day, ranking between #${Math.min(...rank)} and #${Math.max(...rank)} among all stations.`;
    if (tied) return `it is most popular ${EN[hi]} and least popular ${EN[lo]}, but ranks #${rank[hi]} among all stations both times.`;
    return `it is ${later ? 'more popular as the day goes on' : earlier ? 'most popular early and less so as the day goes on' : `most popular ${EN[hi]}`}, ranking #${rank[hi]} among all stations${later || earlier ? ` ${EN[hi]}` : ''}. It is least popular ${EN[lo]}, at #${rank[lo]}.`;
  }
  if (flat) return `一整天差不多熱門，名次在第 ${Math.min(...rank)} 到第 ${Math.max(...rank)} 名之間。`;
  if (tied) return `${NAMES[hi]}最熱門，${NAMES[lo]}最冷清，但都是全路網第 ${rank[hi]} 名。`;
  const trend = later ? '越晚越熱門，' : earlier ? '越早越熱門，' : '';
  return `${trend ? `${trend}${NAMES[hi]}排到全路網第 ${rank[hi]} 名` : `${NAMES[hi]}最熱門，全路網第 ${rank[hi]} 名`}。${NAMES[lo]}最冷清，第 ${rank[lo]} 名。`;
}

/** 「城市的一天」選站後的說明。hours 例如「晚上 19 到 23 點」。 */
export function describePeak(day: Day, hours: string[], lang: 'zh' | 'en' = 'zh'): string {
  const [hi, lo] = ends(day), above = Math.round((day.heat[hi] - 1) * 100);
  if (lang === 'en') {
    const at = (i: number) => `${EN[i]} (${hours[i].match(/\d.*/)})`;
    return `it is most popular ${at(hi)}, ${above}% above its own average over six time slots, ranking #${day.rank[hi]} among all stations. It is least popular ${at(lo)}, ${day.rank[hi] === day.rank[lo] ? 'still ' : ''}at #${day.rank[lo]}.`;
  }
  return `最熱的是${hours[hi]}，比自己六個時段的平均高 ${above}%，全路網第 ${day.rank[hi]} 名。最冷清的是${hours[lo]}，第 ${day.rank[lo]} 名。`;
}
