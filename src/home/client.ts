import type { PreferenceCategory } from '../lib/types';
import { MIN_PREFERENCE } from '../lib/trial';
import { TOTAL, chain, odFile, openedOf, recommendTotal, routeBetween, tripLabel, type DayKind, type HomeResult, type OdData, type Pick, type StationInfo, type TotalData } from './engine';
import { VIEW, createMap } from './map';
import { HOME_DAYS, HOME_PERIODS, SPAN, stationName } from './page';
import { $, all, esc, load, pageLinks, readContext, stationSearch, wireNav } from './shared';
import { closeDialog, softEscape, wireSelect, wireStationField } from './menus';

const NUMBERS = '零一兩三四五';
const compact = matchMedia('(max-width: 1019px)');

const query = new URLSearchParams(location.search);
const state = {
  origin: '台北車站',
  ...readContext(query),
  tab: 'fit' as 'fit' | 'all',
  selected: 0,
  zoomed: false,
};
let info: StationInfo, total: TotalData, map: ReturnType<typeof createMap>, result: HomeResult | null = null, asked = 0;
const names = () => Object.keys(info.stations);
const codeOf = (name: string) => info.stations[name].codes[0];
const periodName = () => HOME_PERIODS.find(p => p[0] === state.period)![1], dayName = () => HOME_DAYS.find(d => d[0] === state.days)![1];

/** 其他頁打開時帶著這次推薦的起站、時段和偏好。 */
const links = (station: string) => pageLinks(info, { station, from: state.origin, days: state.days, period: state.period, preference: state.preference });

// ---------- One query
async function run() {
  const ticket = ++asked, { origin, days, period, preference } = state;
  const box = $('#results');
  box.setAttribute('aria-busy', 'true');           // the previous answer stays, dimmed
  $('#main').setAttribute('aria-busy', 'true');
  wireNav(links(origin));
  history.replaceState(null, '', '?' + new URLSearchParams({ from: codeOf(origin), days, time_period: period, preference }));
  try {
    const [data, od] = await Promise.all([load<TotalData>(TOTAL), load<OdData>(odFile(origin))]);
    if (ticket !== asked) return;
    total = data;
    result = recommendTotal({ total, od, kind: days, info, origin, period, preference });
    state.selected = 0;
    render();
  } catch (error) {
    if (ticket !== asked) return;
    console.error(error);
    fail(run);
  }
}
function fail(retry: () => void) {
  result = null;
  if (map) drawMap();
  $('#main').hidden = true;
  $('#results').setAttribute('aria-busy', 'false');
  $('#results').innerHTML = '<h2>推薦沒有載入成功</h2><p class="note">你選的條件都還在。請檢查網路後再試。</p><button type="button" class="box" id="retry">再試一次</button>';
  $('#retry').onclick = () => { $('#results').setAttribute('aria-busy', 'true'); retry(); };
}

function setTone() { document.body.dataset.tone = state.period === 'night' ? 'night' : ['afternoon', 'evening_peak'].includes(state.period) ? 'dusk' : 'day'; }

