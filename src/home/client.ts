import type { PreferenceCategory } from '../lib/types';
import { MIN_PREFERENCE } from '../lib/trial';
import { TOTAL, chain, legsOf, odFile, openedOf, recommendTotal, routeBetween, tripLabel, tripsFrom, type DayKind, type HomeResult, type OdData, type Pick, type RouteLeg, type StationInfo, type TotalData } from './engine';
import { VIEW, createMap, lineColor, type MapState } from './map';
import { HOME_DAYS, HOME_PERIODS, HOME_PREFERENCES, SPAN, TONES, stationName } from './page';
import { reason } from './reason';
import { $, all, esc, load, pageLinks, readContext, stationSearch, wireNav } from './shared';
import { NOT_FOUND, closeDialog, softEscape, wireSelect, wireStationField } from './menus';

const NUMBERS = '零一兩三四五';
const compact = matchMedia('(max-width: 1019px)');

const query = new URLSearchParams(location.search);
const state = {
  origin: '台北車站',
  ...readContext(query),
  tab: (query.get('list') === 'all' ? 'all' : 'fit') as 'fit' | 'all',
  selected: 0,
  zoomed: false,
};
/** 打開時網址指定的站（站碼）和寫錯的出發站，用過就清掉。 */
let back = query.get('to')?.toUpperCase() ?? '', wrong = '';
let info: StationInfo, total: TotalData, map: ReturnType<typeof createMap>, result: HomeResult | null = null, asked = 0;
const names = () => Object.keys(info.stations);
const codeOf = (name: string) => info.stations[name].codes[0];
const periodName = () => HOME_PERIODS.find(p => p[0] === state.period)![1], dayName = () => HOME_DAYS.find(d => d[0] === state.days)![1];

/** 其他頁打開時帶著這次推薦的起站、時段和偏好。 */
const links = (station: string) => pageLinks(info, { station, from: state.origin, days: state.days, period: state.period, preference: state.preference });

/** 網址記得條件、看哪一種名單和選了哪一站，離開再回來才會停在原本的地方。第一站不寫。 */
function save(name = state.selected ? shown()[state.selected] : '') {
  const { origin, days, period, preference, tab } = state;
  history.replaceState(null, '', '?' + new URLSearchParams({ from: codeOf(origin), days, time_period: period, preference, ...(tab === 'all' ? { list: 'all' } : {}), ...(back ? { to: back } : name ? { to: codeOf(name) } : {}) }));
}

// ---------- One query
async function run() {
  if (result) back = '';
  const ticket = ++asked, { origin, days, period, preference } = state;
  const box = $('#results');
  box.setAttribute('aria-busy', 'true');           // the previous answer stays, dimmed
  $('#more').setAttribute('aria-busy', 'true');
  wireNav(links(origin)); save('');
  try {
    const [data, od] = await Promise.all([load<TotalData>(TOTAL), load<OdData>(odFile(origin))]);
    if (ticket !== asked) return;
    total = data;
    result = recommendTotal({ total, od, kind: days, info, origin, period, preference });
    state.selected = Math.max(0, shown().findIndex(n => info.stations[n].codes.includes(back)));
    back = '';
    save(); render();
  } catch (error) {
    if (ticket !== asked) return;
    console.error(error);
    fail(run);
  }
}
function fail(retry: () => void) {
  result = null;
  if (map) drawMap();
  $('#more').hidden = true;
  $('#results').setAttribute('aria-busy', 'false');
  $('#results').innerHTML = '<h2>推薦沒有載入成功</h2><p class="note">你選的條件都還在。請檢查網路後再試。</p><button type="button" class="box" id="retry">再試一次</button>';
  $('#retry').onclick = () => { $('#results').setAttribute('aria-busy', 'true'); retry(); };
}

