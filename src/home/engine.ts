/**
 * 首頁的推薦計算，在瀏覽器執行。資料只來自 /data/ 的靜態檔，公式沿用 lib/trial.ts。
 */
import { routeBetween, tripLabel, tripsFrom, type NetworkTrip } from '../lib/network';
import { isPartial, rankTrial } from '../lib/trial';
import type { PreferenceCategory, RecommendationResult, Station, StationTag } from '../lib/types';

type ByPeriod<T> = Record<string, T>;
type DayKind = 'all' | 'weekday' | 'weekend';

/** /data/<月份>/stations.json */
export interface MonthData {
  month: string;
  days: Record<DayKind, number>;
  ids: string[];
  stations: string[];
  status: (string | null)[];
  pagerank: Record<DayKind, ByPeriod<(number | null)[]>>;
}
/** /data/<月份>/od/<站名>.json：每日平均人次，由多到少，不含起站。 */
export type OdData = Record<DayKind, ByPeriod<[string, number][] | null> | null>;
/** /data/station-info.json */
export interface StationInfo {
  stations: Record<string, { en: string; also?: string; codes: string[]; features?: Record<string, [number, string]> }>;
}

export interface Pick extends RecommendationResult {
  name: string;
  /** 沒有整理過特色的站是空字串，不自動編造。 */
  why: string;
  /** 算式用的原始數字。null 是資料不足。 */
  evidence: { pagerank: number | null; average: number | null; share: number | null };
}
export interface HomeResult {
  /** 起站沒有人流資料時是 false，不推薦也不補數字。 */
  available: boolean;
  eligible: number;
  picks: Pick[];
  popular: { name: string; perDay: number; trip: NetworkTrip }[];
}

/** 這個月沒有完整進站紀錄的站，例如通車未滿一個月，不能當起站。只缺到站紀錄的站可以。 */
export const noDepartures = (month: { stations: string[]; status: (string | null)[] } | undefined, name: string) => { const s = month?.status[month.stations.indexOf(name)]; return !!s && s !== 'no_arrivals'; };
export const odFile = (month: string, name: string) => `/data/${month}/od/${encodeURIComponent(name.replaceAll('/', '_'))}.json`;

export function recommendFrom(input: {
  month: MonthData; od: OdData; info: StationInfo;
  origin: string; period: string; preference: PreferenceCategory;
}, topN = 3): HomeResult {
  const { month, od, info, period, preference } = input;
  const id = new Map(month.stations.map((name, i) => [name, month.ids[i]]));
  const origin = id.get(input.origin);
  if (!origin) throw new Error('unknown station');
  const startDate = `${month.month.slice(0, 4)}-${month.month.slice(4)}-01`;
  const rows = od.all?.[period];
  if (!rows?.length || isPartial(origin, startDate)) return { available: false, eligible: 0, picks: [], popular: [] };

  const pagerank = new Map(month.ids.map((code, i) => {
    const values = Object.entries(month.pagerank.all).map(([p, v]) => [p, v[i]] as const);
    return [code, Object.fromEntries(values.filter((v): v is readonly [string, number] => v[1] !== null))];
  }));
  const trips = tripsFrom(origin);
  const flow = new Map(rows.map(([name, n]) => [id.get(name)!, { flow_count: n }]));
  const total = rows.reduce((sum, [, n]) => sum + n, 0);
  const { eligible, recommendations } = rankTrial({
    origin, period, preference, pagerank, flow, startDate,
    candidates: month.stations.map((name, i) => ({
      station: { id: month.ids[i], name_zh: name, name_en: info.stations[name].en } as Station,
      tags: Object.entries(info.stations[name].features ?? {}).map(([category, [score, reason]]) => (
        { station_id: month.ids[i], tag_category: category, tag_score: score, tag_reason: reason } as StationTag)),
      travelCost: trips.get(month.ids[i]) ?? null,
    })),
  }, topN);

  return {
    available: true,
    eligible,
    picks: recommendations.map(rec => {
      const name = rec.station.name_zh, features = info.stations[name].features;
      const values = Object.values(pagerank.get(rec.station.id)!);
      const known = rec.score_breakdown.popularity.raw !== null;
      const best = features && Object.values(features).reduce((a, b) => b[0] > a[0] ? b : a);
      return {
        ...rec, name,
        why: (preference === 'all' ? best?.[1] : features?.[preference]?.[1]) ?? '',
        evidence: {
          pagerank: known ? pagerank.get(rec.station.id)![period] : null,
          average: known ? values.reduce((a, b) => a + b, 0) / values.length : null,
          share: flow.has(rec.station.id) ? flow.get(rec.station.id)!.flow_count / total : null,
        },
      };
    }),
    popular: rows.slice(0, 5).map(([name, perDay]) => ({ name, perDay, trip: trips.get(id.get(name)!)! })),
  };
}

export interface Leg { from: string; to: string; trip: NetworkTrip; label: string }

/** 把推薦的站排成總旅行成本最低的順序。同分時保留推薦名次在前的排法。 */
export function chain(origin: string, stops: string[], codeOf: (name: string) => string) {
  const cost = (a: string, b: string) => tripsFrom(codeOf(a)).get(codeOf(b))!;
  const orders = (rest: string[]): string[][] => rest.length < 2 ? [rest]
    : rest.flatMap((s, i) => orders(rest.filter((_, j) => j !== i)).map(o => [s, ...o]));
  let best: { legs: Leg[]; total: number } | null = null;
  for (const order of orders(stops)) {
    const legs = order.map((to, i) => {
      const from = i ? order[i - 1] : origin, trip = cost(from, to);
      return { from, to, trip, label: tripLabel(trip) };
    });
    const total = legs.reduce((sum, l) => sum + l.trip.cost_score, 0);
    if (!best || total < best.total) best = { legs, total };
  }
  const legs = best?.legs ?? [];
  return {
    legs,
    stations: legs.reduce((n, l) => n + l.trip.station_count, 0),
    transfers: legs.reduce((n, l) => n + l.trip.transfer_count, 0),
  };
}

export { routeBetween, tripLabel, tripsFrom };
