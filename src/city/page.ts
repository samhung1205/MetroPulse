/** 城市的一天。只有靜態 HTML，資料由 /static/city.js 讀 /data/ 的靜態檔。 */
import { DAYS_NOTE, SPAN, footer, head, header } from '../home/page';

/** 四道山稜時的高度，加一站時由程式加高。 */
export const CITY_HEIGHT = 560;

export function renderCity(): string {
  return `${head('城市的一天｜順路', '從出發站到推薦的三站，看每一站在早上到晚上什麼時候最熱鬧。', 'city')}
<body class="page city">
${header('city')}
<div class="in intro">
  <h1>這趟去的地方，<br>什麼時候最熱鬧？</h1>
  <div><p id="trip">只畫你的出發站和推薦的三站。</p>
  <p class="note">山越高，代表那個時段比它自己的平均更熱門。越上面的站越早熱鬧，越下面越晚。</p></div>
</div>
<main id="main">
<div class="in fail" id="fail" role="alert" hidden><h2>資料沒有載入成功</h2><p class="note">你選的條件都還在。請檢查網路後再試。</p><button type="button" class="box">再試一次</button></div>
<div id="day" aria-busy="true">
<section class="ridges" id="section" aria-label="各站一天的熱門度" style="height:${CITY_HEIGHT}px">
  <div class="names" id="names" role="group" aria-label="選一站"></div>
  <div class="sky">
    <svg id="ridges" role="img" aria-label="出發站和推薦站六個時段的熱門度山稜圖，數字在下面的表格" preserveAspectRatio="none"></svg>
    <div id="tags"></div>
    <div class="ticks" id="ticks" aria-hidden="true">${[9, 12, 14, 17, 19].map(h => `<span style="left:${(h - 7) / 16 * 100}%">${h}<i>:00</i></span>`).join('')}</div>
  </div>
</section>
<section class="in chosen">
  <div aria-live="polite"><h2 id="sel"></h2><p id="say"></p><p class="links" id="go"></p></div>
  <div class="field station"><label for="from">加一站來比</label>
    <div class="control"><input id="from" role="combobox" aria-expanded="false" aria-controls="from-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="選一站" aria-describedby="from-help">
    <ul id="from-list" class="options" role="listbox" aria-label="車站" hidden></ul></div>
    <span class="sr" id="from-help">輸入中文、英文或站碼，用上下鍵選，按 Enter 確定。</span>
    <button type="button" class="box" id="drop" hidden>拿掉</button>
  </div>
</section>
<section class="in" aria-labelledby="tops-title">
  <h2 id="tops-title">全路網最熱門</h2>
  <p class="note" id="tops-note"></p>
  <div class="tops" id="tops"></div>
  <div id="numbers"></div>
</section>
</div>
</main>
${footer(`依 ${SPAN}的歷史旅運紀錄計算的 PageRank 熱門度和名次。${DAYS_NOTE}這不是即時人潮，也不代表車廂擁擠程度。`)}
</body>
</html>`;
}