function setTone() { document.body.dataset.tone = TONES[state.period]; }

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
  $('#prefs').hidden = state.tab === 'all';       // the real trips have nothing to do with what you feel like
  fill();
  setTone();
  drawMap(); renderList(); renderDetails();
  for (const id of ['#results', '#more']) $(id).setAttribute('aria-busy', 'false');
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
    ? result!.picks.map(p => ({ name: p.name, sub: p.why || '這一站的特色還沒有整理', side: tripLabel(p.trip!).replace(/ (\d+) /g, '\u00a0$1\u00a0') }))
    : result!.popular.map(p => ({ name: p.name, sub: result!.picks.some(x => x.name === p.name) ? '也適合你' : '', side: Math.round(p.perDay).toLocaleString('en-US') + ' 人次' }));
  box.dataset.tab = state.tab;
  // 上面的「適合你／大家都去」就是清單的標題，只有不足三站時才把標題寫出來。
  box.innerHTML = `<h2${few ? '' : ' class="sr"'}>${fit ? (rows.length ? `推薦你去這${NUMBERS[rows.length]}站` : '沒有符合的站') : `從${esc(state.origin)}出發，最多人去`}</h2>`
    + (wrong ? `<p class="note" id="wrong">網址裡的站碼「${esc(wrong)}」不存在，改用${esc(state.origin)}。</p>` : '')
    + (fit ? '' : `<p class="note">${dayName()}${periodName()}平均每天的人次，不分想做什麼。</p>`)
    + (opened ? `<p class="note" id="opened">${esc(state.origin)}在 ${opened.date.replace(/(\d+)-0?(\d+)-0?(\d+)/, '$1 年 $2 月 $3 日')}通車，只用通車後的 ${opened.days[state.days]} 天${dayName()}計算。</p>` : '')
    + (few ? `<p class="note" id="few">從這裡出發，符合的站只有 ${count} 個。只列特色分數達 ${MIN_PREFERENCE} 的站，不拿其他站湊數。</p><button type="button" class="box" id="widen">改看「不限」</button>` : '')
    + '<ol>' + rows.map((r, i) => `<li><button type="button" data-row="${i}" aria-pressed="${i === state.selected}"><span class="rank">${i + 1}</span><span class="name">${esc(r.name)}</span><span class="side">${esc(r.side)}</span><span class="sub">${esc(r.sub)}</span></button></li>`).join('') + '</ol>';
  const buttons = [...box.querySelectorAll<HTMLElement>('[data-row]')];
  buttons.forEach(b => b.onclick = () => {
    state.selected = Number(b.dataset.row);
    buttons.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    save(); renderWay(); drawMap(); renderDetails();
  });
  renderWay();
  if (few) $('#widen').onclick = () => { state.preference = 'all'; run(); };
}

// ---------- The chosen row opens in place: which line, where to change, and what to do next
function renderWay() {
  document.querySelector('.way')?.remove();
  const row = document.querySelector(`[data-row="${state.selected}"]`), name = shown()[state.selected];
  if (!row || !name) return;
  const legs = legsOf(routeBetween(codeOf(state.origin), codeOf(name)));
  // 色線從路段接到站的圓點。站外步行畫虛線，旁邊的站在那一側不接色線。
  const side = (leg: RouteLeg | undefined, way: string) => leg && !leg.walk ? { style: `--${way}:${lineColor(leg.from)};`, off: '' } : { style: '', off: ' no-' + way };
  const stop = (n: string, kind: string, i: number, note = '') => { const a = side(legs[i - 1], 'in'), b = side(legs[i], 'out'); return `<li class="stop ${kind}${a.off}${b.off}" style="${a.style}${b.style}"><b>${esc(n)}</b>${note && `<span>${note}</span>`}</li>`; };
  const steps = legs.map((leg, i) => (i ? stop(map.nameOf(leg.from), 'change', i, leg.walk || legs[i - 1].walk ? '' : leg.outside ? '出站轉乘' : '轉乘') : '')
    + `<li class="leg${leg.walk ? ' walk' : ''}" style="--line:${lineColor(leg.from)}"><span>${leg.name}</span>${leg.walk ? '' : `<span>${leg.stations} 站</span>`}</li>`).join('');
  row.insertAdjacentHTML('afterend', `<div class="way"><ol class="route${legs.length > 2 ? ' long' : ''}" aria-label="從${esc(state.origin)}到${esc(name)}的走法">${stop(state.origin, 'from', 0)}${steps}${stop(name, 'to', legs.length)}</ol>
    <p class="links"><a href="${esc(links(name).station())}">車站介紹<span class="sr">：${esc(name)}</span></a>${state.tab === 'fit' ? '<a href="#why-title">為什麼推薦</a>' : ''}<button type="button" class="see-map" aria-haspopup="dialog">看路線圖</button></p></div>`);
  $('.see-map').onclick = () => openMap(true);
}

// ---------- Why: one sentence, then the facts behind it. The calculation itself is on the research page.
const heatText = (p: Pick) => {
  const raw = p.score_breakdown.popularity.raw;
  const when = dayName() + periodName();
  if (raw === null) return `${when}的熱度資料不足`;
  const d = Math.round((raw - 1) * 100);
  return d >= 5 ? `${when}的熱度比這站六個時段的平均高 ${d}%` : d <= -5 ? `${when}比這站六個時段的平均清靜 ${-d}%` : `${when}的熱度和這站六個時段的平均差不多`;
};