let showPeriod = () => {};
function fill() {
  all('[data-days]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.days === state.days)));
  all('[data-pref]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pref === state.preference)));
  $<HTMLInputElement>('#from').value = state.origin;
  $<HTMLSelectElement>('#period').value = state.period; showPeriod();
}

const shown = () => !result?.available ? [] : state.tab === 'fit' ? result.picks.map(p => p.name) : result.popular.map(p => p.name);
function render() {
  all('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === state.tab)));
  fill();
  setTone();
  drawMap(); renderList(); renderDetails();
  for (const id of ['#results', '#main']) $(id).setAttribute('aria-busy', 'false');
}

function renderList() {
  const box = $('#results'), fit = state.tab === 'fit';
  if (!result!.available) {
    box.innerHTML = `<h2>資料不足</h2><p class="note">${dayName()}${periodName()}沒有從${esc(state.origin)}出發的紀錄，所以不推薦，也不用其他數字代替。請先改選別的出發站。</p>`;
    return;
  }
  const opened = openedOf(total, state.origin);
  const count = result!.eligible, few = fit && count < 3;
  const rows = fit
    ? result!.picks.map(p => ({ name: p.name, sub: p.why || '這一站的特色還沒有整理', side: tripLabel(p.trip!) }))
    : result!.popular.map(p => ({ name: p.name, sub: result!.picks.some(x => x.name === p.name) ? '也適合你' : '', side: Math.round(p.perDay).toLocaleString('en-US') + ' 人次' }));
  box.dataset.tab = state.tab;
  box.innerHTML = `<h2>${fit ? (rows.length ? `推薦你去這${NUMBERS[rows.length]}站` : '沒有符合的站') : `${periodName()}從${esc(state.origin)}出發，最多人去`}</h2>`
    + (fit ? '' : `<p class="note">${dayName()}平均每天的人次，不影響推薦。</p>`)
    + (opened ? `<p class="note" id="opened">${esc(state.origin)}在 ${opened.date.replace(/(\d+)-0?(\d+)-0?(\d+)/, '$1 年 $2 月 $3 日')}通車，只用通車後的 ${opened.days[state.days]} 天${dayName()}計算。</p>` : '')
    + (few ? `<p class="note" id="few">從這裡出發，符合的站只有 ${count} 個。只列特色分數達 ${MIN_PREFERENCE} 的站，不拿其他站湊數。</p><button type="button" class="box" id="widen">改看「不限」</button>` : '')
    + '<ol>' + rows.map((r, i) => `<li><button type="button" data-row="${i}" aria-pressed="${i === state.selected}"><span class="rank">${i + 1}</span><span class="who"><span class="name">${esc(r.name)}</span><span class="sub">${esc(r.sub)}</span></span><span class="side">${esc(r.side)}</span></button></li>`).join('') + '</ol>';
  box.querySelectorAll<HTMLElement>('[data-row]').forEach(b => b.onclick = () => {
    state.selected = Number(b.dataset.row);
    box.querySelectorAll('[data-row]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    drawMap(); renderDetails();
  });
  if (few) $('#widen').onclick = () => { state.preference = 'all'; run(); };
}

// ---------- Why: composition and chain. The calculation itself is on the research page.
const heatText = (p: Pick) => {
  const raw = p.score_breakdown.popularity.raw;
  const when = dayName() + periodName();
  if (raw === null) return `${when}的熱度資料不足`;
  const d = Math.round((raw - 1) * 100);
  return d >= 5 ? `${when}的熱度比這站六個時段的平均高 ${d}%` : d <= -5 ? `${when}比這站六個時段的平均清靜 ${-d}%` : `${when}的熱度和這站六個時段的平均差不多`;
};

function renderDetails() {
  const picks = result?.available ? result.picks : [];
  $('#main').hidden = !picks.length;
  if (!picks.length) return;
  const p = picks[state.tab === 'fit' ? state.selected : 0], from = esc(state.origin);
  const parts = (x: Pick) => [x.score_breakdown.preference_match, x.score_breakdown.popularity, x.score_breakdown.connectivity];
  const max = Math.max(...picks.map(x => parts(x).reduce((n, c) => n + c.weighted, 0)));
  $('#why-title').innerHTML = `為什麼推薦<em>${esc(p.name)}</em>`;
  $('#why').innerHTML = `${p.why ? `<p class="lead">${esc(p.why)}</p>` : ''}<p>${heatText(p)}，從${from}${tripLabel(p.trip!)}。</p>
    <div class="bars">${picks.map(x => `<div><span>${esc(x.name)}</span><span class="bar" role="img" aria-label="${esc(x.name)}：符合想做的事 ${parts(x)[0].weighted.toFixed(2)}，這時段比較熱 ${parts(x)[1].weighted.toFixed(2)}，從這站常去 ${parts(x)[2].weighted.toFixed(2)}">${parts(x).map((c, i) => `<i class="c${i}" style="width:${(c.weighted / max * 100).toFixed(2)}%"></i>`).join('')}</span></div>`).join('')}</div>
    <p class="legend"><span class="c0">符合你想做的事</span><span class="c1">這時段比較熱</span><span class="c2">從這站常去</span></p>
    <p class="note">用 ${SPAN}、共 ${total.days[state.days]} 天${dayName()}的紀錄計算。推薦用到 PageRank，後兩項由它算出。搭車越遠扣分越多，扣分不畫在長條上。</p>
    <p class="links"><a href="${esc(links(p.name).study)}#example">看這些數字怎麼來</a><a href="${esc(links(p.name).station())}">${esc(stationName(p.name))}的介紹</a></p>`;

  const trip = chain(state.origin, picks.map(x => x.name), codeOf);
  $('#chain-total').textContent = `共搭 ${trip.stations} 站 · 轉乘 ${trip.transfers} 次`;
  $('#chain').innerHTML = [state.origin, ...trip.legs.map(l => l.to)].map((n, i) =>
    `<li><b>${esc(n)}</b>${trip.legs[i] ? `<span>${trip.legs[i].label}</span>` : ''}</li>`).join('');
}

// ---------- Main map
function drawMap() {
  const list = shown(), svg = $<SVGSVGElement>('#map'), view = $('#map-view');
  const selected = list[state.selected] ?? null;
  const crop = compact.matches ? { width: view.clientWidth || 390, height: view.clientHeight || 230 } : null;
  map.draw(svg, {
    origin: state.origin, hot: list, selected, color: state.tab === 'fit' ? '#8a4350' : '#17282c',
    route: selected ? routeBetween(codeOf(state.origin), codeOf(selected)) : [],
  }, crop, state.zoomed);
  svg.setAttribute('aria-label', `捷運路線圖，從${state.origin}出發${list.length ? '，' + list.map((n, i) => `${i + 1} ${n}`).join('，') : ''}`);
  svg.classList.toggle('zoomed', !crop && state.zoomed);
}
function setOrigin(name: string) { state.origin = name; $<HTMLInputElement>('#from').value = name; run(); }
function stationAt(event: MouseEvent, svg: SVGSVGElement, reach: number) {
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
  return map.nearest(p.x, p.y, reach);
}
function wireMap() {
  const svg = $<SVGSVGElement>('#map');
  svg.addEventListener('click', e => { if (compact.matches) return; const s = stationAt(e, svg, 20); if (s && s.name !== state.origin) setOrigin(s.name); });
  svg.addEventListener('pointermove', e => {
    if (compact.matches || e.pointerType !== 'mouse') return;
    const s = stationAt(e, svg, 20), hover = svg.querySelector('.hover')!;
    svg.style.cursor = s ? 'pointer' : '';
    hover.innerHTML = s ? `<circle cx="${s.x}" cy="${s.y}" r="14" fill="none" stroke="#8a4350" stroke-width="3"/>` : '';
    $('#map-hint').textContent = s && s.name !== state.origin ? `從${s.name}出發` : '在路線圖上點一站，就從那裡出發';
  });
  svg.addEventListener('pointerleave', () => { svg.querySelector('.hover')!.innerHTML = ''; $('#map-hint').textContent = '在路線圖上點一站，就從那裡出發'; });
  $('#zoom').onclick = () => {
    state.zoomed = !state.zoomed;
    $('#zoom').setAttribute('aria-pressed', String(state.zoomed));
    $('#zoom').textContent = state.zoomed ? '看全圖' : '放大，顯示所有站名';
    drawMap();
    const view = $('#map-view'), s = map.at.get(state.origin)!, k = svg.clientWidth / VIEW.w;
    if (state.zoomed) view.scrollTo((s.x - VIEW.x) * k - view.clientWidth / 2, (s.y - VIEW.y) * k - view.clientHeight / 2);
  };
  let frame = 0;
  addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(drawMap); });
}

// ---------- Full-screen picker for phones: drag, pinch, jump or search, then confirm
const ZONES: [string, number, number][] = [['市中心', 610, 430], ['北投淡水', 390, 90], ['內湖南港', 960, 330], ['板橋土城', 250, 430], ['新店中和', 590, 650], ['三重新莊', 260, 300]];
function wirePicker({ search, option }: ReturnType<typeof stationSearch>) {
  const dialog = $<HTMLDialogElement>('#picker'), view = $('#picker-map'), svg = $<SVGSVGElement>('#big'), find = $<HTMLInputElement>('#find');
  let draft = state.origin, scale = 1.36;
  const fit = () => { svg.style.width = VIEW.w * scale + 'px'; svg.style.height = VIEW.h * scale + 'px'; };
  const zoomAt = (next: number, cx: number, cy: number) => {
    const old = scale; scale = Math.min(3.4, Math.max(.7, next));
    const x = (view.scrollLeft + cx) / old, y = (view.scrollTop + cy) / old;
    fit(); view.scrollTo(x * scale - cx, y * scale - cy);
  };
  const aim = (x: number, y: number, smooth: boolean) => view.scrollTo({ left: (x - VIEW.x) * scale - view.clientWidth / 2, top: (y - VIEW.y) * scale - view.clientHeight / 2,
    behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  const show = (n: string) => {
    draft = n; map.drawPicker(svg, n);
    $('#picker-foot').innerHTML = `<div>${option(n)}</div><button type="button" class="go" id="use">從${esc(n)}出發</button>`;
    $('#use').onclick = () => { closeDialog(dialog); if (n !== state.origin) setOrigin(n); };
  };
  const results = () => {
    const key = find.value.trim(), found = key ? search(key) : [];
    $('#found').hidden = !key;
    $('#found').innerHTML = found.map(n => `<button type="button" data-name="${esc(n)}">${option(n)}</button>`).join('') || '<p class="note" role="status">找不到這個站名，試試別的寫法。</p>';
  };
  svg.setAttribute('viewBox', [VIEW.x, VIEW.y, VIEW.w, VIEW.h].join(' '));
  $('#zones').innerHTML = ZONES.map(([n], i) => `<button type="button" data-zone="${i}">${n}</button>`).join('');
  $('#zones').onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-zone]'); if (b) { find.value = ''; results(); const [, x, y] = ZONES[Number(b.dataset.zone)]; aim(x, y, true); } };
  $('#pick-open').onclick = () => { find.value = ''; results(); show(state.origin); dialog.classList.remove('leaving'); if (!dialog.open) dialog.showModal(); fit(); const s = map.at.get(draft)!; aim(s.x, s.y, false); };
  svg.addEventListener('click', e => { const s = stationAt(e, svg, 26); if (s) show(s.name); });
  find.addEventListener('input', results);
  find.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $<HTMLElement>('#found button')?.click(); } });
  $('#found').onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-name]'); if (b) { find.value = ''; results(); show(b.dataset.name!); const s = map.at.get(draft)!; aim(s.x, s.y, false); $('#use').focus(); } };
  all('[data-scale]').forEach(b => b.onclick = () => zoomAt(scale * Number(b.dataset.scale), view.clientWidth / 2, view.clientHeight / 2));
  // Two fingers zoom around their midpoint; one finger keeps the browser's own scrolling.
  let pinch: { distance: number; scale: number } | null = null;
  const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  view.addEventListener('touchstart', e => { pinch = e.touches.length === 2 ? { distance: spread(e.touches), scale } : null; }, { passive: true });
  view.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const r = view.getBoundingClientRect();
    zoomAt(pinch.scale * spread(e.touches) / pinch.distance, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top);
  }, { passive: false });
  view.addEventListener('touchend', () => { pinch = null; });
  view.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(scale * Math.exp(-e.deltaY / 200), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
}

