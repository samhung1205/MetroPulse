/** 首頁（順路）。只有靜態 HTML，資料和計算都在瀏覽器：/static/home.js 讀 /data/ 的靜態檔。 */
import { DATA_YEARS, FIRST_MONTH, HOME_MONTH, words, type Lang } from './words';
import { home } from './words-home';

export { DATA_YEARS, FIRST_MONTH, HOME_MONTH };
export const monthName = words.zh.month;
/** 推薦、站點頁和「城市的一天」都用這段期間的累積資料。 */
export const SPAN = words.zh.span;
/** 三種日子不重疊。連假是六個節日的三天以上連假，合在一起算。 */
export const HOME_DAYS = words.zh.days;
export const DAYS_NOTE = words.zh.daysNote;
export const HOME_PERIODS = words.zh.periods;
export const HOME_PREFERENCES = words.zh.preferences;
/** 主圖的天色跟著時段換。 */
export const TONES: Record<string, string> = { morning_peak: 'day', morning: 'day', noon: 'day', afternoon: 'dusk', evening_peak: 'dusk', night: 'night' };

const cross = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20"><path d="M2 2 18 18M18 2 2 18" stroke="currentColor" stroke-width="2"/></svg>';
/** 研究和推薦方法還沒有英文，所以不放進英文的主選單，改在頁尾標明是中文。 */
const PAGES: Record<Lang, [string, string, string][]> = {
  zh: [['home', '/', '推薦'], ['city', '/city', '城市的一天'], ['study', '/study', '研究']],
  en: [['home', '/en/', 'Suggestions'], ['city', '/en/city', 'A day in the city']],
};
/** 連結的條件由各頁的程式補上，見 shared.ts 的 wireNav。 */
export const nav = (current?: string, lang: Lang = 'zh') => PAGES[lang].map(([id, href, name]) => `<a href="${href}" data-page="${id}"${id === current ? ' aria-current="page"' : ''}>${name}</a>`).join('');
/**
 * 主選單。電腦和平板直接列在頁首；手機收進右上角，按了從頁首往下展開。
 * 用瀏覽器內建的 popover，不需要程式，推薦方法頁也能用。
 */
const bars = '<span class="lines" aria-hidden="true"><i></i><i></i><i></i></span>';
/** 切換語言。other 是同一頁的另一種語言，沒有就不顯示。網址的條件由 shared.ts 的 wireLang 補上。 */
const toOther = (lang: Lang, other?: string) => { const o = words[lang].other; return other ? `<a class="lang" href="${other}" lang="${o.html}" hreflang="${o.html}" aria-label="${o.text}, ${o.label}">${o.text}</a>\n  ` : ''; };
export const menu = (current?: string, kind = '', lang: Lang = 'zh', other?: string) => `${toOther(lang, other)}<button type="button" class="menu-open" popovertarget="menu" aria-label="${words[lang].menu}">${bars}</button>
  <div class="nav" id="menu" popover>
    <div class="nav-box">
      <div class="nav-head"><b lang="zh-Hant-TW">順路</b><button type="button" class="menu-open" popovertarget="menu" popovertargetaction="hide" aria-label="${words[lang].closeMenu}">${bars}</button></div>
      <nav${kind} aria-label="${words[lang].mainMenu}">${nav(current, lang)}${lang === 'zh' ? `<a class="more" href="/method"${current === 'method' ? ' aria-current="page"' : ''}>推薦方法</a>` : ''}</nav>
    </div>
    <button type="button" class="shade" popovertarget="menu" popovertargetaction="hide" tabindex="-1" aria-hidden="true"></button>
  </div>
  <script>addEventListener('pageshow',e=>{if(e.persisted)document.getElementById('menu').hidePopover?.()})</script>`;
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const stationName = words.zh.station;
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
/** 同一頁有兩種語言時，告訴搜尋引擎哪個網址是哪一種。zh 和 en 是路徑。 */
const alternates = (pair?: { zh: string; en: string }) => pair ? `<link rel="alternate" hreflang="zh-Hant-TW" href="${SITE}${pair.zh}">
<link rel="alternate" hreflang="en" href="${SITE}${pair.en}">
<link rel="alternate" hreflang="x-default" href="${SITE}${pair.zh}">
` : '';
const identity = (title: string, description: string, lang: Lang = 'zh', pair?: { zh: string; en: string }) => `${alternates(pair)}${icons}
${fade}
<meta property="og:type" content="website">${lang === 'en' ? '\n<meta property="og:locale" content="en_US">' : ''}
<meta property="og:site_name" content="${lang === 'en' ? 'Shunlu' : '順路'}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${SITE}/static/icons/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`;