function renderDetails() {
  const picks = result?.available ? result.picks : [], fit = state.tab === 'fit', name = shown()[state.selected];
  $('#more').hidden = !name;
  $('#chain-part').hidden = !fit;
  if (!name) return;
  const from = esc(state.origin), when = dayName() + periodName(), at = links(name);
  if (!fit) {
    const x = result!.popular[state.selected], also = picks.some(p => p.name === name);
    $('#why-title').innerHTML = `大家從${from}去<em>${esc(name)}</em>`;
    $('#why').innerHTML = `<p class="lead">${when}平均每天 ${Math.round(x.perDay).toLocaleString('en-US')} 人次。</p>
      <p>這是實際搭乘的人次，不看你想做什麼，也不影響推薦。${also ? '這一站也在「適合你」的名單裡。' : ''}</p>
      <p class="note">用 ${SPAN}、共 ${total.days[state.days]} 天${dayName()}的紀錄計算。</p>
      <p class="links"><a href="${esc(at.station())}">${esc(stationName(name))}的介紹</a></p>`;
    return;
  }
  const p = picks[state.selected], wish = HOME_PREFERENCES.find(x => x[0] === state.preference)![1];
  $('#why-title').innerHTML = `為什麼推薦<em>${esc(name)}</em>`;
  $('#why').innerHTML = `<p class="lead">${esc(reason(p, { origin: state.origin, when, preference: state.preference, wish }))}</p>
    <p>${p.why ? esc(p.why) + '。' : ''}${heatText(p)}。</p>
    <p class="note">用 ${SPAN}、共 ${total.days[state.days]} 天${dayName()}的紀錄計算。推薦用到 PageRank（從人流算出每一站有多重要），搭得越遠分數越低。</p>
    <p class="links"><a href="${esc(at.study)}#example">看這些數字怎麼來</a><a href="${esc(at.station())}">${esc(stationName(name))}的介紹</a></p>`;

  const trip = chain(state.origin, picks.map(x => x.name), codeOf);
  $('#chain-note').hidden = trip.legs.every((l, i) => l.to === picks[i].name);
  $('#chain-total').textContent = `共搭 ${trip.stations} 站 · 轉乘 ${trip.transfers} 次`;
  $('#chain').innerHTML = [state.origin, ...trip.legs.map(l => l.to)].map((n, i) =>
    `<li><b>${esc(n)}</b>${trip.legs[i] ? `<span>${trip.legs[i].label}</span>` : ''}</li>`).join('');
}

// ---------- Main map
function mapState(): MapState {
  const list = shown(), selected = list[state.selected] ?? null;
  return { origin: state.origin, hot: list, selected, color: state.tab === 'fit' ? '#8a4350' : '#17282c', route: selected ? routeBetween(codeOf(state.origin), codeOf(selected)) : [] };
}
const mapLabel = () => `捷運路線圖，從${state.origin}出發${shown().length ? '，' + shown().map((n, i) => `${i + 1} ${n}`).join('，') : ''}`;
function drawMap() {
  const svg = $<SVGSVGElement>('#map'), view = $('#map-view');
  if (!view.clientWidth) return;                  // phones have no map on the page, only the full-screen one
  const crop = compact.matches ? { width: view.clientWidth, height: view.clientHeight } : null;
  map.draw(svg, mapState(), crop, state.zoomed);
  svg.setAttribute('aria-label', mapLabel());
  svg.classList.toggle('zoomed', !crop && state.zoomed);
}
function setOrigin(name: string) { wrong = ''; state.origin = name; $<HTMLInputElement>('#from').value = name; run(); }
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

