/** 城市的一天。只有靜態 HTML，資料由 /static/city.js 讀 /data/ 的靜態檔。 */
import { footer, head, header } from '../home/page';
import { words, type Lang } from '../home/words';
import { city } from './words';

/** 四道山稜時的高度，加一站時由程式加高。 */
export const CITY_HEIGHT = 560;

export function renderCity(lang: Lang = 'zh'): string {
  const t = words[lang], x = city[lang], pair = { zh: '/city', en: '/en/city' };
  return `${head(t.title(x.name), x.description, 'city', '', lang, pair)}
<body class="page city">
${header('city', lang, lang === 'zh' ? pair.en : pair.zh)}
<div class="in intro">
  <h1>${x.h1}</h1>
  <div><p id="trip">${x.lead}</p>
  <p class="note">${x.how}</p></div>
</div>
<main id="main">
<div class="in fail" id="fail" role="alert" hidden><h2>${x.failed}</h2><p class="note">${x.failedNote}</p><button type="button" class="box">${t.retry}</button></div>
<div id="day" aria-busy="true">
<section class="ridges" id="section" aria-label="${x.chart}" style="height:${CITY_HEIGHT}px">
  <div class="names" id="names" role="group" aria-label="${x.choose}"></div>
  <div class="sky">
    <svg id="ridges" role="img" aria-label="${x.ridges}" preserveAspectRatio="none"></svg>
    <div id="tags"></div>
    <div class="ticks" id="ticks" aria-hidden="true">${[9, 12, 14, 17, 19].map(h => `<span style="left:${(h - 7) / 16 * 100}%">${h}<i>:00</i></span>`).join('')}</div>
  </div>
</section>
<section class="in chosen">
  <div aria-live="polite"><h2 id="sel"></h2><p id="say"></p><p class="links" id="go"></p></div>
  <div class="field station"><label for="from">${x.add}</label>
    <div class="control"><input id="from" role="combobox" aria-expanded="false" aria-controls="from-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="${x.choose}" aria-describedby="from-help">
    <ul id="from-list" class="options" role="listbox" aria-label="${x.stations}" hidden></ul></div>
    <span class="sr" id="from-help">${x.help}</span>
    <button type="button" class="box" id="drop" hidden>${x.drop}</button>
  </div>
</section>
<section class="in" aria-labelledby="tops-title">
  <h2 id="tops-title">${x.tops}</h2>
  <p class="note" id="tops-note"></p>
  <div class="tops" id="tops"></div>
  <div id="numbers"></div>
</section>
</div>
</main>
${footer(x.foot(t.span, t.daysNote), lang)}
</body>
</html>`;
}
