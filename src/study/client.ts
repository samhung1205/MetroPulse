import { TOTAL, odFile, recommendTotal, type OdData, type StationInfo, type TotalData } from '../home/engine';
import { createMap, written } from '../home/map';
import { $, INFO, all, esc, labelOf, load, pageLinks, percent, readContext, stationSearch, wireLang, wireNav } from '../home/shared';
import { LANG, words } from '../home/words';
import { wireSelect, wireStationField } from '../home/menus';
import { describeFit, fitArrivals, type ArrivalFit } from '../lib/arrivals';
import { percentTick, rows, scale, ticks, whole } from './charts';
import { exampleHtml } from './example';
import { drawNetwork, extra } from './map';
import { EVENTS, MONTHS, RANGES, eventName, rangeLabel } from './ranges';
import { study } from './words';

type Row = (number | null)[];
type ByPeriod = Record<string, Row>;
/** 月份檔分全部、平日、假日。全年和連假檔只有全部日子。 */
interface RangeData { stations: string[]; status: (string | null)[]; kinds: Record<string, { pagerank: ByPeriod; rank: ByPeriod; arrivals: ByPeriod }> }
interface History { name: string; pagerank: ByPeriod; rank: ByPeriod; arrivals: ByPeriod; ranges: Record<string, { pagerank: Row; rank: Row; in: Row; out: Row }> }

