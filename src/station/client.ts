import { TOTAL, odFile, openedOf, ranksOf, recommendTotal, type OdData, type StationInfo, type TotalData } from '../home/engine';
import { $, INFO, esc, labelOf, load, pageLinks, readContext, wireLang, wireNav } from '../home/shared';
import { LANG, t } from '../home/words';
import { about } from './words';
import { MIN_PREFERENCE } from '../lib/trial';
import { X, dayOf, describeDay, ridge, type Day } from '../lib/heat';

const name = document.body.dataset.station!, x = about[LANG];
const query = new URLSearchParams(location.search), context = readContext(query), { days, period, preference } = context;
const when = t.when(days, period);
let draw = () => {};

/** 山稜的高度依這一站自己的最高和最低縮放，不能拿來比不同的站。標題下方留空，山稜不壓到字。 */
function hero(day: Day) {
  const sky = $('#sky'), svg = $<SVGSVGElement>('#ridge'), ranks = $('#ranks');
  ranks.innerHTML = day.rank.map((r, i) => `<li style="left:${X[i] / 10}%"><b>${r}</b><span>${x.slim ? `<span class="wide">${t.periods[i][1]}</span><span class="slim">${t.periods[i][2].replace(/0?(\d+):00/g, '$1')}</span>` : t.periods[i][1]}<i>${x.rank}</i></span></li>`).join('');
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
    [info, total, od] = await Promise.all([load<StationInfo>(INFO), load<TotalData>(TOTAL), load<OdData>(odFile(name))]);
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
  const label = labelOf(info), shown = (s: string) => esc(label(s)), n = shown(name);
  const from = Object.keys(info.stations).find(s => info.stations[s].codes.includes(query.get('from')?.toUpperCase() ?? ''));
  const links = pageLinks(info, { ...context, station: name, from }), own = pageLinks(info, { ...context, station: name, from: name });
  const day = dayOf(ranksOf(total, days), name), opened = openedOf(total, name);
  const result = recommendTotal({ total, od, kind: days, info, origin: name, period, preference });
  wireNav(links); wireLang();

  $('#sky').classList.toggle('none', !day);
  if (day) hero(day);
  $('#say').textContent = day ? x.say(days, describeDay(day, LANG)) : x.lack;
  $('#scale').textContent = day ? x.scale : opened ? x.opened(t.date(opened.date)) : x.noArrivals;
  $('#actions').innerHTML = (result.available ? `<a class="go" href="${esc(links.start)}">${x.go(n)}</a>` : '')
    + (day || opened ? `<a class="box" href="${esc(own.study)}">${x.data(n)}</a>` : '')
    + (from ? `<a class="back" href="${esc(links.home)}&to=${info.stations[name].codes[0]}">${x.back(shown(from))}</a>` : '');

  const wish = preference === 'all' ? x.anything : x.wish(t.preferences.find(p => p[0] === preference)![1]), none = `<div class="lack"><b>${x.lack}</b><p>${x.noTrips(when, n)}</p></div>`;
  $('#picks').innerHTML = !result.available ? `<div class="lack"><b>${x.lack}</b><p>${x.noPicks}</p></div>`
    : `<ol>${result.picks.map((p, i) => `<li><span class="rank">${i + 1}</span><span><a href="${esc(own.station(p.name))}">${shown(p.name)}</a><small>${esc(p.why || x.noWhy)}</small></span><span class="trip">${t.trip(p.trip!)}</span></li>`).join('')}</ol>`
      + (result.eligible < 3 ? `<p class="note" id="few">${x.few(result.eligible, MIN_PREFERENCE)}</p><p class="links"><a href="?${new URLSearchParams({ days, time_period: period, preference: 'all' })}">${x.widen}</a></p>` : '')
      + `<p class="note">${x.asked(when, wish)}</p>`;
  $('#popular').innerHTML = !result.popular.length ? none
    : `<ol>${result.popular.map(p => `<li><span><a href="${esc(own.station(p.name))}">${shown(p.name)}</a><b>${Math.round(p.perDay).toLocaleString('en-US')}</b></span><i aria-hidden="true" style="width:${(p.perDay / result.popular[0].perDay * 100).toFixed(1)}%"></i></li>`).join('')}</ol><p class="note">${x.perDay(when, opened ? opened.days[days] : null)}</p>`;
  busy(false);
}
let frame = 0;
addEventListener('resize', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => draw()); });
document.fonts.ready.then(() => draw());
start();
