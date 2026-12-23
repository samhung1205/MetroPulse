/** 首頁（順路）。只有靜態 HTML，資料和計算都在瀏覽器：/static/home.js 讀 /data/ 的靜態檔。 */
import data from '../data/month.json';
import type { DayKind } from './engine';

/** 資料的第一個月和最新的月份。scripts/update_month.py 加入新月份時一起更新，test_home.mjs 會檢查。 */
export const FIRST_MONTH: string = data.first;
export const HOME_MONTH: string = data.month;
export const monthName = (m: string) => `${m.slice(0, 4)} 年 ${Number(m.slice(4))} 月`;
/** 推薦、站點頁和「城市的一天」都用這段期間的累積資料。 */
export const SPAN = `${monthName(FIRST_MONTH)}到 ${monthName(HOME_MONTH)}`;

/** 三種日子不重疊。連假是六個節日的三天以上連假，合在一起算。 */
export const HOME_DAYS: [DayKind, string][] = [['weekday', '平日'], ['weekend', '假日'], ['holiday', '連假']];
export const DAYS_NOTE = '連假是春節、和平紀念日、清明、端午、中秋和國慶的連續假期，合在一起算。假日是其他的週末和放假日。';

export const HOME_PERIODS: [string, string, string][] = [
  ['morning_peak', '早上', '07:00–09:00'], ['morning', '上午', '09:00–12:00'], ['noon', '中午', '12:00–14:00'],
  ['afternoon', '下午', '14:00–17:00'], ['evening_peak', '傍晚', '17:00–19:00'], ['night', '晚上', '19:00–23:00'],
];
/** 主圖的天色跟著時段換。 */
export const TONES: Record<string, string> = { morning_peak: 'day', morning: 'day', noon: 'day', afternoon: 'dusk', evening_peak: 'dusk', night: 'night' };
export const HOME_PREFERENCES: [string, string][] = [
  ['all', '不限'], ['attraction', '景點'], ['food', '美食'], ['shopping', '購物'], ['nightlife', '夜生活'], ['family', '親子'],
];

const cross = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20"><path d="M2 2 18 18M18 2 2 18" stroke="currentColor" stroke-width="2"/></svg>';
const PAGES: [string, string, string][] = [['home', '/', '推薦'], ['city', '/city', '城市的一天'], ['study', '/study', '研究']];
/** 連結的條件由各頁的程式補上，見 shared.ts 的 wireNav。 */
export const nav = (current?: string) => PAGES.map(([id, href, name]) => `<a href="${href}" data-page="${id}"${id === current ? ' aria-current="page"' : ''}>${name}</a>`).join('');
/**
 * 主選單。電腦和平板直接列在頁首；手機收進右上角，按了從頁首往下展開。
 * 用瀏覽器內建的 popover，不需要程式，推薦方法頁也能用。
 */
const bars = '<span class="lines" aria-hidden="true"><i></i><i></i><i></i></span>';
export const menu = (current?: string, kind = '') => `<button type="button" class="menu-open" popovertarget="menu" aria-label="選單">${bars}</button>
  <div class="nav" id="menu" popover>
    <div class="nav-box">
      <div class="nav-head"><b>順路</b><button type="button" class="menu-open" popovertarget="menu" popovertargetaction="hide" aria-label="關閉選單">${bars}</button></div>
      <nav${kind} aria-label="主選單">${nav(current)}<a class="more" href="/method"${current === 'method' ? ' aria-current="page"' : ''}>推薦方法</a></nav>
    </div>
    <button type="button" class="shade" popovertarget="menu" popovertargetaction="hide" tabindex="-1" aria-hidden="true"></button>
  </div>
  <script>addEventListener('pageshow',e=>{if(e.persisted)document.getElementById('menu').hidePopover?.()})</script>`;
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const stationName = (name: string) => name.endsWith('站') ? name : name + '站';
/** 例如「晚上 19 到 23 點」。 */
export const hoursLabel = ([, name, hours]: [string, string, string]) => `${name} ${hours.split('–').map(t => Number(t.slice(0, 2))).join(' 到 ')} 點`;