const common = words[LANG], say = study[LANG];
const PERIODS = common.periods.map(p => p[0]);
const isMonth = (id: string) => /^\d{6}$/.test(id);
const query = new URLSearchParams(location.search);
const wanted = (key: string, list: string[], other: string) => list.includes(query.get(key) ?? '') ? query.get(key)! : other;
const state = {
  station: '台北車站',
  // 日子、時段和偏好跟著推薦頁，沒有帶就用推薦頁的預設值。
  ...readContext(query),
  range: wanted('range', [...MONTHS, ...RANGES.map(r => r.id)], MONTHS.at(-1)!),
  // PageRank 和人次的比較。單月資料只分平日和假日。
  kind: wanted('compare', ['weekday', 'weekend'], readContext(query).days === 'weekday' ? 'weekday' : 'weekend'),
  event: wanted('holiday', EVENTS.map(e => e.key), EVENTS[0].key),
  // 推薦頁帶過來的起站，當作算式的例子。
  from: '台北車站',
  pick: '',
};
let info: StationInfo, map: ReturnType<typeof createMap>, range: RangeData | null = null, history_: History | null = null;
const codeOf = (name: string) => info.stations[name].codes[0];
/** 畫面上寫的站名。讀到站名檔之前是中文。 */
let nameIn = (name: string) => name;
const shown = (name: string) => esc(nameIn(name));
const signed = (v: number) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(1) + '%';
const NONE = say.none;
const table = (caption: string, head: string[], body: string[][]) => `<div class="scroll" tabindex="0" role="region" aria-label="${caption}"><table><caption>${caption}</caption><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map(c => `<td${c === NONE ? ' class="none"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
/** 重畫時保留表格的展開狀態。 */
const details = (id: string, title: string, body: string) => `<details id="${id}"${$<HTMLDetailsElement>('#' + id)?.open ? ' open' : ''}><summary>${title}</summary>${body}</details>`;

// ---------- Loading. The previous answer stays, dimmed, until the new one is ready.
function save() {
  const linked = query.has('from') || $<HTMLDetailsElement>('#example').open;
  wireNav(pageLinks(info, { station: state.station, from: linked ? state.from : undefined, days: state.days, period: state.period, preference: state.preference }));
  const example = linked ? { from: codeOf(state.from), preference: state.preference } : {};
  history.replaceState(null, '', '?' + new URLSearchParams({ station: codeOf(state.station), time_period: state.period, range: state.range, days: state.days, compare: state.kind, holiday: state.event, ...example }) + location.hash);
  wireLang();
}
let askedRange = 0, askedStation = 0, askedExample = 0;
const busy = (ids: string[], on: boolean) => ids.forEach(id => $(id).setAttribute('aria-busy', String(on)));
function fail(box: string, parts: string[], retry: () => void) {
  parts.forEach(id => { $(id).hidden = true; });
  $(box).hidden = false;
  $<HTMLButtonElement>(box + ' button').onclick = retry;
}
const ok = (box: string, parts: string[]) => { $(box).hidden = true; parts.forEach(id => { $(id).hidden = false; }); busy(parts, false); };

async function loadRange() {
  const ticket = ++askedRange, id = state.range, parts = ['#network', '#compare'];
  busy(parts, true); save();
  try {
    let data: RangeData;
    if (isMonth(id)) {
      const m = await load<{ stations: string[]; status: (string | null)[] } & Record<'pagerank' | 'rank' | 'arrivals', Record<string, ByPeriod>>>(`/data/${id}/stations.json`);
      data = { stations: m.stations, status: m.status, kinds: Object.fromEntries(['all', 'weekday', 'weekend'].map(k => [k, { pagerank: m.pagerank[k], rank: m.rank[k], arrivals: m.arrivals[k] }])) };
    } else {
      const r = await load<RangeData['kinds'][string] & Pick<RangeData, 'stations' | 'status'>>(`/data/ranges/${id}.json`);
      data = { stations: r.stations, status: r.status, kinds: { all: r } };
    }
    if (ticket !== askedRange) return;
    range = data;
    ok('#range-fail', parts);
    renderNetwork(); renderCompare(); renderTrend();
  } catch (error) {
    if (ticket !== askedRange) return;
    console.error(error); range = null;
    fail('#range-fail', parts, loadRange);
  }
}
async function loadStation() {
  const ticket = ++askedStation;
  busy(['#station'], true); save();
  try {
    const data = await load<History>(`/data/station/${encodeURIComponent(state.station.replaceAll('/', '_'))}.json`);
    if (ticket !== askedStation) return;
    history_ = data;
    ok('#station-fail', ['#station']);
    renderTrend(); renderHoliday();
  } catch (error) {
    if (ticket !== askedStation) return;
    console.error(error); history_ = null;
    fail('#station-fail', ['#station'], loadStation);
  }
}
/** 算式展開時才讀起站的檔案。 */
async function loadExample() {
  if (!$<HTMLDetailsElement>('#example').open) return;
  const ticket = ++askedExample, { from, days, preference, period } = state, parts = ['#example-body'];
  busy(parts, true); save();
  try {
    const [total, od] = await Promise.all([load<TotalData>(TOTAL), load<OdData>(odFile(from))]);
    if (ticket !== askedExample) return;
    const result = recommendTotal({ total, od, kind: days, info, origin: from, period, preference });
    const back = common.root + '/?' + new URLSearchParams({ from: codeOf(from), days, time_period: period, preference });
    const render = () => { $('#example-body').innerHTML = exampleHtml(result, { origin: from, preference, when: common.when(days, period), span: common.span, lang: LANG, label: nameIn }, state.pick, back); };
    render(); ok('#example-fail', parts);
    $('#example-body').onclick = e => {
      const name = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]')?.dataset.pick;
      if (!name) return;
      state.pick = name; render();
      all('[data-pick]').find(b => b.dataset.pick === name)?.focus();
    };
  } catch (error) {
    if (ticket !== askedExample) return;
    console.error(error);
    fail('#example-fail', parts, loadExample);
  }
}
function setStation(name: string) {
  if (name === state.station) return;
  state.station = name;
  $<HTMLInputElement>('#from').value = nameIn(name);
  renderNetwork(); renderCompare(); loadStation();
}

