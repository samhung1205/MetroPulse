import { TOTAL, odFile, openedOf, ranksOf, recommendTotal, type OdData, type StationInfo, type TotalData } from '../home/engine';
import { HOME_DAYS, HOME_PERIODS, HOME_PREFERENCES, hoursLabel } from '../home/page';
import { $, all, esc, load, pageLinks, readContext, stationSearch, wireNav } from '../home/shared';
import { wireStationField } from '../home/menus';
import { X, dayOf, describePeak, middle, peakOf, ridge, type Day } from '../lib/heat';
import { CITY_HEIGHT } from './page';

const query = new URLSearchParams(location.search), context = readContext(query), { days, period, preference } = context;
const HOURS = HOME_PERIODS.map(hoursLabel), dayName = HOME_DAYS.find(d => d[0] === days)![1];
const GAP = 105, FOOT = 70, COLORS = { from: '#17282c', picks: ['#8a4350', '#a5646a', '#6b2e3b'], extra: '#5c6f8c' };
let info: StationInfo, total: TotalData, ranks: ReturnType<typeof ranksOf>;
let origin = '台北車站', picks: string[] = [], extra = '', selected = '';

interface Line { name: string; day: Day; label: string; color: string; ink: string }
/** 出發站、推薦的站和加上的一站，由早熱鬧排到晚熱鬧。沒有到站資料的站不畫山稜。 */
function lines(): Line[] {
  const named = [
    { name: origin, label: '出發站', color: COLORS.from, ink: COLORS.from },
    ...picks.map((name, i) => ({ name, label: `推薦 ${i + 1}`, color: COLORS.picks[i], ink: '#8a4350' })),
    ...(extra ? [{ name: extra, label: '加的站', color: COLORS.extra, ink: '#4d6080' }] : []),
  ];
  return named.flatMap(x => { const day = dayOf(ranks, x.name); return day ? [{ ...x, day }] : []; }).sort((a, b) => middle(a.day) - middle(b.day));
}