/** 分享連結時的預覽要用完整網址。 */
const SITE = 'https://metro-go.pages.dev';
/** 分頁和手機主畫面的圖示，以及分享連結時的標題和圖。圖檔由 scripts/draw_icons.py 產生。 */
const icons = `<link rel="icon" href="/static/icons/icon.svg" type="image/svg+xml">
<link rel="icon" href="/static/icons/icon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/static/icons/icon-180.png">`;
/** 換頁時淡入淡出。要寫在頁面裡，放在樣式檔時瀏覽器來不及讀到。 */
const fade = '<style>@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>';
const identity = (title: string, description: string) => `${icons}
${fade}
<meta property="og:type" content="website">
<meta property="og:site_name" content="順路">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${SITE}/static/icons/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`;

// ---------- Frame shared by the research, station and city pages
export const head = (title: string, description: string, script: string, canonical = '') => `<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">${canonical ? `\n<link rel="canonical" href="${canonical}">` : ''}
${identity(title, description)}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,500;0,600;1,600&family=Noto+Serif+TC:wght@400;600&display=swap">
<link rel="stylesheet" href="/static/home.css">
<link rel="stylesheet" href="/static/pages.css">${script === 'study' ? '\n<link rel="stylesheet" href="/static/study.css">' : ''}
${['method', 'none'].includes(script) ? '' : `<script type="module" src="/static/${script}.js"></script>\n`}</head>`;
export const header = (current?: string) => `<a class="skip" href="#main">跳到內容</a>
<header class="in head">
  <a class="brand" href="/" data-page="home"><b>順路</b></a>
  ${menu(current)}
</header>`;
/** 顯名聲明照政府資料開放授權條款第 1 版附件的寫法：提供機關、年份、資料名稱，再加這段聲明和條款網址。資料集沒有標版本號。 */
export const DATA_YEARS = `${FIRST_MONTH.slice(0, 4)}–${HOME_MONTH.slice(0, 4)}`;
export const LICENSE_NOTICE = '此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。';
export const footer = (first: string) => `<footer>
  <p>${first}</p>
  <p>資料來源：臺北大眾捷運股份有限公司 ${DATA_YEARS} 年「<a href="https://data.taipei/dataset/detail?id=63f31c7e-7fc3-418b-bd82-b95158755b4d">臺北捷運每日分時各站OD流量統計資料</a>」。${LICENSE_NOTICE}政府資料開放授權條款：<a href="https://data.gov.tw/license">https://data.gov.tw/license</a></p>
  <p>本站自行整理和計算，提供機關沒有為結果背書。</p>
  <p><a href="/method">推薦方法</a><span>推薦引擎 MetroPulse</span></p>
</footer>
<noscript><p class="note in">這個頁面需要 JavaScript 才能讀取旅運資料。</p></noscript>`;

export function renderNotFound(): string {
  return `${head('找不到這個頁面｜順路', '這個網址沒有內容。', 'none')}
<body class="page lost">
${header()}
<main id="main" class="in">
  <h1>找不到這個頁面</h1>
  <p class="lead">網址可能打錯了，或是沒有這個站碼。</p>
  <p class="actions"><a class="go" href="/">找下一站</a><a class="box" href="/city">城市的一天</a><a class="box" href="/study">研究</a></p>
</main>
</body>
</html>`;
}

/** 先決定天色再畫畫面，才不會先閃過傍晚、又多下載一張圖。時段的判斷和 shared.ts 的 rightNow 相同，test_home_browser.py 會核對。 */
const firstTone = `<script>{const p=${JSON.stringify(HOME_PERIODS.map(([id, , hours]) => [id, Number(hours.slice(0, 2)), TONES[id]]))},q=new URLSearchParams(location.search).get('time_period'),h=new Date(Date.now()+324e5).getUTCHours();document.body.dataset.tone=(p.find(x=>x[0]===q)??p.filter(x=>x[1]<h).pop()??p[0])[2]}</script>`;