// ---------- Network map and the top ten
const aboutStation = () => pageLinks(info, { station: state.station, from: query.has('from') ? state.from : undefined, days: state.days, period: state.period, preference: state.preference }).station();
function renderNetwork() {
  if (!range) return;
  const { stations, status } = range, { pagerank, rank } = range.kinds.all, p = state.period, i = stations.indexOf(state.station), at = new Map(stations.map((n, k) => [n, k]));
  const value = (n: string) => pagerank[p][at.get(n)!];
  const order = stations.map((n, k) => ({ n, v: pagerank[p][k], r: rank[p][k] })).filter((x): x is { n: string; v: number; r: number } => x.v !== null).sort((a, b) => a.r - b.r);
  drawNetwork($<SVGSVGElement>('#net'), map, value, order.slice(0, 10).map(x => x.n), state.station);
  $('#picked').innerHTML = `<b>${shown(state.station)}</b><span>${status[i] ? say.noRank(say.why[status[i]!]) : say.ranked(p, rank[p][i]!, percent(pagerank[p][i]!))}</span><a href="${esc(aboutStation())}">${say.about}</a>`;
  $('#top-title').textContent = say.top(p);
  const list = (x: typeof order[number]) => `<li><button type="button" data-name="${esc(x.n)}" aria-pressed="${x.n === state.station}"><span class="no">${x.r}</span><span><b>${shown(x.n)}</b><i aria-hidden="true" style="width:${(x.v / order[0].v * 100).toFixed(1)}%"></i></span><span class="num">${percent(x.v)}</span></button></li>`;
  $('#top').innerHTML = order.slice(0, 10).map(list).join('');
  $('#rest').innerHTML = order.filter(x => x.r > 10 && x.r <= 100).map(x => `<li${x.n === state.station ? ' class="on"' : ''}><span class="no">${x.r}</span><span>${shown(x.n)}</span><span class="num">${percent(x.v)}</span></li>`).join('');
  const r = RANGES.find(x => x.id === state.range);
  $('#days').textContent = r?.type === 'holiday' ? say.dates(rangeLabel(state.range, LANG), r.start, r.end, r.days) : rangeLabel(state.range, LANG);
}
function showStation() {     // on a phone the map is wider than the screen
  const view = $('#net-view'), svg = $<SVGSVGElement>('#net'), s = map.at.get(state.station)!, m = svg.getScreenCTM();
  if (m && view.scrollWidth > view.clientWidth) view.scrollLeft += m.a * s.x + m.e - view.getBoundingClientRect().left - view.clientWidth / 2;
}
function wireNetwork() {
  const svg = $<SVGSVGElement>('#net');
  const near = (e: MouseEvent) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()); return map.nearest(p.x, p.y, 26); };
  svg.addEventListener('click', e => { const s = near(e); if (s) setStation(s.name); });
  svg.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const s = near(e);
    svg.style.cursor = s ? 'pointer' : '';
    svg.querySelector('.hover')!.innerHTML = s ? `<circle cx="${s.x}" cy="${s.y}" r="17"/><text x="${s.x}" y="${s.y - 32 - extra(s, 22)}" font-size="22" text-anchor="middle" dominant-baseline="middle" class="big">${written(s.text, s.x)}</text>` : '';
  });
  svg.addEventListener('pointerleave', () => { svg.querySelector('.hover')!.innerHTML = ''; });
  $('#top').onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-name]'); if (b) { const name = b.dataset.name!; setStation(name); all('#top button').find(x => x.dataset.name === name)?.focus(); showStation(); } };
  $('#more').onclick = () => {
    const open = $('#rest').hidden;
    $('#rest').hidden = !open; $('#more').setAttribute('aria-expanded', String(open)); $('#more').textContent = open ? say.less : say.more;
  };
}

// ---------- One station over the months
function renderTrend() {
  const h = history_, box = $('#trend'), p = state.period;
  if (!h) return;
  const v = h.pagerank[p], seen = v.flatMap((x, i) => x === null ? [] : [{ x, i }]), name = shown(h.name), title = `<h3>${say.trend(name, p)}</h3>`;
  const list = details('months', say.monthly, table(say.monthlyTable(name, p), say.monthlyHead,
    MONTHS.map((m, i) => [common.month(m), v[i] === null ? NONE : percent(v[i]!), v[i] === null ? NONE : String(h.rank[p][i]), h.arrivals[p][i] === null ? NONE : whole(h.arrivals[p][i]!)]).reverse()));
  if (!seen.length) { box.innerHTML = title + `<p class="say">${say.noTrend(MONTHS.length)}</p>` + list; return; }
  const hi = seen.reduce((a, b) => b.x > a.x ? b : a), lo = seen.reduce((a, b) => b.x < a.x ? b : a);
  const t = ticks(lo.x, hi.x), y = scale(t), x = (i: number) => (i + .5) / v.length * 100;
  let path = '', pen = false;
  v.forEach((n, i) => { path += n === null ? '' : `${pen ? 'L' : 'M'}${x(i).toFixed(2)} ${(100 - y(n)).toFixed(2)}`; pen = n !== null; });
  const marks = MONTHS.map((m, i) => ({ m, i })).filter(({ m, i }) => !i || m.endsWith('01') || (m.endsWith('07') && v.length - i > 3) || i === v.length - 1);
  box.innerHTML = title + `<p class="say">${say.peaks(MONTHS[hi.i], percent(hi.x), MONTHS[lo.i], percent(lo.x), v.length - seen.length)}</p>
    <div class="plot" role="img" aria-label="${say.trendChart(name, p)}">${rows(t, percentTick(t))}<div class="at"></div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${path}"/></svg><span class="dot"></span><span class="read"></span>
    ${marks.map(({ m, i }) => `<span class="gx" style="left:${x(i)}%">${say.tick(m, !i || m.endsWith('01'))}</span>`).join('')}</div>
    <p class="note">${say.axisNote}</p>` + list;
  const plot = box.querySelector<HTMLElement>('.plot')!, home = isMonth(state.range) && v[MONTHS.indexOf(state.range)] !== null ? MONTHS.indexOf(state.range) : seen.at(-1)!.i;
  const show = (i: number) => {
    const n = v[i];
    plot.querySelector<HTMLElement>('.at')!.style.left = x(i) + '%';
    const dot = plot.querySelector<HTMLElement>('.dot')!; dot.hidden = n === null; if (n !== null) { dot.style.left = x(i) + '%'; dot.style.top = 100 - y(n) + '%'; }
    plot.querySelector('.read')!.innerHTML = `<b>${n === null ? NONE : percent(n)}</b> ${common.month(MONTHS[i])}`;
  };
  show(home);
  follow(plot, (fx) => show(Math.min(v.length - 1, Math.max(0, Math.floor(fx * v.length)))), () => show(home));
}
/** 滑鼠移動或手指點按都會更新讀數；滑鼠離開就回到原本的位置。 */
function follow(plot: HTMLElement, move: (x: number, y: number, r: DOMRect) => void, out: () => void) {
  const at = (e: PointerEvent) => { const r = plot.getBoundingClientRect(); move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r); };
  plot.onpointermove = at; plot.onpointerdown = at;
  plot.onpointerleave = e => { if (e.pointerType === 'mouse') out(); };
}

