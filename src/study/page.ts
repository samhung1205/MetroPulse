/** 研究頁。只有靜態 HTML，資料由 /static/study.js 讀 /data/ 的靜態檔。 */
import index from '../data/study-index.json';
import { HOME_PERIODS, footer, head, header } from '../home/page';
import { TRIAL_WEIGHTS } from '../lib/trial';

export const RANGES = index.ranges as { id: string; type: 'year' | 'holiday'; label: string; start: string; end: string; days: number }[];
export const MONTHS = index.months;
export const EVENTS = index.events;
export const monthLabel = (m: string) => `${m.slice(0, 4)} 年 ${Number(m.slice(4))} 月`;
export const rangeLabel = (id: string) => /^\d{6}$/.test(id) ? monthLabel(id) : RANGES.find(r => r.id === id)!.label.replace(/^(\d{4})年/, '$1 年');

const latest = MONTHS.at(-1)!, first = MONTHS[0];
const hours = (h: string) => h.split('–').map(t => Number(t.slice(0, 2))).join('–');
const group = (label: string, ids: string[]) => `<optgroup label="${label}">${ids.map(id => `<option value="${id}"${id === latest ? ' selected' : ''}>${rangeLabel(id)}</option>`).join('')}</optgroup>`;
const years = [...new Set(MONTHS.map(m => m.slice(0, 4)))].reverse();
const newest = <T extends { start: string }>(list: T[]) => [...list].sort((a, b) => b.start.localeCompare(a.start));

/** 開場的發現由最新月份的前三名產生。換月份後句子不成立時，改用不含站名的說法。 */
export function opening(leaders: Record<string, string[]>): string {
  const lists = Object.values(leaders), top = lists[0][0], early = leaders.morning_peak.slice(1), late = leaders.night.slice(1);
  if (lists.some(l => l[0] !== top) || early.some(n => late.includes(n))) return '按一下時段，看哪些站變大，哪些站縮小。';
  return `${top}一直是第一。早上緊跟在後的是${early.join('和')}，晚上換成${late.join('和')}。`;
}

const WEIGHTS: [string, string, number, string][] = [
  ['符合你想做的事', '車站的景點、美食、購物等特色，由人工整理', TRIAL_WEIGHTS.w3, 'c0'],
  ['這時段的熱度', '來自 PageRank：這個時段的數值，除以這一站六個時段的平均', TRIAL_WEIGHTS.w1, 'c1'],
  ['從這站常去', '從你這站去的人次比例，除以那一站的 PageRank', TRIAL_WEIGHTS.w2, 'c2'],
  ['旅行成本', '搭越多站、轉乘越多次，扣越多分', -TRIAL_WEIGHTS.w4, 'c3'],
];

