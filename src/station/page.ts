/** 站點頁。每個站碼一個靜態 HTML，站名和特色直接寫在裡面，人流由 /static/station.js 讀 /data/ 的靜態檔。 */
import data from '../../public/data/station-info.json';
import type { StationInfo } from '../home/engine';
import { lineColor } from '../home/map';
import { HOME_MONTH_LABEL, HOME_PREFERENCES, escapeHtml as esc, footer, head, header, stationName } from '../home/page';

const stations = data.stations as unknown as StationInfo['stations'];
export const STATION_CODES = Object.values(stations).flatMap(s => s.codes);
const ORDER = ['attraction', 'food', 'shopping', 'family', 'nightlife'];

/** 沒有這個站碼時回傳 null。 */
export function renderStation(code: string): string | null {
  const found = Object.entries(stations).find(([, s]) => s.codes.includes(code));
  if (!found) return null;
  const [name, s] = found, n = esc(name), features = ORDER.filter(k => s.features?.[k]);
  // 特色是網站原有的文字，原文照放。
  const todo = features.length
    ? `<dl>${features.map(k => `<div><dt>${HOME_PREFERENCES.find(p => p[0] === k)![1]}</dt><dd>${esc(s.features![k][1])}</dd></div>`).join('')}</dl><p class="note">由人工整理，還沒逐筆查證。</p>`
    : '<p class="empty">尚未整理</p>';
  return `${head(`${esc(stationName(name))}｜順路`, `${esc(stationName(name))}一天的熱門度、站點特色，以及大家從這裡去哪。`, 'station', `/station/${s.codes[0]}`)}
<body class="page station-page" data-station="${n}">
${header()}
<main id="main">
<section class="sky" id="sky" aria-busy="true">
  <svg id="ridge" role="img" aria-label="${n}一天的熱門度山稜圖，名次寫在下方" preserveAspectRatio="none"></svg>
  <div class="in"><div class="title" id="title" style="--n:${[...name].length}"><h1>${n}</h1><p class="en" lang="en">${esc(s.en)}</p><p class="codes">${s.codes.map(c => `<span class="code" style="background:${lineColor(c)}" data-line="${c.replace(/\d.*/, '')}">${c}</span>`).join('')}</p></div></div>
  <ol class="ranks" id="ranks" aria-label="六個時段的全路網名次" hidden></ol>
</section>
<div class="in fail" id="fail" role="alert" hidden><h2>人流資料沒有載入成功</h2><p class="note">你選的條件都還在。請檢查網路後再試。</p><button type="button" class="box">再試一次</button></div>
<div class="in">
  <div class="say"><div><p id="say" aria-live="polite">讀取 ${HOME_MONTH_LABEL}的旅運資料…</p><p class="note" id="scale"></p></div><p class="actions" id="actions"></p></div>
  <div class="columns">
    <section aria-labelledby="todo"><h2 id="todo">來${n}做什麼</h2>${todo}</section>
    <section aria-labelledby="next"><h2 id="next">下一站適合你</h2><div id="picks" aria-busy="true"></div></section>
    <section aria-labelledby="where"><h2 id="where">大家從${n}去哪</h2><div id="popular" aria-busy="true"></div></section>
  </div>
</div>
</main>
${footer(`依 ${HOME_MONTH_LABEL}歷史旅運紀錄計算，不是即時人潮。站數和轉乘依固定路網估算，不含候車和步行。`)}
</body>
</html>`;
}