// ---------- The same station over one holiday, year by year
function renderHoliday() {
  const h = history_;
  if (!h) return;
  const event = EVENTS.find(e => e.key === state.event)!, k = PERIODS.indexOf(state.period), name = shown(h.name), called = eventName(event.key, LANG);
  const years = event.ranges.map(id => ({ ...RANGES.find(r => r.id === id)!, year: id.slice(-4), data: h.ranges[id] }));
  const first = MONTHS[0].slice(0, 4), tone = (year: string) => year === first ? 'old' : 'new';
  const daily = (row: Row, days: number) => row.map(v => v === null ? null : v / days), sum = (row: Row) => row.reduce<number>((n, v) => n + v!, 0);
  const seen = years.filter(y => y.data.in[0] !== null), only = years.length === 1 ? say.only(years[0].year) : '';
  $('#holiday-title').textContent = say.holidayTitle(nameIn(h.name), called);
  const n = (v: number | null) => v === null ? NONE : whole(v), pr = (v: number | null) => v === null ? NONE : percent(v);
  const list = details('holidays', say.holidayNumbers, table(say.holidayTable(name, state.period, called), say.holidayHead,
      years.map(y => [say.year(y.year), `${Number(y.start.slice(5, 7))}/${Number(y.start.slice(8))}–${Number(y.end.slice(5, 7))}/${Number(y.end.slice(8))}`, String(y.days), pr(y.data.pagerank[k]), y.data.rank[k] === null ? NONE : String(y.data.rank[k]),
        n(daily(y.data.in, y.days)[k]), n(y.data.in[k]), n(daily(y.data.out, y.days)[k]), n(y.data.out[k])]))
    + table(say.holidayPeriods(name, called), [say.slot, ...years.map(y => say.year(y.year))], PERIODS.map((p, i) => [say.period(p), ...years.map(y => n(daily(y.data.in, y.days)[i]))])));
  if (!seen.length) { $('#holiday').innerHTML = `<p class="say">${say.noHoliday}${only}</p>` + list; return; }
  const last = seen.at(-1)!, before = seen.at(-2), total = (y: typeof last) => sum(daily(y.data.in, y.days));
  const change = before ? Math.round((total(last) / total(before) - 1) * 100) : 0;
  const t = ticks(0, Math.max(...seen.flatMap(y => daily(y.data.in, y.days) as number[]))), y = scale(t);
  $('#holiday').innerHTML = `<p class="say">${say.holidaySay(last.year, total(last), before?.year ?? null, change)}${only}</p>
    <div class="plot bars-plot" role="img" aria-label="${say.holidayChart(name, called)}">${rows(t, whole)}<div class="cols">${PERIODS.map((p, i) => `<div data-i="${i}">${seen.map(s => `<i class="${tone(s.year)}" style="height:${y(daily(s.data.in, s.days)[i]!).toFixed(2)}%"></i>`).join('')}<span>${say.short(p)}</span></div>`).join('')}</div></div>
    <p class="split keys"><span class="legend">${seen.map(s => `<span class="${tone(s.year)}">${say.year(s.year)}</span>`).join('')}</span><span id="holiday-read"></span></p>` + list;
  const show = (i: number) => {
    all('#holiday .cols>div').forEach((d, j) => d.classList.toggle('on', i === j));
    $('#holiday-read').textContent = say.holidayRead(PERIODS[i], seen.map(s => [s.year, daily(s.data.in, s.days)[i]!]));
  };
  show(k);
  follow($('#holiday .plot'), fx => show(Math.min(5, Math.max(0, Math.floor(fx * 6)))), () => show(k));
}

