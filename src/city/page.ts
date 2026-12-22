/** 城市的一天。只有靜態 HTML，資料由 /static/city.js 讀 /data/ 的靜態檔。 */
import title from '../data/city-title.json';
import { HOME_MONTH_LABEL, footer, head, header } from '../home/page';

/** 固定畫的 11 站，由早熱排到晚熱，選自設計稿。第 12 站由使用者換。 */
export const CITY_STATIONS = ['西湖', '台大醫院', '動物園', '台北101/世貿', '中山', '國父紀念館', '西門', '龍山寺', '劍潭', '海山', '迴龍'];
export const CITY_HEIGHT = 780;

interface Half { place: string; top: string[] }
/** 標題由當月資料產生，規則和資料見 scripts/export_city_title.mjs。 */
export const cityTitle = ({ morning, night }: { morning: Half; night: Half }) => morning.place === night.place
  ? `早上到晚上，<br>都熱在${night.place}` : `早上熱在${morning.place}，<br>晚上熱在${night.place}`;

export function renderCity(): string {
  return `${head('城市的一天｜順路', '台北捷運各站從早上到晚上的熱門度，用歷史人流的 PageRank 畫成山稜。', 'city')}
<body class="page city">
${header('city')}
<div class="in intro">
  <h1>${cityTitle(title)}</h1>
  <div><p>每一道山稜是一個站。山越高，代表那個時段比它自己的平均更熱門。點站名，看它的一天。</p>
  <p class="note">${HOME_MONTH_LABEL}，和自己的平均比，早上最熱門的是${title.morning.top.slice(0, 2).join('和')}，晚上是${title.night.top.slice(0, 2).join('和')}。</p></div>
</div>
<main id="main">
<div class="in fail" id="fail" role="alert" hidden><h2>資料沒有載入成功</h2><p class="note">你選的站還在。請檢查網路後再試。</p><button type="button" class="box">再試一次</button></div>
<div id="day" aria-busy="true">
<section class="ridges" aria-label="各站一天的熱門度" style="height:${CITY_HEIGHT}px">
  <div class="names" id="names" role="group" aria-label="選一站"></div>
  <div class="sky">
    <svg id="ridges" role="img" aria-label="各站六個時段的熱門度山稜圖，數字在下面的表格" viewBox="0 0 1000 ${CITY_HEIGHT}" preserveAspectRatio="none"></svg>
    <div id="tags"></div>
    <div class="ticks" id="ticks" aria-hidden="true">${[9, 12, 14, 17, 19].map(h => `<span style="left:${(h - 7) / 16 * 100}%">${h}<i>:00</i></span>`).join('')}</div>
  </div>
</section>
<section class="in chosen">
  <div aria-live="polite"><h2 id="sel"></h2><p id="say"></p><p class="links" id="go"></p></div>
  <div class="field station"><label for="from">換一站來比</label>
    <input id="from" role="combobox" aria-expanded="false" aria-controls="from-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" aria-describedby="from-help">
    <ul id="from-list" class="options" role="listbox" aria-label="車站" hidden></ul>
    <span class="sr" id="from-help">輸入中文、英文或站碼，用上下鍵選，按 Enter 確定。</span>
  </div>
</section>
<section class="in" aria-labelledby="tops-title">
  <h2 id="tops-title">大家都去</h2>
  <p class="note">${HOME_MONTH_LABEL}，每個時段 PageRank 最高的五站。</p>
  <div class="tops" id="tops"></div>
  <div id="numbers"></div>
</section>
</div>
</main>
${footer(`依 ${HOME_MONTH_LABEL}歷史旅運紀錄計算的 PageRank 熱門度和名次，平日假日合計。這不是即時人潮，也不代表車廂擁擠程度。`)}
</body>
</html>`;
}
