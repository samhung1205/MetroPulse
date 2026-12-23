import { TOTAL, odFile, openedOf, ranksOf, recommendTotal, tripLabel, type OdData, type StationInfo, type TotalData } from '../home/engine';
import { HOME_DAYS, HOME_PERIODS, HOME_PREFERENCES } from '../home/page';
import { $, esc, load, pageLinks, readContext, wireNav } from '../home/shared';
import { MIN_PREFERENCE } from '../lib/trial';
import { X, dayOf, describeDay, ridge, type Day } from '../lib/heat';

const name = document.body.dataset.station!, n = esc(name);
const query = new URLSearchParams(location.search), context = readContext(query), { days, period, preference } = context;
const dayName = HOME_DAYS.find(d => d[0] === days)![1], when = dayName + HOME_PERIODS.find(p => p[0] === period)![1];
let draw = () => {};

/** 山稜的高度依這一站自己的最高和最低縮放，不能拿來比不同的站。標題下方留空，山稜不壓到字。 */
function hero(day: Day) {
  const sky = $('#sky'), svg = $<SVGSVGElement>('#ridge'), ranks = $('#ranks');
  ranks.innerHTML = day.rank.map((r, i) => `<li style="left:${X[i] / 10}%"><b>${r}</b><span>${HOME_PERIODS[i][1]}<i>名次</i></span></li>`).join('');
  ranks.hidden = false;
  draw = () => {
    const h = sky.clientHeight, floor = h - ranks.offsetHeight, low = Math.min(...day.heat);
    const title = $('#title').getBoundingClientRect().bottom - sky.getBoundingClientRect().top + 14;
    const left = Math.max(...day.heat.slice(0, 4), (day.heat[3] + day.heat[4]) / 2) - low, all = Math.max(...day.heat) - low;
    const unit = Math.min(sky.clientWidth < 640 ? 105 : 172, (floor - title) / Math.max(left, .01), (floor - 16) / Math.max(all, .01));
    const { line, fill } = ridge(day.heat, v => floor - (v - low) * unit, h);
    svg.setAttribute('viewBox', `0 0 1000 ${h}`);
    svg.innerHTML = `<path d="${fill}" fill="#8a4350"/><path d="${line}" fill="none" stroke="#fff" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
  };
  draw();
}

async function start() {
  const parts = ['#sky', '#picks', '#popular'], busy = (on: boolean) => parts.forEach(id => $(id).setAttribute('aria-busy', String(on)));
  busy(true);
  let info: StationInfo, total: TotalData, od: OdData;
  try {
    [info, total, od] = await Promise.all([load<StationInfo>('/data/station-info.json'), load<TotalData>(TOTAL), load<OdData>(odFile(name))]);
  } catch (error) {
    console.error(error);
    $('#fail').hidden = false; $('.columns').classList.add('partial'); $('#say').textContent = '';
    parts.slice(1).forEach(id => { $(id).parentElement!.hidden = true; });
    busy(false);
    $<HTMLButtonElement>('#fail button').onclick = start;
    return;
  }
  $('#fail').hidden = true; $('.columns').classList.remove('partial');
  parts.slice(1).forEach(id => { $(id).parentElement!.hidden = false; });
  const from = Object.keys(info.stations).find(s => info.stations[s].codes.includes(query.get('from')?.toUpperCase() ?? ''));
  const links = pageLinks(info, { ...context, station: name, from }), own = pageLinks(info, { ...context, station: name, from: name });
  const day = dayOf(ranksOf(total, days), name), opened = openedOf(total, name);
  const result = recommendTotal({ total, od, kind: days, info, origin: name, period, preference });
  wireNav(links);

  $('#sky').classList.toggle('none', !day);
  if (day) hero(day);
  $('#say').textContent = day ? `${dayName}${describeDay(day)}` : '資料不足';
  $('#scale').textContent = day ? '熱門度是和這一站自己的平均比，名次是和全路網比。' : opened ? `這一站在 ${opened.date.replace(/(\d+)-0?(\d+)-0?(\d+)/, '$1 年 $2 月 $3 日')}通車，累積的天數比其他站少，所以不一起排名。研究頁有它每個月的名次。`
    : '原始檔沒有這一站的到站紀錄，所以不顯示熱門度和名次。這不代表沒有人搭。';
  $('#actions').innerHTML = (result.available ? `<a class="go" href="${esc(links.start)}">從${n}出發，找下一站</a>` : '')
    + (day || opened ? `<a class="box" href="${esc(own.study)}">看${n}的數據</a>` : '')
    + (from ? `<a class="back" href="${esc(links.home)}&to=${info.stations[name].codes[0]}">回到從${esc(from)}出發的推薦</a>` : '');

  const wish = preference === 'all' ? '不限定想做什麼' : `想找${HOME_PREFERENCES.find(p => p[0] === preference)![1]}`, none = `<div class="lack"><b>資料不足</b><p>${when}沒有足夠的紀錄，看不出大家從${n}去哪。這不代表沒有人搭。</p></div>`;
  $('#picks').innerHTML = !result.available ? '<div class="lack"><b>資料不足</b><p>沒有出發紀錄就不推薦，也不用其他數字代替。</p></div>'
    : `<ol>${result.picks.map((p, i) => `<li><span class="rank">${i + 1}</span><span><a href="${esc(own.station(p.name))}">${esc(p.name)}</a><small>${esc(p.why || '特色尚未整理')}</small></span><span class="trip">${tripLabel(p.trip!)}</span></li>`).join('')}</ol>`
      + (result.eligible < 3 ? `<p class="note" id="few">從這裡出發，符合的站只有 ${result.eligible} 個。只列特色分數達 ${MIN_PREFERENCE} 的站。</p><p class="links"><a href="?${new URLSearchParams({ days, time_period: period, preference: 'all' })}">改看「不限」</a></p>` : '')
      + `<p class="note">${when}，${wish}</p>`;
  $('#popular').innerHTML = !result.popular.length ? none
    : `<ol>${result.popular.map(p => `<li><span><a href="${esc(own.station(p.name))}">${esc(p.name)}</a><b>${Math.round(p.perDay).toLocaleString('en-US')}</b></span><i aria-hidden="true" style="width:${(p.perDay / result.popular[0].perDay * 100).toFixed(1)}%"></i></li>`).join('')}</ol><p class="note">${when}，平均每天人次${opened ? `，通車後 ${opened.days[days]} 天` : ''}</p>`;
  busy(false);
}
let frame = 0;
addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => draw()); });
document.fonts.ready.then(() => draw());
start();
