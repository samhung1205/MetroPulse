/** Static service topology. Each node is a stop on one through service. */
export const TRANSFER_PENALTY = 3;

export interface NetworkTrip {
  station_count: number;
  transfer_count: number;
  outside_transfer: boolean;
  cost_score: number;
}

function series(line: string, first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, i) =>
    line + String(first + i).padStart(2, '0'));
}

// Keep the orange trunk on both services. Crossing branches requires a change.
const services = [
  series('BL', 1, 23), series('BR', 1, 24), series('Y', 7, 20),
  series('R', 1, 28), ['R22', 'R22A'],
  series('G', 1, 19), ['G03', 'G03A'],
  series('O', 1, 21), [...series('O', 1, 12), ...series('O', 50, 54)],
];
/** 路線的正式名稱，順序和 services 一樣。 */
const serviceNames = ['板南線', '文湖線', '環狀線', '淡水信義線', '新北投支線', '松山新店線', '小碧潭支線', '中和新蘆線', '中和新蘆線'];

const interchanges = [
  'BL07 Y16', 'BL11 G12', 'BL12 R10', 'BL14 O07', 'BL15 BR10', 'BL23 BR24',
  'R05 BR09', 'R07 O06', 'R08 G10', 'R11 G14', 'R13 O11',
  'G04 Y07', 'G09 O05', 'G15 O08', 'G16 BR11', 'O02 Y11', 'O17 Y18',
];
const canonical = new Map(interchanges.map(pair => {
  const [a, b] = pair.split(' ');
  return [b, a] as const;
}));
const physical = (id: string) => canonical.get(id) ?? id;

type Edge = { to: number; change: boolean; outside: boolean };
const edges: Edge[][] = [];
const codes: string[] = [];   // node → station code on its own line
const serviceOf: number[] = [];   // node → index in services
/** 環狀線和板南線的板橋站要出站步行才能轉乘。 */
const OUTSIDE = 'BL07';
const platforms = new Map<string, number[]>();
function link(a: number, b: number, change: boolean, outside = false) {
  edges[a].push({ to: b, change, outside });
  edges[b].push({ to: a, change, outside });
}
services.forEach((service, s) => {
  service.forEach((code, i) => {
    const id = physical(code);
    const node = edges.push([]) - 1;
    codes[node] = code;
    serviceOf[node] = s;
    if (i) link(node - 1, node, false);
    const same = platforms.get(id) ?? [];
    for (const other of same) link(node, other, true, id === OUTSIDE);
    same.push(node);
    platforms.set(id, same);
  });
});
// Xinpu / Xinpu Minsheng are distinct destinations linked by an outdoor walk.
link(platforms.get('BL08')![0], platforms.get('Y17')![0], true, true);

function better(a: NetworkTrip, b?: NetworkTrip) {
  return !b || a.cost_score < b.cost_score ||
    (a.cost_score === b.cost_score && (a.transfer_count < b.transfer_count ||
      (a.transfer_count === b.transfer_count && b.outside_transfer && !a.outside_transfer)));
}

function search(starts: number[]) {
  // Multi-source Dijkstra: boarding any service at the origin is free.
  const best: NetworkTrip[] = [];
  const previous: number[] = [];
  const pending = new Set(starts);
  for (const i of starts) {
    best[i] = { station_count: 0, transfer_count: 0, outside_transfer: false, cost_score: 0 };
  }
  while (pending.size) {
    let i = -1;
    for (const j of pending) if (better(best[j], best[i])) i = j;
    pending.delete(i);
    const trip = best[i];
    for (const { to, change, outside } of edges[i]) {
      const next = {
        station_count: trip.station_count + Number(!change),
        transfer_count: trip.transfer_count + Number(change),
        outside_transfer: trip.outside_transfer || outside,
        cost_score: trip.cost_score + (change ? TRANSFER_PENALTY : 1),
      };
      if (better(next, best[to])) {
        best[to] = next;
        previous[to] = i;
        pending.add(to);
      }
    }
  }
  return { best, previous };
}

// At most one entry per physical origin in a Worker isolate. No persistent writes.
const cache = new Map<string, Map<string, NetworkTrip>>();
export function tripsFrom(code: string): ReadonlyMap<string, NetworkTrip> {
  const origin = physical(code);
  const cached = cache.get(origin);
  if (cached) return cached;
  const starts = platforms.get(origin);
  if (!starts) return new Map();
  const { best } = search(starts);

  const result = new Map<string, NetworkTrip>();
  for (const [id, nodes] of platforms) {
    for (const i of nodes) if (best[i] && better(best[i], result.get(id))) result.set(id, best[i]);
  }
  for (const [alias, id] of canonical) {
    const trip = result.get(id);
    if (trip) result.set(alias, trip);
  }
  cache.set(origin, result);
  return result;
}

export interface RouteStep { from: string; to: string; line: string; walk: boolean; service: number }

/** 一條成本最低的走法，逐站列出。同站換線不列，站外步行銜接標 walk。站數與 tripsFrom 相同。 */
export function routeBetween(fromCode: string, toCode: string): RouteStep[] {
  const starts = platforms.get(physical(fromCode)), ends = platforms.get(physical(toCode));
  if (!starts || !ends) return [];
  const { best, previous } = search(starts);
  let node = ends[0];
  for (const end of ends) if (best[end] && better(best[end], best[node])) node = end;
  const steps: RouteStep[] = [];
  for (; previous[node] !== undefined; node = previous[node]) {
    const from = codes[previous[node]], to = codes[node];
    if (physical(from) === physical(to)) continue;
    const walk = best[node].station_count === best[previous[node]].station_count;
    steps.unshift({ from, to, line: to.replace(/\d.*/, ''), walk, service: serviceOf[node] });
  }
  return steps;
}

/** 走法裡的一段：搭同一班車，或站外步行。outside 是上這一段之前要先出站步行。 */
export interface RouteLeg { from: string; to: string; line: string; name: string; stations: number; walk: boolean; outside: boolean }

/** 把逐站的走法併成一段一段。段和段之間就是轉乘的站。支線和同色的另一個方向也要換車，所以看班車，不看顏色。 */
export function legsOf(steps: RouteStep[]): RouteLeg[] {
  const legs: (RouteLeg & { service: number })[] = [];
  for (const s of steps) {
    const last = legs.at(-1);
    if (last && !last.walk && !s.walk && last.service === s.service) { last.to = s.to; last.stations++; continue; }
    legs.push({ from: s.from, to: s.to, line: s.line, name: s.walk ? '站外步行' : serviceNames[s.service], stations: s.walk ? 0 : 1, walk: s.walk,
      outside: !!last && physical(s.from) === OUTSIDE && last.line !== s.line, service: s.service });
  }
  return legs.map(({ service, ...leg }) => leg);
}

export function tripLabel(trip: NetworkTrip): string {
  if (!trip.station_count) return trip.outside_transfer ? '站外步行銜接' : '同站';
  const transfer = trip.transfer_count ? `轉乘 ${trip.transfer_count} 次` : '直達';
  return `搭 ${trip.station_count} 站 · ${transfer}${trip.outside_transfer ? '（含站外步行）' : ''}`;
}