export function renderStudy(): string {
  const span = `${monthLabel(first)}到 ${monthLabel(latest)}`;
  return `${head('研究：早晚像兩座城市｜順路', '用北捷歷史人流的 PageRank，看台北捷運每一站在各時段、月份和連假的重要性。', 'study')}
<body class="page study">
${header('study')}
<div class="in intro">
  <h1>同一張路線圖，<br>早晚像兩座城市</h1>
  <div><p>${opening(index.leaders)}</p><p class="note">${monthLabel(latest)}，名次依 PageRank 排列。</p></div>
</div>
<main id="main">
<div class="scope"><div class="in">
  <div class="periods" role="group" aria-label="時段">${HOME_PERIODS.map(([v, n, h]) => `<button type="button" data-period="${v}" aria-pressed="false"><b>${n}</b><span>${hours(h)}</span></button>`).join('')}</div>
  <div class="field range"><label for="range">資料期間</label><select id="range">
    ${years.map(y => group(y + ' 年各月', MONTHS.filter(m => m.startsWith(y)).reverse())).join('')}
    ${group('全年', newest(RANGES.filter(r => r.type === 'year')).map(r => r.id))}
    ${group('連假', newest(RANGES.filter(r => r.type === 'holiday')).map(r => r.id))}
  </select></div>
</div></div>
<div class="in fail" id="range-fail" role="alert" hidden><h2>這段期間的資料沒有載入成功</h2><p class="note">你選的條件都還在。請檢查網路後再試。</p><button type="button" class="box">再試一次</button></div>

<section class="in network" id="network" aria-label="站點重要性" aria-busy="true">
  <div class="net">
    <p class="picked" id="picked" aria-live="polite"></p>
    <div class="net-view" id="net-view" tabindex="0" role="region" aria-label="路線圖，可左右捲動"><svg id="net" role="img" aria-label="路線圖，圓越大代表 PageRank 越高"></svg></div>
    <p class="keys"><span><svg aria-hidden="true" width="40" height="20"><circle cx="5" cy="10" r="4"/><circle cx="26" cy="10" r="10"/></svg>圓的面積代表 PageRank</span><span><svg aria-hidden="true" width="14" height="14"><circle cx="7" cy="7" r="5" class="none"/></svg>資料不足，不是 0</span><span id="days"></span><a href="#method">PageRank 是什麼？</a></p>
  </div>
  <div class="top">
    <h2 id="top-title"></h2>
    <ol id="top"></ol>
    <button type="button" class="box" id="more" aria-expanded="false" aria-controls="rest">看前 100 名</button>
  </div>
  <ol class="rest" id="rest" start="11" aria-label="第 11 到 100 名" hidden></ol>
</section>

<section class="in" aria-labelledby="long-title">
  <div class="split"><h2 id="long-title">一站看久一點</h2>
    <div class="field station"><label for="from">車站</label>
      <div class="control"><input id="from" role="combobox" aria-expanded="false" aria-controls="from-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" aria-describedby="from-help">
      <ul id="from-list" class="options" role="listbox" aria-label="車站" hidden></ul></div>
      <span class="sr" id="from-help">輸入中文、英文或站碼，用上下鍵選，按 Enter 確定。</span>
    </div>
  </div>
  <div class="fail" id="station-fail" role="alert" hidden><h3>這一站的資料沒有載入成功</h3><p class="note">你選的條件都還在。請檢查網路後再試。</p><button type="button" class="box">再試一次</button></div>
  <div class="pair" id="station" aria-busy="true">
    <div id="trend"></div>
    <div>
      <div class="split"><h3 id="holiday-title"></h3><div class="field event"><label for="event" class="sr">連假</label><select id="event">${EVENTS.map(e => `<option value="${e.key}">${e.name}</option>`).join('')}</select></div></div>
      <div id="holiday"></div>
    </div>
  </div>
</section>

<section class="line" aria-labelledby="compare-title"><div class="in pair" id="compare" aria-busy="true">
  <div>
    <h2 id="compare-title">直接看人次，不就好了？</h2>
    <div class="prefs days" id="kinds" role="group" aria-label="平日或假日"><button type="button" data-kind="weekday" aria-pressed="false">平日</button><button type="button" data-kind="weekend" aria-pressed="false">假日</button></div>
    <p id="compare-text" aria-live="polite"></p>
    <p>PageRank 除了看有多少人到站，還會看他們從哪一站來，所以有些站會比單看人次時高，有些低。相關係數越接近 1，兩者越像。兩個數字算法不同，有差距不代表 PageRank 比較準。</p>
    <div class="gaps" id="gaps"></div>
  </div>
  <div id="scatter"></div>
</div></section>

<section class="tint" id="method"><div class="in pair">
  <div>
    <h2>PageRank 怎麼算</h2>
    <p>想像一個人一直搭捷運。每次有 85% 的機會照實際人流選下一站，15% 的機會隨機跳到任何一站。走得夠久之後，他停在某一站的機率，就是那一站的 PageRank。</p>
    <p class="formula" role="img" aria-label="p i j 等於 0.85 乘以 e i j 除以 s i，加上 0.15 除以 n"><i>p<sub>ij</sub></i> = 0.85 × <i>e<sub>ij</sub></i> ÷ <i>s<sub>i</sub></i> + 0.15 ÷ <i>n</i></p>
    <p class="note"><i>e<sub>ij</sub></i> 是從 i 站到 j 站的人次，<i>s<sub>i</sub></i> 是從 i 站出發的總人次，<i>n</i> 是站數，共 119 站。</p>
  </div>
  <div>
    <h2>研究怎麼變成推薦</h2>
    <ul class="weights">${WEIGHTS.map(([n, d, w, c]) => `<li><div><b>${n}</b><span>${d}</span></div><div><strong>${w < 0 ? '−' : ''}${Math.round(Math.abs(w) * 100)}</strong><i class="${c}" aria-hidden="true" style="width:${(Math.abs(w) / TRIAL_WEIGHTS.w3 * 100).toFixed(1)}%"></i></div></li>`).join('')}</ul>
    <p class="note">數字是權重。四項先各自換算成 0 到 1，再乘上權重。權重還沒有用真實使用者驗證。</p>
  </div>
  <div class="wide" id="ppr">
    <h3>換成 Personalized PageRank 呢？</h3>
    <p>「從這站常去」也可以用 Personalized PageRank 算：跳走的時候不是隨機到任何一站，而是回到你的起站。我們用 2026 年 8 月試了 4,248 次查詢，只換這一項。繼續搭的機率設成 85%、70%、50% 時，三站名單和現在不同的比例是 41.3%、27.4%、18.5%。</p>
    <p>名單不同，不代表哪一種比較好。我們沒有使用者資料可以判斷，所以先維持現在的算法。</p>
  </div>
  <details class="calc" id="example"><summary>拿一次推薦算給你看</summary>
    <div class="fail" id="example-fail" role="alert" hidden><p>這次推薦的資料沒有載入成功。請檢查網路後再試。</p><button type="button" class="box">再試一次</button></div>
    <div id="example-body" aria-live="polite" aria-busy="false"></div>
  </details>
</div></section>
</main>
${footer(`資料是 ${span}的台北捷運起訖站人次，只算早上 7 點到晚上 11 點。這是歷史紀錄，不是即時人潮，也不代表車廂擁擠程度。`)}
</body>
</html>`;
}
