/**
 * 首頁的推薦計算，在瀏覽器執行。資料只來自 /data/ 的靜態檔，公式沿用 lib/trial.ts。
 */
import { legsOf, routeBetween, tripLabel, tripsFrom, type NetworkTrip, type RouteLeg } from '../lib/network';
import { rankTrial } from '../lib/trial';
import type { PreferenceCategory, RecommendationResult, Station, StationTag } from '../lib/types';

export type ByPeriod<T> = Record<string, T>;
export type DayKind = 'weekday' | 'weekend' | 'holiday';
type Row = (number | null)[];

/** 一份可以拿來推薦的 PageRank：某個月，或累積資料的其中一種日子。 */
export interface Ranks {
  ids: string[];
  stations: string[];
  /** 資料的第一天，YYYY-MM-DD。這天之後才通車的站，不和其他站比熱度。 */
  start: string;
  pagerank: ByPeriod<Row>;
}
/** /data/total/stations.json：每個月的人次加總後重算的 PageRank，分平日、假日、連假。 */
export interface TotalData {
  months: string[];
  days: Record<DayKind, number>;
  events: string[];
  ids: string[];
  stations: string[];
  /** no_arrivals：原始檔沒有到站紀錄。new：資料開始後才通車。 */
  status: (null | 'no_arrivals' | 'new')[];
  /** 資料開始後才通車的站，通車日和通車後的天數。 */
  opened: Record<string, { date: string; days: Record<DayKind, number> }>;
  pagerank: Record<DayKind, ByPeriod<Row>>;
  rank: Record<DayKind, ByPeriod<Row>>;
}
/** /data/total/od/<站名>.json：累積人次，順序和 stations 一樣，含起站自己。 */
export type OdData = Record<DayKind, ByPeriod<number[]>>;
/** /data/station-info.json */
export interface StationInfo {
  stations: Record<string, { en: string; also?: string; codes: string[]; checked?: string; features?: Record<string, [number, string]> }>;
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

export const TOTAL = '/data/total/stations.json';
export const odFile = (name: string) => `/data/total/od/${encodeURIComponent(name.replaceAll('/', '_'))}.json`;
export const ranksOf = (total: TotalData, kind: DayKind) => ({
  ids: total.ids, stations: total.stations, start: `${total.months[0].slice(0, 4)}-${total.months[0].slice(4)}-01`,
  pagerank: total.pagerank[kind], rank: total.rank[kind],
});
/** 通車日和通車後的天數。一開始就有的站是 null。 */
export const openedOf = (total: TotalData, name: string) => total.opened[total.ids[total.stations.indexOf(name)]] ?? null;

type Asked = { info: StationInfo; origin: string; period: string; preference: PreferenceCategory };
/** 用累積資料推薦。晚通車的站，平均每天的人次只除以通車後的天數。 */
export function recommendTotal({ total, od, kind, ...asked }: Asked & { total: TotalData; od: OdData; kind: DayKind }, topN = 3): HomeResult {
  const daysOf = (name: string) => openedOf(total, name)?.days[kind] ?? total.days[kind];
  const flows = od[kind][asked.period].map((count, i) => ({ name: total.stations[i], count }))
    .filter(x => x.count > 0 && x.name !== asked.origin)
    .map(x => ({ ...x, perDay: x.count / Math.min(daysOf(x.name), daysOf(asked.origin)) }));
  return recommendFrom({ ranks: ranksOf(total, kind), flows, ...asked }, topN);
}

/** flows 是從起站到各站的人次，不含起站。沒有就不推薦。 */
export function recommendFrom(input: Asked & { ranks: Ranks; flows: { name: string; count: number; perDay: number }[] }, topN = 3): HomeResult {
  const { ranks, flows, info, period, preference } = input;
  const id = new Map(ranks.stations.map((name, i) => [name, ranks.ids[i]]));
  const origin = id.get(input.origin);
  if (!origin) throw new Error('unknown station');
  if (!flows.length) return { available: false, eligible: 0, picks: [], popular: [] };

  const pagerank = new Map(ranks.ids.map((code, i) => {
    const values = Object.entries(ranks.pagerank).map(([p, v]) => [p, v[i]] as const);
    return [code, Object.fromEntries(values.filter((v): v is readonly [string, number] => v[1] !== null))];
  }));
  const trips = tripsFrom(origin);
  const flow = new Map(flows.map(x => [id.get(x.name)!, { flow_count: x.count }]));
  const total = flows.reduce((sum, x) => sum + x.count, 0);
  const { eligible, recommendations } = rankTrial({
    origin, period, preference, pagerank, flow, startDate: ranks.start,
    candidates: ranks.stations.map((name, i) => ({
      station: { id: ranks.ids[i], name_zh: name, name_en: info.stations[name].en } as Station,
      tags: Object.entries(info.stations[name].features ?? {}).map(([category, [score, reason]]) => (
        { station_id: ranks.ids[i], tag_category: category, tag_score: score, tag_reason: reason } as StationTag)),
      travelCost: trips.get(ranks.ids[i]) ?? null,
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
    popular: [...flows].sort((a, b) => b.perDay - a.perDay).slice(0, 5).map(({ name, perDay }) => ({ name, perDay, trip: trips.get(id.get(name)!)! })),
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

export { legsOf, routeBetween, tripLabel, tripsFrom, type RouteLeg };
