import { TOTAL, odFile, openedOf, ranksOf, recommendTotal, type OdData, type StationInfo, type TotalData } from '../home/engine';
import { $, INFO, all, esc, labelOf, load, pageLinks, readContext, stationSearch, wireLang, wireNav } from '../home/shared';
import { LANG, t } from '../home/words';
import { wireStationField } from '../home/menus';
import { X, dayOf, describePeak, middle, peakOf, ridge, type Day } from '../lib/heat';
import { about } from '../station/words';
import { CITY_HEIGHT } from './page';
import { city } from './words';

const query = new URLSearchParams(location.search), context = readContext(query), { days, period, preference } = context;
const x = city[LANG], HOURS = t.periods.map(x.hours);
const GAP = 105, FOOT = 70, COLORS = { from: '#17282c', picks: ['#8a4350', '#a5646a', '#6b2e3b'], extra: '#5c6f8c' };
let info: StationInfo, total: TotalData, ranks: ReturnType<typeof ranksOf>;
let label = (name: string) => name;
const plain = (name: string) => esc(label(name));
/** 清單和圖上的站名。英文可以在空格和斜線換行，不在連字號換行。 */
const shown = (name: string) => plain(name).replaceAll('/', '/<wbr>').replace(/\S+-\S+/, '<span style="white-space:nowrap">$&</span>');
let origin = '台北車站', picks: string[] = [], extra = '', selected = '';

interface Line { name: string; day: Day; label: string; color: string; ink: string }
/** 出發站、推薦的站和加上的一站，由早熱鬧排到晚熱鬧。沒有到站資料的站不畫山稜。 */
function lines(): Line[] {
  const named = [
    { name: origin, label: x.start, color: COLORS.from, ink: COLORS.from },
    ...picks.map((name, i) => ({ name, label: x.pick(i + 1), color: COLORS.picks[i], ink: '#8a4350' })),
    ...(extra ? [{ name: extra, label: x.added, color: COLORS.extra, ink: '#4d6080' }] : []),
  ];
  return named.flatMap(s => { const day = dayOf(ranks, s.name); return day ? [{ ...s, day }] : []; }).sort((a, b) => middle(a.day) - middle(b.day));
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
    return `<button type="button" data-name="${esc(name)}" aria-pressed="${name === selected}" style="top:${last.toFixed(0)}px;--color:${ink}"><small>${label}</small><span>${shown(name)}</span></button>`;
  }).join('');
  spread();
  $('#ticks').style.background = rows.at(-1)?.color ?? '';
  $('#tags').innerHTML = rows.map(({ day }, i) => { const k = peakOf(day); return `<span style="--x:${X[k] / 10}%;top:${(y(i)(day.heat[k]) - 8).toFixed(0)}px">${x.peak(t.periods[k][1])}</span>`; }).join('');

  const links = pageLinks(info, { ...context, from: origin, station: selected }), day = dayOf(ranks, selected);
  const wish = preference === 'all' ? about[LANG].anything : about[LANG].wish(t.preferences.find(p => p[0] === preference)![1]);
  $('#trip').innerHTML = `${x.trip(t.when(days, period), plain(origin), wish)}${[origin, ...picks].filter(n => !rows.some(r => r.name === n)).map(n => x.notDrawn(plain(n))).join('')}<a href="${esc(links.home)}">${x.change}</a>`;
  $('#sel').textContent = label(selected);
  $('#say').textContent = day ? about[LANG].say(days, describePeak(day, HOURS, LANG)) : openedOf(total, selected) ? x.late : x.noArrivals;
  $('#go').innerHTML = `<a href="${esc(links.station())}">${x.about(plain(selected))}</a>${day ? `<a href="${esc(links.study)}">${about[LANG].data(plain(selected))}</a>` : ''}${selected === origin ? '' : `<a href="${esc(links.start)}">${x.from(plain(selected))}</a>`}`;
  $<HTMLInputElement>('#from').value = label(extra);
  $('#drop').hidden = !extra;
  $('#tops-note').textContent = x.topsNote(days);
  const order = (p: string) => ranks.stations.map((name, i) => ({ name, r: ranks.rank[p][i] })).filter(x => x.r !== null && x.r <= 5).sort((a, b) => a.r! - b.r!);
  $('#tops').innerHTML = t.periods.map(([p], i) => `<div><h3>${x.slot(HOURS[i])}</h3><ol>${order(p).map(s => `<li><a href="${esc(links.station(s.name))}"><span>${shown(s.name)}</span></a></li>`).join('')}</ol></div>`).join('');
  wireNav(links);
  history.replaceState(null, '', links.city);
  wireLang();
}
/** 英文站名會換行，照實際高度往下排，不疊在一起。中文只有一行，固定間隔就夠。 */
function spread() {
  if (LANG !== 'en') return;
  let foot = -Infinity;
  all('#names button').forEach(b => { const top = Math.max(parseFloat(b.dataset.top ??= b.style.top), foot + 4); b.style.top = top + 'px'; foot = top + b.offsetHeight; });
}
addEventListener('resize', spread);
document.fonts?.ready.then(spread);
/** 所有站的數字，不用滑鼠也看得到。 */
function numbers() {
  const list = ranks.stations.map(name => ({ name, day: dayOf(ranks, name) })), seen = list.filter(x => x.day).length;
  $('#numbers').innerHTML = `<details><summary>${x.numbers(seen)}</summary><div class="scroll" tabindex="0" role="region" aria-label="${x.table}"><table><caption>${x.caption(days)}</caption>
    <thead><tr><th scope="col">${x.station}</th>${t.periods.map(p => `<th scope="col">${p[1]}</th>`).join('')}</tr></thead>
    <tbody>${list.map(({ name, day }) => `<tr><th scope="row">${shown(name)}</th>${day ? day.heat.map((v, i) => `<td>${x.cell(v.toFixed(2), day.rank[i])}</td>`).join('') : '<td class="none" colspan="6">${x.lack}</td>'}</tr>`).join('')}</tbody></table></div></details>`;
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
    [info, total] = await Promise.all([load<StationInfo>(INFO), load<TotalData>(TOTAL)]);
    label = labelOf(info);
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
