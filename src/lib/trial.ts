/**
 * 首頁採用的公式。只用旅運資料、固定路網和網站原有的車站特色。
 *
 * 分數 = 0.45 × 偏好 + 0.20 × norm(min(1.8, 時段熱度)) + 0.15 × norm(ln(1 + min(6, 特別常去)))
 *      − 0.20 × norm(站數 + 3 × 轉乘次數)
 *
 * 「不限」：偏好用該站五種特色分數的平均，不設 0.6 門檻。沒有特色分數的站，偏好項不加分。
 */
import { tripLabel, type NetworkTrip } from './network';
import { normalizeValue } from './normalizer';
import { PREFERENCE_EMOJI, PREFERENCE_LABELS } from './types';
import type { PreferenceCategory, RecommendationResult, RecommendationWeights, ScoreComponent, Station, StationTag } from './types';

export const MIN_PREFERENCE = 0.6;
export const TRIAL_WEIGHTS: RecommendationWeights = { w1: 0.20, w2: 0.15, w3: 0.45, w4: 0.20 };

/** 範圍開始時還沒通車的站，只有零星紀錄，視為資料不足。 */
const OPENED: Record<string, string> = { R01: '2026-08-30' };
export const isPartial = (id: string, startDate: string) => OPENED[id] > startDate;

export interface TrialCandidate {
  station: Station;
  tags: StationTag[];
  travelCost: NetworkTrip | null;
}

export interface TrialInput {
  origin: string;
  period: string;
  preference: PreferenceCategory;
  /** 每個實體站一筆。 */
  candidates: TrialCandidate[];
  /** 站碼 → 六個時段的 PageRank。 */
  pagerank: ReadonlyMap<string, Readonly<Record<string, number>>>;
  /** 起站 → 各站的人次。 */
  flow: ReadonlyMap<string, { flow_count: number }>;
  /** 資料範圍的第一天，YYYY-MM-DD。 */
  startDate: string;
}

/** 本次用來計分的特色。「不限」取五種平均，說明用分數最高的一種；五種不齊就視為沒有。 */
function featureOf(tags: StationTag[], preference: PreferenceCategory) {
  if (preference !== 'all') {
    const tag = tags.find(t => t.tag_category === preference);
    return tag ? { score: tag.tag_score, tag } : null;
  }
  if (tags.length !== 5) return null;
  return {
    score: tags.reduce((sum, t) => sum + t.tag_score, 0) / 5,
    tag: tags.reduce((best, t) => t.tag_score > best.tag_score ? t : best),
  };
}

const round = (value: number, digits: number) => Number(value.toFixed(digits));

export function rankTrial(input: TrialInput, topN: number): { eligible: number; recommendations: RecommendationResult[] } {
  const { origin, period, preference, pagerank, flow, startDate } = input;
  const pool = input.candidates.filter(c => c.station.id !== origin);
  let total = 0;
  if (!isPartial(origin, startDate)) for (const [id, row] of flow) if (id !== origin) total += row.flow_count;
  // A station nobody arrived at keeps only the random-jump share, 0.15 / n. That is not an observation.
  const floor = 0.15 / pagerank.size * 1.005;

  const rows = pool.map(c => {
    const { id } = c.station;
    const values = Object.values(pagerank.get(id) ?? {});
    const now = pagerank.get(id)?.[period];
    const known = now !== undefined && now > floor && values.length === 6 && !isPartial(id, startDate);
    const count = flow.get(id)?.flow_count ?? 0;
    return {
      ...c,
      feature: featureOf(c.tags, preference),
      heat: known ? now / (values.reduce((a, b) => a + b, 0) / 6) : null,
      often: known && total > 0 && count > 0 ? count / total / now : null,
    };
  });
  const scale = (values: (number | null)[]) => {
    const seen = values.filter(v => v !== null);
    const min = Math.min(...seen), max = Math.max(...seen);
    return (v: number) => normalizeValue(v, min, max);
  };
  const heatOf = (v: number) => Math.min(1.8, v);
  const oftenOf = (v: number) => Math.log(1 + Math.min(6, v));
  // Normalize over every candidate, then filter: the scale must not depend on the chosen preference.
  const heatNorm = scale(rows.map(r => r.heat === null ? null : heatOf(r.heat)));
  const oftenNorm = scale(rows.map(r => r.often === null ? null : oftenOf(r.often)));
  const costNorm = scale(rows.map(r => r.travelCost?.cost_score ?? null));

  const part = (raw: number | null, normalized: number, weight: number): ScoreComponent => ({
    raw: raw === null ? null : round(raw, 4), normalized: round(normalized, 4),
    weighted: round(weight * normalized, 4), weight,
  });
  const scored = rows.flatMap(row => {
    // No path means no comparable cost, so the station cannot be ranked.
    if (!row.travelCost) return [];
    if (preference !== 'all' && (!row.feature || row.feature.score < MIN_PREFERENCE)) return [];
    const match = row.feature?.score ?? 0;
    const heat = row.heat === null ? 0 : heatNorm(heatOf(row.heat));
    const often = row.often === null ? 0 : oftenNorm(oftenOf(row.often));
    const cost = costNorm(row.travelCost.cost_score);
    const { w1, w2, w3, w4 } = TRIAL_WEIGHTS;
    const score = w3 * match + w1 * heat + w2 * often - w4 * cost;
    return [{ row, score, breakdown: {
      popularity: part(row.heat, heat, w1),
      connectivity: part(row.often, often, w2),
      preference_match: part(row.feature ? match : null, match, w3),
      travel_cost: part(row.travelCost.cost_score, cost, w4),
    } }];
  }).sort((a, b) => b.score - a.score);   // unrounded, so display rounding never decides the order

  return {
    eligible: scored.length,
    recommendations: scored.slice(0, topN).map(({ row, score, breakdown }, i) => {
      const trip = row.travelCost!, feature = row.feature;
      const label = tripLabel(trip);
      const percent = row.heat === null ? 0 : Math.round((row.heat - 1) * 100);
      return {
        rank: i + 1,
        station: row.station,
        total_score: round(score, 4),
        score_breakdown: breakdown,
        trip: { ...trip, label },
        reasons: [
          ...(!feature ? [] : preference === 'all'
            ? [`${PREFERENCE_EMOJI[feature.tag.tag_category]} ${PREFERENCE_LABELS[feature.tag.tag_category]}：${feature.tag.tag_reason ?? ''}`]
            : [`${PREFERENCE_EMOJI[preference]} ${PREFERENCE_LABELS[preference]}匹配度 ${Math.round(feature.score * 100)}%${feature.tag.tag_reason ? '：' + feature.tag.tag_reason : ''}`]),
          ...(percent > 0 ? [`📊 這個時段的熱度比該站六個時段的平均高 ${percent}%`] : []),
          ...(row.often !== null && row.often > 1 ? ['🔗 從出發站去這裡的比例，高於全路網的一般比例'] : []),
          '🚇 ' + label,
        ],
        tags: row.tags.filter(t => t.tag_score >= MIN_PREFERENCE).sort((a, b) => b.tag_score - a.tag_score)
          .map(t => PREFERENCE_LABELS[t.tag_category as PreferenceCategory] || t.tag_category),
      };
    }),
  };
}