// ---------- Start
async function start() {
  setTone();
  try { info = await load<StationInfo>('/data/station-info.json'); } catch (error) { console.error(error); return fail(start); }
  const wanted = query.get('from')?.toUpperCase();
  state.origin = names().find(n => info.stations[n].codes.includes(wanted ?? '')) ?? state.origin;
  map = createMap(info.stations);
  $('#controls').addEventListener('submit', e => e.preventDefault());
  const period = $<HTMLSelectElement>('#period');
  period.onchange = () => { state.period = period.value; run(); };
  showPeriod = wireSelect(period);
  all('[data-days]').forEach(b => b.onclick = () => { state.days = b.dataset.days as DayKind; run(); });
  all('[data-pref]').forEach(b => b.onclick = () => { state.preference = b.dataset.pref as PreferenceCategory; state.tab = 'fit'; run(); });
  all('[data-tab]').forEach(b => b.onclick = () => { state.tab = b.dataset.tab as 'fit' | 'all'; state.selected = 0; if (result) render(); });
  all('dialog [data-close]').forEach(b => b.onclick = () => closeDialog(b.closest('dialog')!));
  softEscape($<HTMLDialogElement>('#picker'));
  const stations = stationSearch(info);
  wireStationField(stations, () => state.origin, setOrigin); wireMap(); wirePicker(stations);
  fill();
  drawMap();
  await run();
}
start();
