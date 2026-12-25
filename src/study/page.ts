/** 研究頁。只有靜態 HTML，資料由 /static/study.js 讀 /data/ 的靜態檔。 */
import info from '../../public/data/station-info.json';
import { escapeHtml as esc, footer, head, header } from '../home/page';
import { words, type Lang } from '../home/words';
import { TRIAL_WEIGHTS } from '../lib/trial';
import { EVENTS, LEADERS, MONTHS, RANGES, eventName, monthLabel, rangeLabel } from './ranges';
import { study } from './words';

export { EVENTS, MONTHS, RANGES, monthLabel, rangeLabel };
const names = info.stations as unknown as Record<string, { en: string }>;

const latest = MONTHS.at(-1)!;
const hours = (h: string) => h.split('–').map(t => Number(t.slice(0, 2))).join('–');
const group = (label: string, ids: string[], lang: Lang) => `<optgroup label="${label}">${ids.map(id => `<option value="${id}"${id === latest ? ' selected' : ''}>${rangeLabel(id, lang)}</option>`).join('')}</optgroup>`;
const years = [...new Set(MONTHS.map(m => m.slice(0, 4)))].reverse();
const newest = <T extends { start: string }>(list: T[]) => [...list].sort((a, b) => b.start.localeCompare(a.start));

/** 開場的發現由最新月份的前三名產生。換月份後句子不成立時，改用不含站名的說法。 */
export function opening(leaders: Record<string, string[]>, lang: Lang = 'zh'): string {
  const lists = Object.values(leaders), top = lists[0][0], early = leaders.morning_peak.slice(1), late = leaders.night.slice(1), label = (n: string) => lang === 'en' ? names[n].en : n;
  if (lists.some(l => l[0] !== top) || early.some(n => late.includes(n))) return study[lang].openingPlain;
  return study[lang].opening(label(top), early.map(label), late.map(label));
}

const WEIGHTS: [number, string][] = [[TRIAL_WEIGHTS.w3, 'c0'], [TRIAL_WEIGHTS.w1, 'c1'], [TRIAL_WEIGHTS.w2, 'c2'], [-TRIAL_WEIGHTS.w4, 'c3']];

