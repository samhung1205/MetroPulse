import { noDepartures, type MonthData, type StationInfo } from '../home/engine';
import { HOME_MONTH, HOME_MONTH_LABEL, HOME_PERIODS, hoursLabel } from '../home/page';
import { $, all, esc, load, pageLinks, readContext, stationSearch, wireNav, wireStationField } from '../home/shared';
import { X, dayOf, describePeak, ridge, type Day } from '../lib/heat';
import { CITY_HEIGHT, CITY_STATIONS } from './page';

type Month = MonthData & { rank: MonthData['pagerank'] };
const query = new URLSearchParams(location.search), context = readContext(query);
const HOURS = HOME_PERIODS.map(hoursLabel);
let info: StationInfo, month: Month, selected = '淡水', extra = '淡水', from: string | undefined;

const base = (i: number) => 226 + i * 44;
const mix = (p: number) => 'rgb(' + [[201, 29], [177, 48], [180, 54]].map(([a, b]) => Math.round(a + (b - a) * p)).join() + ')';

function render() {
  const names = CITY_STATIONS.includes(extra) ? CITY_STATIONS : [...CITY_STATIONS, extra];
  // 沒有到站資料的站不畫山稜。
  const rows = names.flatMap(name => { const day = dayOf(month, name); return day ? [{ name, day }] : []; });
  const y = (i: number) => (v: number) => base(i) - (v - .3) * 92;
  const color = (i: number) => rows[i].name === selected ? '#8a4350' : mix(i / 11);
  $('#ridges').innerHTML = rows.map(({ name, day }, i) => {
    const on = name === selected, { line, fill } = ridge(day.heat, y(i), CITY_HEIGHT);
    return `<g data-name="${esc(name)}"><path d="${fill}" fill="${color(i)}"/><path d="${line}" fill="none" stroke="${on ? '#fff' : 'rgba(255,255,255,.55)'}" stroke-width="${on ? 3 : 1.2}" vector-effect="non-scaling-stroke"/></g>`;
  }).join('');
  $('#names').innerHTML = rows.map(({ name }, i) => `<button type="button" data-name="${esc(name)}" aria-pressed="${name === selected}" style="top:${base(i) - 36}px">${esc(name)}</button>`).join('');
  $('#ticks').style.background = color(rows.length - 1);
  const at = rows.findIndex(r => r.name === selected), day: Day | null = at < 0 ? null : rows[at].day;
  $('#tags').innerHTML = day ? day.heat.map((v, i) => `<span style="left:${X[i] / 10}%;top:${(y(at)(v) - 9).toFixed(1)}px"><i>第 </i>${day.rank[i]}<i> 名</i></span>`).join('') : '';
  const links = pageLinks(info, { ...context, from, station: selected });
  $('#sel').textContent = selected;
  $('#say').textContent = day ? describePeak(day, HOURS) : `資料不足。${HOME_MONTH_LABEL}沒有這一站足夠的到站紀錄，所以不畫山稜，也沒有名次。`;
  $('#go').innerHTML = `<a href="${esc(links.station())}">看${esc(selected)}的介紹</a>${day ? `<a href="${esc(links.study)}">看${esc(selected)}的數據</a>` : ''}${noDepartures(month, selected) ? '' : `<a href="${esc(links.start)}">從${esc(selected)}出發</a>`}`;
  $<HTMLInputElement>('#from').value = selected;
  const order = (p: string) => month.stations.map((name, i) => ({ name, r: month.rank.all[p][i] })).filter(x => x.r !== null && x.r <= 5).sort((a, b) => a.r! - b.r!);
  $('#tops').innerHTML = HOME_PERIODS.map(([p], i) => `<div><h3>${HOURS[i]}</h3><ol>${order(p).map(x => `<li><a href="${esc(links.station(x.name))}">${esc(x.name)}</a></li>`).join('')}</ol></div>`).join('');
  wireNav(links);
  history.replaceState(null, '', links.city);
}
/** 所有站的數字，不用滑鼠也看得到。 */
function numbers() {
  const list = month.stations.map(name => ({ name, day: dayOf(month, name) })), seen = list.filter(x => x.day).length;
  $('#numbers').innerHTML = `<details><summary>看 ${seen} 站的數字</summary><div class="scroll" tabindex="0" role="region" aria-label="各站的熱門度和名次"><table><caption>${HOME_MONTH_LABEL}，熱門度是自己六個時段平均的幾倍，括號是全路網名次</caption>
    <thead><tr><th scope="col">車站</th>${HOME_PERIODS.map(p => `<th scope="col">${p[1]}</th>`).join('')}</tr></thead>
    <tbody>${list.map(({ name, day }) => `<tr><th scope="row">${esc(name)}</th>${day ? day.heat.map((v, i) => `<td>${v.toFixed(2)}（${day.rank[i]}）</td>`).join('') : '<td class="none" colspan="6">資料不足</td>'}</tr>`).join('')}</tbody></table></div></details>`;
}
function choose(name: string) {
  selected = name;
  if (!CITY_STATIONS.includes(name)) extra = name;
  render();
}
async function start() {
  $('#day').setAttribute('aria-busy', 'true');
  try {
    [info, month] = await Promise.all([load<StationInfo>('/data/station-info.json'), load<Month>(`/data/${HOME_MONTH}/stations.json`)]);
  } catch (error) {
    console.error(error);
    $('#day').hidden = true; $('#fail').hidden = false;
    $<HTMLButtonElement>('#fail button').onclick = start;
    return;
  }
  $('#fail').hidden = true; $('#day').hidden = false;
  const named = (key: string) => Object.keys(info.stations).find(n => info.stations[n].codes.includes(query.get(key)?.toUpperCase() ?? ''));
  from = named('from');
  choose(named('station') ?? selected);
  numbers();
  $('#names').onclick = e => {
    const name = (e.target as HTMLElement).closest<HTMLElement>('[data-name]')?.dataset.name;
    if (name) { choose(name); all('#names button').find(b => b.dataset.name === name)?.focus(); }
  };
  $('#ridges').addEventListener('click', e => { const g = (e.target as Element).closest<SVGGElement>('[data-name]'); if (g) choose(g.dataset.name!); });
  wireStationField(stationSearch(info), () => selected, choose);
  $('#day').setAttribute('aria-busy', 'false');
}
start();