// ---------- Full-screen map for phones: see the way, or drag, pinch, jump or search, then confirm a new origin
let openMap = (_look: boolean) => {};
const ZONES: [string, number, number][] = [['市中心', 610, 430], ['北投淡水', 390, 90], ['內湖南港', 960, 330], ['板橋土城', 250, 430], ['新店中和', 590, 650], ['三重新莊', 260, 300]];
function wirePicker({ search, option }: ReturnType<typeof stationSearch>) {
  const dialog = $<HTMLDialogElement>('#picker'), view = $('#picker-map'), svg = $<SVGSVGElement>('#big'), find = $<HTMLInputElement>('#find');
  let draft = state.origin, scale = 1.36;
  const fit = () => { svg.style.width = VIEW.w * scale + 'px'; svg.style.height = VIEW.h * scale + 'px'; };
  const zoomAt = (next: number, cx: number, cy: number) => {
    const old = scale; scale = Math.min(3.4, Math.max(.6, next));
    const x = (view.scrollLeft + cx) / old, y = (view.scrollTop + cy) / old;
    fit(); view.scrollTo(x * scale - cx, y * scale - cy);
  };
  const aim = (x: number, y: number, smooth: boolean) => view.scrollTo({ left: (x - VIEW.x) * scale - view.clientWidth / 2, top: (y - VIEW.y) * scale - view.clientHeight / 2,
    behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  const show = (n: string) => {
    draft = n; map.drawPicker(svg, n);
    svg.setAttribute('aria-label', '捷運路線圖，點一站選為出發站');
    $('#picker-title').textContent = '從哪一站出發？';
    $('#picker-foot').innerHTML = `<div>${option(n)}</div><button type="button" class="go" id="use">從${esc(n)}出發</button>`;
    $('#use').onclick = () => { closeDialog(dialog); if (n !== state.origin) setOrigin(n); };
  };
  const results = () => {
    const key = find.value.trim(), found = key ? search(key) : [];
    $('#found').hidden = !key;
    $('#found').innerHTML = found.map(n => `<button type="button" data-name="${esc(n)}">${option(n)}</button>`).join('') || `<p class="note" role="status">${NOT_FOUND}</p>`;
  };
  svg.setAttribute('viewBox', [VIEW.x, VIEW.y, VIEW.w, VIEW.h].join(' '));
  $('#zones').innerHTML = ZONES.map(([n], i) => `<button type="button" data-zone="${i}">${n}</button>`).join('');
  $('#zones').onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-zone]'); if (b) { find.value = ''; results(); const [, x, y] = ZONES[Number(b.dataset.zone)]; aim(x, y, true); } };
  /** 看這次的走法：起站、推薦的站和加粗的路線。點任何一站就回到選站。 */
  const look = (to: string) => {
    map.draw(svg, mapState(), null, true);
    svg.setAttribute('aria-label', mapLabel());
    $('#picker-title').textContent = `${state.origin}到${to}`;
    $('#picker-foot').innerHTML = `<p>${esc(tripLabel(tripsFrom(codeOf(state.origin)).get(codeOf(to))!))}</p><p class="note">點一站，就改從那裡出發。</p>`;
    // 起站和目的站的圓點和站名都要在畫面裡，也不能被右下角的縮放鈕蓋住。
    const boxes = [...svg.querySelectorAll<SVGTextElement>('text.hot')].filter(t => [state.origin, to].includes(t.textContent!)).map(t => t.getBBox())
      .concat([state.origin, to].map(n => map.at.get(n)!).map(s => new DOMRect(s.x - 20, s.y - 20, 40, 40)));
    const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y)), w = Math.max(...boxes.map(b => b.x + b.width)) - x, h = Math.max(...boxes.map(b => b.y + b.height)) - y;
    const zoomers = 110;
    scale = Math.min(1.1, Math.max(.6, Math.min(view.clientWidth / (w + 30), (view.clientHeight - zoomers) / (h + 30))));
    fit(); aim(x + w / 2, y + h / 2 + zoomers / 2 / scale, false);
  };
  openMap = way => {
    find.value = ''; results(); dialog.classList.remove('leaving');
    if (!dialog.open) dialog.showModal();
    const to = shown()[state.selected];
    if (way && to) return look(to);
    scale = 1.36; show(state.origin); fit();
    const s = map.at.get(draft)!; aim(s.x, s.y, false);
  };
  $('#pick-open').onclick = () => openMap(false);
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
  const found = names().find(n => info.stations[n].codes.includes(wanted ?? ''));
  if (found) state.origin = found; else if (wanted) wrong = wanted.slice(0, 8);
  map = createMap(info.stations);
  $('#controls').addEventListener('submit', e => e.preventDefault());
  const period = $<HTMLSelectElement>('#period');
  period.onchange = () => { state.period = period.value; run(); };
  showPeriod = wireSelect(period);
  all('[data-days]').forEach(b => b.onclick = () => { state.days = b.dataset.days as DayKind; run(); });
  all('[data-pref]').forEach(b => b.onclick = () => { state.preference = b.dataset.pref as PreferenceCategory; run(); });
  all('[data-tab]').forEach(b => b.onclick = () => { state.tab = b.dataset.tab as 'fit' | 'all'; state.selected = 0; if (result) { save(); render(); } });
  all('dialog [data-close]').forEach(b => b.onclick = () => closeDialog(b.closest('dialog')!));
  softEscape($<HTMLDialogElement>('#picker'));
  const stations = stationSearch(info);
  wireStationField(stations, () => state.origin, setOrigin, () => openMap(false)); wireMap(); wirePicker(stations);
  fill();
  drawMap();
  await run();
}
start();