// ---------- PageRank against arrivals
function renderCompare() {
  if (!range) return;
  const month = isMonth(state.range), kind = month ? state.kind : 'all', { pagerank, arrivals } = range.kinds[kind], p = state.period;
  const fit = fitArrivals(range.stations, pagerank[p], arrivals[p]), { points } = fit;
  const when = say.when(rangeLabel(state.range, LANG), month ? kind : null, p);
  $('#kinds').hidden = !month;
  all('[data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === state.kind)));
  $('#compare-text').textContent = describeFit(when, fit, LANG, nameIn) + (month ? '' : say.notSplit);
  const side = (name: string, list: ArrivalFit['points']) => `<div><h3>${name}</h3><ol>${list.map(x => `<li><span>${shown(x.name)}</span><span class="num">${signed(x.gap)}</span></li>`).join('')}</ol></div>`;
  $('#gaps').innerHTML = side(say.higher, points.filter(x => x.gap > 0).slice(0, 3)) + side(say.lower, points.filter(x => x.gap < 0).slice(-3).reverse());
  scatter(fit, when);
}
function scatter(fit: ArrivalFit, when: string) {
  const { points, slope, intercept } = fit, box = $('#scatter');
  const tx = ticks(0, Math.max(...points.map(q => q.arrivals)), 4), ty = ticks(0, Math.max(...points.map(q => q.pagerank)), 5), x = scale(tx), y = scale(ty);
  const from = Math.max(0, -intercept / slope), to = Math.min(tx.at(-1)!, (ty.at(-1)! - intercept) / slope), line = (a: number) => `${x(a).toFixed(2)} ${(100 - y(slope * a + intercept)).toFixed(2)}`;
  box.innerHTML = `<p class="split read-line"><span class="note">PageRank</span><span id="scatter-read"></span></p>
    <div class="plot scatter" role="img" aria-label="${say.scatter(when, points.length)}">${rows(ty, percentTick(ty))}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="fit" d="M${line(from)}L${line(to)}"/></svg>
    ${points.map((q, i) => `<span class="pt${q.name === state.station ? ' on' : ''}" data-i="${i}" style="left:${x(q.arrivals).toFixed(2)}%;top:${(100 - y(q.pagerank)).toFixed(2)}%"></span>`).join('')}
    <div class="names" aria-hidden="true"></div>
    ${tx.map((v, i) => `<span class="gx${i === tx.length - 1 ? ' end' : ''}" style="left:${x(v)}%">${whole(v)}</span>`).join('')}</div>
    <p class="note axis">${say.axis}</p><p class="note">${say.scatterNote(when, points.length)}</p>`
    + details('stations', say.stationNumbers(points.length), table(say.stationTable(when), say.stationHead, [...points].sort((a, b) => b.arrivals - a.arrivals).map(q => [shown(q.name), whole(q.arrivals), percent(q.pagerank), signed(q.gap)])));
  const plot = box.querySelector<HTMLElement>('.plot')!, dots = all('#scatter .pt');
  const read = (i: number) => {
    $('#scatter-read').innerHTML = i < 0 ? `<b>${shown(state.station)}</b> ${NONE}` : `<b>${shown(points[i].name)}</b> ${say.read(points[i].arrivals, percent(points[i].pagerank), signed(points[i].gap))}`;
    dots.forEach((d, k) => d.classList.toggle('near', k === i));
  };
  // Names: the chosen station first, then the three busiest and the largest gaps, only where they fit.
  const label = () => {
    const w = plot.clientWidth, h = plot.clientHeight, taken: number[][] = [], out: string[] = [];
    const px = points.map(q => [x(q.arrivals) / 100 * w, (100 - y(q.pagerank)) / 100 * h]);
    const picks = [points.findIndex(q => q.name === state.station), ...[...points.keys()].sort((a, b) => points[b].pagerank - points[a].pagerank).slice(0, 3), 0, points.length - 1];
    for (const i of new Set(picks.filter(k => k >= 0))) {
      const size = LANG === 'en' ? nameIn(points[i].name).length * 7.8 + 8 : points[i].name.length * 16, [cx, cy] = px[i];
      for (const [dx, dy] of [[-size - 9, -24], [9, 4], [-size - 9, -10], [9, -10], [-size / 2, -32], [9, 22], [30, 40]]) {
        const b = [cx + dx, cy + dy, cx + dx + size, cy + dy + 20], far = dy === 40;
        if (b[0] < 2 || b[2] > w || b[1] < 0 || b[3] > h || taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue;
        if (px.some(([a, c], k) => k !== i && a > b[0] - 5 && a < b[2] + 5 && c > b[1] - 3 && c < b[3] + 3)) continue;
        taken.push(b);
        out.push(`<span class="${points[i].name === state.station ? 'on' : ''}" style="left:${b[0].toFixed(0)}px;top:${b[1].toFixed(0)}px">${shown(points[i].name)}</span>${far ? `<svg style="left:${cx.toFixed(0)}px;top:${cy.toFixed(0)}px" width="30" height="46"><path d="M4 6 28 46"/></svg>` : ''}`);
        break;
      }
    }
    plot.querySelector('.names')!.innerHTML = out.join('');
  };
  const home = points.findIndex(q => q.name === state.station);
  let near = home;
  relabel = label; label(); read(home);
  follow(plot, (fx, fy, r) => {
    let best = Infinity;
    points.forEach((q, i) => { const d = Math.hypot(x(q.arrivals) / 100 * r.width - fx * r.width, (100 - y(q.pagerank)) / 100 * r.height - fy * r.height); if (d < best) { best = d; near = i; } });
    read(near);
  }, () => read(home));
  plot.onclick = () => { if (near >= 0) setStation(points[near].name); };
}
let relabel = () => {};

// ---------- Start
function renderPeriod() {
  all('[data-period]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.period === state.period)));
  renderNetwork(); renderTrend(); renderHoliday(); renderCompare();
  loadExample();
}
async function start() {
  const parts = ['#network', '#station', '#compare'];
  try { info = await load<StationInfo>(INFO); } catch (error) { console.error(error); return fail('#range-fail', parts, start); }
  const named = (key: string, other: string) => Object.keys(info.stations).find(n => info.stations[n].codes.includes(query.get(key)?.toUpperCase() ?? '')) ?? other;
  state.station = state.pick = named('station', state.station);
  state.from = named('from', state.from);
  nameIn = labelOf(info);
  map = createMap(info.stations, nameIn, LANG === 'en');
  const select = (id: string, value: string, change: (v: string) => void) => { const s = $<HTMLSelectElement>(id); s.value = value; s.onchange = () => change(s.value); wireSelect(s); };
  select('#range', state.range, v => { state.range = v; loadRange(); });
  select('#event', state.event, v => { state.event = v; save(); renderHoliday(); });
  all('[data-period]').forEach(b => b.onclick = () => { state.period = b.dataset.period!; save(); renderPeriod(); });
  all('[data-kind]').forEach(b => b.onclick = () => { state.kind = b.dataset.kind!; save(); renderCompare(); });
  $<HTMLInputElement>('#from').value = nameIn(state.station);
  wireStationField(stationSearch(info), () => state.station, name => { setStation(name); showStation(); });
  wireNetwork();
  let frame = 0;
  addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => relabel()); });
  document.fonts.ready.then(() => relabel());
  if (location.hash === '#example') { const box = $<HTMLDetailsElement>('#example'); box.classList.add('now'); box.open = true; }   // 從推薦頁過來時直接展開，才捲得到位置
  $('#example').addEventListener('toggle', () => { if ($('#example-body').childElementCount) save(); else loadExample(); });
  renderPeriod();
  await Promise.all([loadRange(), loadStation(), loadExample()]);
  showStation();
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();   // charts above it now have their height
}
start();