export function renderStudy(lang: Lang = 'zh'): string {
  const t = words[lang], x = study[lang], pair = { zh: '/study', en: '/en/study' };
  return `${head(t.title(x.title), x.description, 'study', '', lang, pair)}
<body class="page study">
${header('study', lang, lang === 'zh' ? pair.en : pair.zh)}
<div class="in intro">
  <h1>${x.h1}</h1>
  <div><p>${opening(LEADERS, lang)}</p><p class="note">${x.order(latest)}</p></div>
</div>
<main id="main">
<div class="scope"><div class="in">
  <div class="periods" role="group" aria-label="${x.periods}">${t.periods.map(([v, n, h]) => `<button type="button" data-period="${v}" aria-pressed="false"><b>${n}</b><span>${hours(h)}</span></button>`).join('')}</div>
  <div class="field range"><label for="range">${x.range}</label><select id="range">
    ${years.map(y => group(x.months(y), MONTHS.filter(m => m.startsWith(y)).reverse(), lang)).join('')}
    ${group(x.years, newest(RANGES.filter(r => r.type === 'year')).map(r => r.id), lang)}
    ${group(x.holidays, newest(RANGES.filter(r => r.type === 'holiday')).map(r => r.id), lang)}
  </select></div>
</div></div>
<div class="in fail" id="range-fail" role="alert" hidden><h2>${x.rangeFailed}</h2><p class="note">${x.failedNote}</p><button type="button" class="box">${t.retry}</button></div>

<section class="in network" id="network" aria-label="${x.network}" aria-busy="true">
  <div class="net">
    <p class="picked" id="picked" aria-live="polite"></p>
    <div class="net-view" id="net-view" tabindex="0" role="region" aria-label="${x.mapRegion}"><svg id="net" role="img" aria-label="${x.map}"></svg></div>
    <p class="keys"><span><svg aria-hidden="true" width="40" height="20"><circle cx="5" cy="10" r="4"/><circle cx="26" cy="10" r="10"/></svg>${x.area}</span><span><svg aria-hidden="true" width="14" height="14"><circle cx="7" cy="7" r="5" class="none"/></svg>${x.noData}</span><span id="days"></span><a href="#method">${x.what}</a></p>
  </div>
  <div class="top">
    <h2 id="top-title"></h2>
    <ol id="top"></ol>
    <button type="button" class="box" id="more" aria-expanded="false" aria-controls="rest">${x.more}</button>
  </div>
  <ol class="rest" id="rest" start="11" aria-label="${x.rest}" hidden></ol>
</section>

<section class="in" aria-labelledby="long-title">
  <div class="split"><h2 id="long-title">${x.long}</h2>
    <div class="field station"><label for="from">${x.station}</label>
      <div class="control"><input id="from" role="combobox" aria-expanded="false" aria-controls="from-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" aria-describedby="from-help">
      <ul id="from-list" class="options" role="listbox" aria-label="${x.station}" hidden></ul></div>
      <span class="sr" id="from-help">${x.help}</span>
    </div>
  </div>
  <div class="fail" id="station-fail" role="alert" hidden><h3>${x.stationFailed}</h3><p class="note">${x.failedNote}</p><button type="button" class="box">${t.retry}</button></div>
  <div class="pair" id="station" aria-busy="true">
    <div id="trend"></div>
    <div>
      <div class="split"><h3 id="holiday-title"></h3><div class="field event"><label for="event" class="sr">${x.event}</label><select id="event">${EVENTS.map(e => `<option value="${e.key}">${eventName(e.key, lang)}</option>`).join('')}</select></div></div>
      <div id="holiday"></div>
    </div>
  </div>
</section>

<section class="line" aria-labelledby="compare-title"><div class="in pair" id="compare" aria-busy="true">
  <div>
    <h2 id="compare-title">${x.compare}</h2>
    <div class="prefs days" id="kinds" role="group" aria-label="${x.kinds}"><button type="button" data-kind="weekday" aria-pressed="false">${t.days[0][1]}</button><button type="button" data-kind="weekend" aria-pressed="false">${t.days[1][1]}</button></div>
    <p id="compare-text" aria-live="polite"></p>
    <p>${x.compareText}</p>
    <div class="gaps" id="gaps"></div>
  </div>
  <div id="scatter"></div>
</div></section>

<section class="tint" id="method"><div class="in pair">
  <div>
    <h2>${x.how}</h2>
    <p>${x.howText}</p>
    <p class="formula" role="img" aria-label="${x.formula}"><i>p<sub>ij</sub></i> = 0.85 × <i>e<sub>ij</sub></i> ÷ <i>s<sub>i</sub></i> + 0.15 ÷ <i>n</i></p>
    <p class="note">${x.formulaNote}</p>
  </div>
  <div>
    <h2>${x.into}</h2>
    <ul class="weights">${WEIGHTS.map(([w, c], i) => `<li><div><b>${x.weights[i][0]}</b><span>${x.weights[i][1]}</span></div><div><strong>${w < 0 ? '−' : ''}${Math.round(Math.abs(w) * 100)}</strong><i class="${c}" aria-hidden="true" style="width:${(Math.abs(w) / TRIAL_WEIGHTS.w3 * 100).toFixed(1)}%"></i></div></li>`).join('')}</ul>
    <p class="note">${x.intoNote}</p>
  </div>
  <div class="wide" id="ppr">
    <h3>${x.ppr}</h3>
${x.pprText.map(p => `    <p>${p}</p>\n`).join('')}  </div>
  <details class="calc" id="example"><summary>${x.example}</summary>
    <div class="fail" id="example-fail" role="alert" hidden><p>${x.exampleFailed}</p><button type="button" class="box">${t.retry}</button></div>
    <div id="example-body" aria-live="polite" aria-busy="false"></div>
  </details>
</div></section>
</main>
${footer(x.foot(t.span), lang)}
</body>
</html>`;
}
