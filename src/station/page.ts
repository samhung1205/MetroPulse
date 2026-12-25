/** 站點頁。每個站碼一個靜態 HTML，站名和特色直接寫在裡面，人流由 /static/station.js 讀 /data/ 的靜態檔。 */
import data from '../../public/data/station-info.json';
import type { StationInfo } from '../home/engine';
import { lineColor } from '../home/map';
import en from '../data/features-en.json';
import { escapeHtml as esc, footer, head, header } from '../home/page';
import { words, type Lang } from '../home/words';
import { about } from './words';

const stations = data.stations as unknown as StationInfo['stations'];
export const STATION_CODES = Object.values(stations).flatMap(s => s.codes);
const ORDER = ['attraction', 'food', 'shopping', 'family', 'nightlife'];

/** 沒有這個站碼時回傳 null。 */
export function renderStation(code: string, lang: Lang = 'zh'): string | null {
  const found = Object.entries(stations).find(([, s]) => s.codes.includes(code));
  if (!found) return null;
  const [name, s] = found, t = words[lang], x = about[lang], shown = lang === 'en' ? s.en : name, n = esc(shown), kind = (k: string) => t.preferences.find(p => p[0] === k)![1];
  const features = ORDER.filter(k => s.features?.[k][1]), none = ORDER.filter(k => !features.includes(k));
  // 特色是網站原有的文字，原文照放；英文是逐句翻譯，少一句就停。
  const said = (text: string) => lang === 'en' ? (en as Record<string, string>)[text] ?? (() => { throw new Error('no English for ' + text); })() : text;
  const todo = (features.length ? `<dl>${features.map(k => `<div><dt>${kind(k)}</dt><dd>${esc(said(s.features![k][1]))}</dd></div>`).join('')}</dl>` : '')
    + (none.length ? `<p class="${features.length ? 'note' : 'empty'}">${x.none(features.length ? none.map(kind) : [])}</p>` : '')
    + `<p class="note">${s.checked ? x.fromWeb : x.byHand}</p>`;
  const title = esc(t.station(shown));
  // 站名放大到剛好放得下。英文可以在空格換行，所以看最長的字，每個字母大約半個字寬。
  const size = lang === 'en' ? Math.max(4, Math.max(...shown.split(/[ /]/).map(w => w.length)) * .54).toFixed(2) : [...name].length;
  return `${head(t.title(title), x.description(title), 'station', `${t.root}/station/${s.codes[0]}`, lang, { zh: `/station/${s.codes[0]}`, en: `/en/station/${s.codes[0]}` })}
<body class="page station-page" data-station="${esc(name)}">
${header(undefined, lang, `${lang === 'en' ? '' : '/en'}/station/${code}`)}
<main id="main">
<section class="sky" id="sky" aria-busy="true">
  <svg id="ridge" role="img" aria-label="${x.ridge(n)}" preserveAspectRatio="none"></svg>
  <div class="in"><div class="title" id="title" style="--n:${size}"><h1>${n.replaceAll('/', '/<wbr>')}</h1><p class="en" lang="${lang === 'en' ? 'zh-Hant-TW' : 'en'}">${esc(lang === 'en' ? name : s.en)}</p><p class="codes">${s.codes.map(c => `<span class="code" style="background:${lineColor(c)}" data-line="${c.replace(/\d.*/, '')}">${c}</span>`).join('')}</p></div></div>
  <ol class="ranks" id="ranks" aria-label="${x.ranks}" hidden></ol>
</section>
<div class="in fail" id="fail" role="alert" hidden><h2>${x.failed}</h2><p class="note">${x.failedNote}</p><button type="button" class="box">${t.retry}</button></div>
<div class="in">
  <div class="say"><div><p id="say" aria-live="polite">${x.loading}</p><p class="note" id="scale"></p></div><p class="actions" id="actions"></p></div>
  <div class="columns">
    <section aria-labelledby="todo"><h2 id="todo">${x.todo(n)}</h2>${todo}</section>
    <section aria-labelledby="next"><h2 id="next">${x.next}</h2><div id="picks" aria-busy="true"></div></section>
    <section aria-labelledby="where"><h2 id="where">${x.where(n)}</h2><div id="popular" aria-busy="true"></div></section>
  </div>
</div>
</main>
${footer(x.foot(t.span, t.daysNote), lang)}
</body>
</html>`;
}