export function renderHome(): string {
  return `<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>順路｜台北捷運站點推薦</title>
<meta name="description" content="選出發站、時段和想做的事，用北捷歷史人流的 PageRank 找出適合去的三站。">
${identity('順路｜台北捷運站點推薦', '選出發站、時段和想做的事，找出適合去的三站。')}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant:wght@500;600&family=Noto+Serif+TC:wght@400;600&display=swap">
<link rel="stylesheet" href="/static/home.css">
<script type="module" src="/static/home.js"></script>
</head>
<body data-month="${HOME_MONTH}" data-tone="dusk">
${firstTone}
<a class="skip" href="#results">跳到推薦結果</a>
<main>
<div class="finder">
  <header class="hero">
    <div class="scene" aria-hidden="true"></div>
    <p class="brand"><b>順路</b><span>台北捷運站點推薦</span></p>
    <h1>搭捷運，<br>下一站去哪？</h1>
  </header>
  ${menu('home', ' class="top-nav"')}
  <form class="controls" id="controls" aria-label="找下一站">
    <div class="fields">
      <div class="field">
        <label for="from">出發站</label>
        <div class="control"><input id="from" role="combobox" aria-expanded="false" aria-controls="from-list" aria-autocomplete="list" aria-describedby="from-help" autocomplete="off" spellcheck="false" enterkeyhint="search">
          <ul id="from-list" class="options" role="listbox" aria-label="出發站" hidden></ul></div>
        <span class="sr" id="from-help">輸入中文、英文或站碼，用上下鍵選，按 Enter 確定。</span>
      </div>
      <div class="field">
        <label for="period">時段</label><span class="hint" id="period-hint">歷史紀錄，非即時</span>
        <select id="period" aria-describedby="period-hint">${HOME_PERIODS.map(([v, n, h]) => `<option value="${v}" data-note="${h}">${n} ${h}</option>`).join('')}</select>
      </div>
    </div>
    <div class="prefs when" role="group" aria-label="哪種日子">${HOME_DAYS.map(([v, n]) => `<button type="button" data-days="${v}" aria-pressed="false">${n}</button>`).join('')}</div>
  </form>
  <section class="map" aria-label="捷運路線圖">
    <div class="map-bar"><span id="map-hint">在路線圖上點一站，就從那裡出發</span><button type="button" class="box" id="zoom" aria-pressed="false">放大，顯示所有站名</button></div>
    <div class="map-view" id="map-view"><svg id="map" role="img" aria-label="捷運路線圖"></svg></div>
    <button type="button" class="box pick-open" id="pick-open" aria-haspopup="dialog">用路線圖選站</button>
    <p class="map-note">路線示意，不是實際比例。粗線是到選定站點的走法。</p>
  </section>
  <div class="choose">
    <div class="tabs" role="group" aria-label="看哪一種名單"><button type="button" data-tab="fit" aria-pressed="true">適合你</button><button type="button" data-tab="all" aria-pressed="false">大家都去</button></div>
    <div class="prefs" id="prefs" role="group" aria-label="想做什麼">${HOME_PREFERENCES.map(([v, n]) => `<button type="button" data-pref="${v}" aria-pressed="false">${n}</button>`).join('')}</div>
  </div>
  <section class="results" id="results" tabindex="-1" aria-label="結果" aria-live="polite" aria-busy="true"><p class="note">讀取旅運資料…</p></section>
</div>
<div class="more" id="more" hidden>
  <section aria-labelledby="why-title">
    <h2 id="why-title"></h2>
    <div id="why"></div>
  </section>
  <section id="chain-part" aria-labelledby="chain-title">
    <div class="split"><h2 id="chain-title">串成一趟</h2><span id="chain-total"></span></div>
    <p class="note" id="chain-note" hidden>這樣走站數和轉乘最少，所以順序和推薦名次不同。</p>
    <ol class="chain" id="chain"></ol>
  </section>
</div>
</main>
${footer(`依 ${SPAN}的歷史旅運紀錄計算，不是即時人潮。${DAYS_NOTE}站數和轉乘依固定路網估算，不含候車和步行。車站特色由人工整理，還沒逐筆查證。`)}
<dialog id="picker" class="picker" aria-labelledby="picker-title">
  <div class="picker-head"><h2 id="picker-title">從哪一站出發？</h2><button type="button" class="icon" data-close aria-label="關閉">${cross}</button></div>
  <div class="picker-find"><input type="search" id="find" aria-label="搜尋站名" placeholder="搜尋站名、英文或站碼" autocomplete="off"></div>
  <div class="zones" role="group" aria-label="移到區域" id="zones"></div>
  <div class="picker-body">
    <div class="picker-map" id="picker-map" tabindex="0" role="region" aria-label="可拖曳的路線圖"><svg id="big" role="img" aria-label="捷運路線圖，點一站選為出發站"></svg></div>
    <div class="zoomers"><button type="button" data-scale="1.3" aria-label="放大">＋</button><button type="button" data-scale="0.77" aria-label="縮小">－</button></div>
    <div class="found" id="found" hidden></div>
  </div>
  <div class="picker-foot" id="picker-foot" aria-live="polite"></div>
</dialog>
</body>
</html>`;
}