function render() {
  const rows = lines(), height = CITY_HEIGHT + (rows.length - 4) * GAP, base = (i: number) => height - FOOT - (rows.length - 1 - i) * GAP;
  // 每一站都用同一個比例，最高的山不超出天空，也留得下山頂的字。
  const unit = Math.min(130, ...rows.map(({ day }, i) => (base(i) - 40) / (Math.max(...day.heat) - .6)));
  const y = (i: number) => (v: number) => base(i) - (v - .6) * unit;
  $('#section').style.height = height + 'px';
  $('#ridges').setAttribute('viewBox', `0 0 1000 ${height}`);
  $('#ridges').innerHTML = rows.map(({ name, day, color }, i) => {
    const on = name === selected, { line, fill } = ridge(day.heat, y(i), height);
    return `<g data-name="${esc(name)}"><path d="${fill}" fill="${color}"/><path d="${line}" fill="none" stroke="${on ? '#fff' : 'rgba(255,255,255,.6)'}" stroke-width="${on ? 3.5 : 1.5}" vector-effect="non-scaling-stroke"/></g>`;
  }).join('');
  let last = -Infinity;
  $('#names').innerHTML = rows.map(({ name, day, label, ink }, i) => {
    last = Math.max(y(i)(day.heat[0]) - 22, last + 48);
    return `<button type="button" data-name="${esc(name)}" aria-pressed="${name === selected}" style="top:${last.toFixed(0)}px;--color:${ink}"><small>${label}</small><span>${esc(name)}</span></button>`;
  }).join('');
  $('#ticks').style.background = rows.at(-1)?.color ?? '';
  $('#tags').innerHTML = rows.map(({ day }, i) => { const k = peakOf(day); return `<span style="--x:${X[k] / 10}%;top:${(y(i)(day.heat[k]) - 8).toFixed(0)}px">${HOME_PERIODS[k][1]}最熱鬧</span>`; }).join('');

  const links = pageLinks(info, { ...context, from: origin, station: selected }), day = dayOf(ranks, selected);
  $('#trip').innerHTML = `${dayName}${HOME_PERIODS.find(p => p[0] === period)![1]}從${esc(origin)}出發，${preference === 'all' ? '不限定想做什麼' : `想找${HOME_PREFERENCES.find(p => p[0] === preference)![1]}`}。${[origin, ...picks].filter(n => !rows.some(r => r.name === n)).map(n => `${esc(n)}的資料不足，沒有畫。`).join('')}<a href="${esc(links.home)}">改條件</a>`;
  $('#sel').textContent = selected;
  $('#say').textContent = day ? `${dayName}${describePeak(day, HOURS)}`
    : openedOf(total, selected) ? '資料不足。這一站通車後累積的天數比其他站少，所以不畫山稜，也沒有名次。' : '資料不足。原始檔沒有這一站的到站紀錄，所以不畫山稜，也沒有名次。';
  $('#go').innerHTML = `<a href="${esc(links.station())}">看${esc(selected)}的介紹</a>${day ? `<a href="${esc(links.study)}">看${esc(selected)}的數據</a>` : ''}${selected === origin ? '' : `<a href="${esc(links.start)}">從${esc(selected)}出發</a>`}`;
  $<HTMLInputElement>('#from').value = extra;
  $('#drop').hidden = !extra;
  $('#tops-note').textContent = `${dayName}，每個時段 PageRank 最高的五站。`;
  const order = (p: string) => ranks.stations.map((name, i) => ({ name, r: ranks.rank[p][i] })).filter(x => x.r !== null && x.r <= 5).sort((a, b) => a.r! - b.r!);
  $('#tops').innerHTML = HOME_PERIODS.map(([p], i) => `<div><h3>${HOURS[i]}</h3><ol>${order(p).map(x => `<li><a href="${esc(links.station(x.name))}">${esc(x.name)}</a></li>`).join('')}</ol></div>`).join('');
  wireNav(links);
  history.replaceState(null, '', links.city);
}
/** 所有站的數字，不用滑鼠也看得到。 */
function numbers() {
  const list = ranks.stations.map(name => ({ name, day: dayOf(ranks, name) })), seen = list.filter(x => x.day).length;
  $('#numbers').innerHTML = `<details><summary>看 ${seen} 站的數字</summary><div class="scroll" tabindex="0" role="region" aria-label="各站的熱門度和名次"><table><caption>${dayName}，熱門度是自己六個時段平均的幾倍，括號是全路網名次</caption>
    <thead><tr><th scope="col">車站</th>${HOME_PERIODS.map(p => `<th scope="col">${p[1]}</th>`).join('')}</tr></thead>
    <tbody>${list.map(({ name, day }) => `<tr><th scope="row">${esc(name)}</th>${day ? day.heat.map((v, i) => `<td>${v.toFixed(2)}（${day.rank[i]}）</td>`).join('') : '<td class="none" colspan="6">資料不足</td>'}</tr>`).join('')}</tbody></table></div></details>`;
}
function choose(name: string) {
  selected = name;
  if (name !== origin && !picks.includes(name)) extra = name;
  render();
}
async function start() {
  $('#day').setAttribute('aria-busy', 'true');
  let od: OdData;
  try {
    [info, total] = await Promise.all([load<StationInfo>('/data/station-info.json'), load<TotalData>(TOTAL)]);
    const named = (key: string) => Object.keys(info.stations).find(n => info.stations[n].codes.includes(query.get(key)?.toUpperCase() ?? ''));
    origin = named('from') ?? named('station') ?? origin;
    selected = named('station') ?? origin;
    od = await load<OdData>(odFile(origin));
  } catch (error) {
    console.error(error);
    $('#day').hidden = true; $('#fail').hidden = false;
    $<HTMLButtonElement>('#fail button').onclick = start;
    return;
  }
  $('#fail').hidden = true; $('#day').hidden = false;
  ranks = ranksOf(total, days);
  picks = recommendTotal({ total, od, kind: days, info, origin, period, preference }).picks.map(p => p.name);
  choose(selected);
  numbers();
  $('#names').onclick = e => {
    const name = (e.target as HTMLElement).closest<HTMLElement>('[data-name]')?.dataset.name;
    if (name) { choose(name); all('#names button').find(b => b.dataset.name === name)?.focus(); }
  };
  $('#ridges').onclick = e => { const g = (e.target as Element).closest<SVGGElement>('[data-name]'); if (g) choose(g.dataset.name!); };
  $('#drop').onclick = () => { if (selected === extra) selected = origin; extra = ''; render(); $('#from').focus(); };
  if (!wired) wireStationField(stationSearch(info), () => extra, choose);
  wired = true;
  $('#day').setAttribute('aria-busy', 'false');
}
let wired = false;
start();