// ---------- Frame shared by the research, station and city pages
export const head = (title: string, description: string, script: string, canonical = '', lang: Lang = 'zh', pair?: { zh: string; en: string }) => `<!DOCTYPE html>
<html lang="${words[lang].html}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">${canonical ? `\n<link rel="canonical" href="${canonical}">` : ''}
${identity(title, description, lang, pair)}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,500;0,600;1,600&family=Noto+Serif+TC:wght@400;600&display=swap">
<link rel="stylesheet" href="/static/home.css">
<link rel="stylesheet" href="/static/pages.css">${script === 'study' ? '\n<link rel="stylesheet" href="/static/study.css">' : ''}
${['method', 'none'].includes(script) ? '' : `<script type="module" src="/static/${script}.js"></script>\n`}</head>`;
export const header = (current?: string, lang: Lang = 'zh', other?: string) => `<a class="skip" href="#main">${words[lang].skip}</a>
<header class="in head">
  <a class="brand" href="${words[lang].root}/" data-page="home"><b${lang === 'en' ? ' lang="zh-Hant-TW"' : ''}>順路</b>${lang === 'en' ? '<span>Shunlu</span>' : ''}</a>
  ${menu(current, '', lang, other)}
</header>`;
/** 顯名聲明照政府資料開放授權條款第 1 版附件的寫法：提供機關、年份、資料名稱，再加這段聲明和條款網址。資料集沒有標版本號。 */
export const LICENSE_NOTICE = '此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。';
/** 條款附件的英文版，https://data.gov.tw/en/license */
export const LICENSE_NOTICE_EN = 'The Open Data is made available to the public under the Open Government Data License, User can make use of it when complying to the condition and obligation of its terms.';
const footerEn = (first: string) => `<footer>
  <p>${first}</p>
  <p>Data: Taipei Rapid Transit Corporation (<span lang="zh-Hant-TW">臺北大眾捷運股份有限公司</span>), ${DATA_YEARS}, <a href="https://data.taipei/dataset/detail?id=63f31c7e-7fc3-418b-bd82-b95158755b4d" lang="zh-Hant-TW" hreflang="zh-Hant-TW">臺北捷運每日分時各站OD流量統計資料</a> (hourly trips between stations). ${LICENSE_NOTICE_EN} Open Government Data License: <a href="https://data.gov.tw/license">https://data.gov.tw/license</a></p>
  <p>Shunlu prepared and calculated these figures. The data provider has not endorsed them.</p>
  <p><span>More in Chinese:</span><a href="/study" data-page="study" lang="zh-Hant-TW" hreflang="zh-Hant-TW">研究</a><a href="/method" lang="zh-Hant-TW" hreflang="zh-Hant-TW">推薦方法</a><span>Powered by MetroPulse</span></p>
</footer>
<noscript><p class="note in">${words.en.needScript}</p></noscript>`;
export const footer = (first: string, lang: Lang = 'zh') => lang === 'en' ? footerEn(first) : `<footer>
  <p>${first}</p>
  <p>資料來源：臺北大眾捷運股份有限公司 ${DATA_YEARS} 年「<a href="https://data.taipei/dataset/detail?id=63f31c7e-7fc3-418b-bd82-b95158755b4d">臺北捷運每日分時各站OD流量統計資料</a>」。${LICENSE_NOTICE}政府資料開放授權條款：<a href="https://data.gov.tw/license">https://data.gov.tw/license</a></p>
  <p>本站自行整理和計算，提供機關沒有為結果背書。</p>
  <p><a href="/method">推薦方法</a><span>推薦引擎 MetroPulse</span></p>
</footer>
<noscript><p class="note in">這個頁面需要 JavaScript 才能讀取旅運資料。</p></noscript>`;

export function renderNotFound(lang: Lang = 'zh'): string {
  const x = lang === 'en'
    ? { title: 'Page not found', text: 'The address may be mistyped, or there is no station with that code.', links: '<a class="go" href="/en/">Find your next stop</a><a class="box" href="/en/city">A day in the city</a>', note: 'There is nothing at this address.' }
    : { title: '找不到這個頁面', text: '網址可能打錯了，或是沒有這個站碼。', links: '<a class="go" href="/">找下一站</a><a class="box" href="/city">城市的一天</a><a class="box" href="/study">研究</a>', note: '這個網址沒有內容。' };
  return `${head(words[lang].title(x.title), x.note, 'none', '', lang)}
<body class="page lost">
${header(undefined, lang)}
<main id="main" class="in">
  <h1>${x.title}</h1>
  <p class="lead">${x.text}</p>
  <p class="actions">${x.links}</p>
</main>
</body>
</html>`;
}

/** 先決定天色再畫畫面，才不會先閃過傍晚、又多下載一張圖。時段的判斷和 shared.ts 的 rightNow 相同，test_home_browser.py 會核對。 */
const firstTone = `<script>{const p=${JSON.stringify(HOME_PERIODS.map(([id, , hours]) => [id, Number(hours.slice(0, 2)), TONES[id]]))},q=new URLSearchParams(location.search).get('time_period'),h=new Date(Date.now()+324e5).getUTCHours();document.body.dataset.tone=(p.find(x=>x[0]===q)??p.filter(x=>x[1]<h).pop()??p[0])[2]}</script>`;

