/** 首頁的一句推薦理由。只說成立的事，先說加分最多的。完整算式在研究頁。 */
import type { PreferenceCategory } from '../lib/types';
import type { Pick } from './engine';

/** 比這站六個時段的平均高 5% 以上才說比較熱門。 */
export const WARM = 1.05;
/** 從這個起站去的占比，比全路網的一般比例高兩成以上才說常去。 */
export const OFTEN = 1.2;

type Asked = { origin: string; when: string; preference: PreferenceCategory; wish: string };
export function reasonParts(p: Pick, { origin, when, preference, wish }: Asked): string[] {
  const { preference_match: match, popularity: heat, connectivity: often, travel_cost: cost } = p.score_breakdown;
  const trip = p.trip!, score = match.raw ?? 0;
  const feature = preference === 'all' ? (score >= .7 ? '五種特色的平均分數高' : '')
    : score >= .9 ? `${wish}特色很強` : score >= .8 ? `${wish}特色強` : `有${wish}特色`;
  const near = trip.transfer_count || trip.outside_transfer ? '' : trip.station_count <= 3 ? `搭 ${trip.station_count} 站就到` : '直達';
  // 旅行成本是扣分，扣得越少等於加得越多。
  return ([
    [match.weighted, feature],
    [heat.weighted, heat.raw !== null && heat.raw >= WARM ? `${when}比平常熱門` : ''],
    [often.weighted, often.raw !== null && often.raw >= OFTEN ? `從${origin}出發的人特別常去` : ''],
    [cost.weight - cost.weighted, near],
  ] as [number, string][]).filter(x => x[1]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]);
}
/** 沒有一項特別突出時照實說。 */
export function reason(p: Pick, asked: Asked): string {
  const parts = reasonParts(p, asked);
  return (parts.length ? parts.join('，而且') : '沒有一項特別突出，四項合起來排在前面') + '。';
}