export function renderHome(lang: Lang = 'zh'): string {
  const t = words[lang], x = home[lang], pair = { zh: '/', en: '/en/' };
  return `<!DOCTYPE html>
<html lang="${t.html}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${x.title}</title>
<meta name="description" content="${x.description}">
${identity(x.title, x.share, lang, pair)}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant:wght@500;600&family=Noto+Serif+TC:wght@400;600&display=swap">
<link rel="stylesheet" href="/static/home.css">
<script type="module" src="/static/home.js"></script>
</head>
<body data-month="${HOME_MONTH}" data-tone="dusk">
${firstTone}
<a class="skip" href="#results">${x.skip}</a>
<main>
<div class="finder">
  <header class="hero">
    <div class="scene" aria-hidden="true"></div>
    <p class="brand"><b${lang === 'en' ? ' lang="zh-Hant-TW"' : ''}>順路</b><span>${t.brand}</span></p>
    <h1>${x.h1}</h1>
  </header>
  ${menu('home', ' class="top-nav"', lang, lang === 'zh' ? pair.en : pair.zh)}
  <form class="controls" id="controls" aria-label="${x.form}">
    <div class="fields">
      <div class="field">
        <label for="from">${x.from}</label>
        <div class="control"><input id="from" role="combobox" aria-expanded="false" aria-controls="from-list" aria-autocomplete="list" aria-describedby="from-help" autocomplete="off" spellcheck="false" enterkeyhint="search">
          <ul id="from-list" class="options" role="listbox" aria-label="${x.from}" hidden></ul></div>
        <span class="sr" id="from-help">${x.fromHelp}</span>
      </div>
      <div class="field">
        <label for="period">${x.period}</label><span class="hint" id="period-hint">${x.hint}</span>
        <select id="period" aria-describedby="period-hint">${t.periods.map(([v, n, h]) => `<option value="${v}" data-note="${h}">${lang === 'en' ? n : `${n} ${h}`}</option>`).join('')}</select>
      </div>
    </div>
    <div class="prefs when" role="group" aria-label="${x.daysLabel}">${t.days.map(([v, n]) => `<button type="button" data-days="${v}" aria-pressed="false">${n}</button>`).join('')}</div>
  </form>
  <section class="map" aria-label="${x.map}">
    <div class="map-bar"><span id="map-hint">${x.mapHint}</span><button type="button" class="box" id="zoom" aria-pressed="false">${x.zoomIn}</button></div>
    <div class="map-view" id="map-view"><svg id="map" role="img" aria-label="${x.map}"></svg></div>
    <button type="button" class="box pick-open" id="pick-open" aria-haspopup="dialog">${t.byMap}</button>
    <p class="map-note">${x.mapNote}</p>
  </section>
  <div class="choose">
    <div class="tabs" role="group" aria-label="${x.tabs}"><button type="button" data-tab="fit" aria-pressed="true">${x.fit}</button><button type="button" data-tab="all" aria-pressed="false">${x.all}</button></div>
    <div class="prefs" id="prefs" role="group" aria-label="${x.prefs}">${t.preferences.map(([v, n]) => `<button type="button" data-pref="${v}" aria-pressed="false">${n}</button>`).join('')}</div>
  </div>
  <section class="results" id="results" tabindex="-1" aria-label="${x.results}" aria-live="polite" aria-busy="true"><p class="note">${x.loading}</p></section>
</div>
<div class="more" id="more" hidden>
  <section aria-labelledby="why-title">
    <h2 id="why-title"></h2>
    <div id="why"></div>
  </section>
  <section id="chain-part" aria-labelledby="chain-title">
    <div class="split"><h2 id="chain-title">${x.chainTitle}</h2><span id="chain-total"></span></div>
    <p class="note" id="chain-note" hidden>${x.chainNote}</p>
    <ol class="chain" id="chain"></ol>
  </section>
</div>
</main>
${footer(x.foot(t.span, t.daysNote), lang)}
<dialog id="picker" class="picker" aria-labelledby="picker-title">
  <div class="picker-head"><h2 id="picker-title">${x.pickTitle}</h2><button type="button" class="icon" data-close aria-label="${t.close}">${cross}</button></div>
  <div class="picker-find"><input type="search" id="find" aria-label="${t.find}" placeholder="${t.findHint}" autocomplete="off"></div>
  <div class="zones" role="group" aria-label="${x.zones}" id="zones"></div>
  <div class="picker-body">
    <div class="picker-map" id="picker-map" tabindex="0" role="region" aria-label="${x.dragMap}"><svg id="big" role="img" aria-label="${x.pickMap}"></svg></div>
    <div class="zoomers"><button type="button" data-scale="1.3" aria-label="${x.plus}">＋</button><button type="button" data-scale="0.77" aria-label="${x.minus}">－</button></div>
    <div class="found" id="found" hidden></div>
  </div>
  <div class="picker-foot" id="picker-foot" aria-live="polite"></div>
</dialog>
</body>
</html>`;
}
