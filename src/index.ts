/**
 * MetroPulse — 台北捷運智慧推薦系統
 * 
 * 主應用入口：Hono + Cloudflare Pages
 * 
 * 基於 PageRank 演算法，結合人流轉移矩陣、偏好匹配與旅行成本，
 * 提供可解釋的捷運站點推薦服務。
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Env } from './lib/types';
import stationsRoute from './routes/stations';
import pagerankRoute from './routes/pagerank';
import recommendRoute from './routes/recommend';
import stationDetailRoute from './routes/station-detail';
import analyticsRoute from './routes/analytics';
import { renderMethod } from './method/page';
import { HOME_MONTH_LABEL, renderHome, renderNotFound } from './home/page';
import { renderCity } from './city/page';
import { renderStation } from './station/page';
import { renderStudy } from './study/page';

const app = new Hono<{ Bindings: Env }>();

// ============================================================
// 中介層
// ============================================================
// Pages _headers only applies to static files. Re-evaluate dynamic ranges after each release.
app.use(async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});
app.use('/api/*', cors());

/** 子路由 /api/stations 等需要 D1；排除 GET /api 說明端點 */
app.use(async (c, next) => {
  const p = c.req.path;
  if (!p.startsWith('/api/')) return next();
  /** 僅靜態選項、不依賴 D1 */
  if (p === '/api/pagerank/periods') return next();
  if (c.env.mrt_rank_db) return next();
  return c.json(
    {
      success: false,
      error:
        'D1 綁定缺失：執行環境中沒有 mrt_rank_db（c.env.mrt_rank_db 為空）。',
      hint: '請至 Cloudflare Dashboard → Workers & Pages → 你的專案 → Settings → Functions → D1 database bindings，綁定資料庫 mrt-rank-db，且「變數名稱」必須與程式一致：mrt_rank_db。',
    },
    503
  );
});

// ============================================================
// API 路由掛載
// ============================================================
app.route('/api/stations', stationsRoute);
app.route('/api/pagerank', pagerankRoute);
app.route('/api/recommend', recommendRoute);
app.route('/api/station-detail', stationDetailRoute);
app.route('/api/analytics', analyticsRoute);

// API 根路徑
app.get('/api', (c) => {
  return c.json({
    name: 'MetroPulse API',
    version: '2.0.0',
    description: '台北捷運智慧推薦系統 — 基於 PageRank 演算法（含真實旅運量資料）',
    endpoints: {
      'GET /api/recommend': '核心推薦 API（data_mode=auto|real|synthetic，model=fixed|diverse|trial，首頁使用 trial）',
      'GET /api/recommend/options': '表單選項',
      'GET /api/stations': '站點列表',
      'GET /api/stations/:id': '站點詳情',
      'GET /api/station-detail/:id': '站點完整詳情（含 PageRank 時序、偏好雷達、連結）',
      'GET /api/pagerank': 'PageRank 排名',
      'GET /api/pagerank/:stationId': '站點各時段 PageRank',
      'GET /api/analytics/months': '已匯入月份列表',
      'GET /api/analytics/latest': '最新月份摘要',
      'GET /api/analytics/pagerank': '真實 PageRank 排名（?year=&month=&period=&top_n=）',
      'GET /api/analytics/flow': '起站 OD 流量（?from=&year=&month=&period=）',
      'GET /api/analytics/trends': '站點 PR 趨勢（?station=&period=）',
    },
    example: '/api/recommend?from=BL12&time_period=afternoon&preference=food&top_n=5',
  });
});

// ============================================================
// 前端頁面路由
// ============================================================
// Only the local split build serves a static index and a separate dynamic form.
declare const __STATIC_HOME__: boolean;
const staticHome = typeof __STATIC_HOME__ !== 'undefined' && __STATIC_HOME__;
// 舊版離線套件（RC1、RC2）仍用 renderHomePage。網站首頁改由 home/page.ts 產生，部署時輸出成靜態 index.html。
if (staticHome) app.get('/full', (c) => c.html(renderHomePage()));
else app.get('/', (c) => c.html(renderHome()));
if (staticHome) app.get('/station/:id', (c) => c.html(renderStationDetailPage(c.req.param('id'))));
else {
  app.get('/station/:id', (c) => { const page = renderStation(c.req.param('id')); return page ? c.html(page) : c.html(renderNotFound(), 404); });
  app.get('/city', (c) => c.html(renderCity()));
}
// 舊版離線套件保留原本的旅運量分析。網站改成研究頁，舊網址轉過去。
if (staticHome) app.get('/analytics', (c) => c.html(renderAnalyticsPage()));
else {
  app.get('/study', (c) => c.html(renderStudy()));
  app.get('/analytics', (c) => c.redirect('/study' + new URL(c.req.url).search));
}
app.get('/method', (c) => c.html(renderMethod()));

// ============================================================
// 共用 HTML 元件
// ============================================================

function mpFontLinks(): string {
  return `
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700&family=Outfit:wght@600;700&display=swap" rel="stylesheet">
  <link href="/static/styles.css" rel="stylesheet">
`;
}

function tailwindRuntimeConfig(): string {
  return `<script>
    if (window.tailwind) window.tailwind.config = {
      theme: { extend: { colors: {
        'mrt-blue': '#0070BD', 'mrt-red': '#E3002C',
        'mrt-green': '#1A803F', 'mrt-orange': '#F5A623', 'mrt-brown': '#C48C31',
      }}}
    }
  </script>`;
}

/** 共用 <head>：設計標記見 /public/static/styles.css */
function htmlHead(title: string, extra = '', extraHead = ''): string {
  return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  ${mpFontLinks()}
  <script src="/static/select.js" defer></script>
  <script src="https://cdn.tailwindcss.com"></script>
  ${tailwindRuntimeConfig()}
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  ${extraHead}
  ${extra ? `<style>\n${extra}\n</style>` : ''}
</head>`;
}

/** 共用線性圖示：單一 inline symbol sprite，不增加 runtime dependency。 */
function iconSprite(): string {
  return `<svg class="mp-icon-sprite" width="0" height="0" aria-hidden="true" focusable="false">
    <symbol id="mp-icon-map-pin" viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></symbol>
    <symbol id="mp-icon-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
    <symbol id="mp-icon-map" viewBox="0 0 24 24"><path d="m3 6 5-3 8 3 5-3v15l-5 3-8-3-5 3zM8 3v15M16 6v15"/></symbol>
    <symbol id="mp-icon-compass" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9z"/></symbol>
    <symbol id="mp-icon-landmark" viewBox="0 0 24 24"><path d="m3 9 9-6 9 6M5 10h14M6 10v7m4-7v7m4-7v7m4-7v7M4 21h16M3 17h18"/></symbol>
    <symbol id="mp-icon-utensils" viewBox="0 0 24 24"><path d="M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10M16 3v18M16 3c3 2 4 5 4 8h-4"/></symbol>
    <symbol id="mp-icon-shopping-bag" viewBox="0 0 24 24"><path d="M5 8h14l-1 13H6zM9 9V6a3 3 0 0 1 6 0v3"/></symbol>
    <symbol id="mp-icon-moon" viewBox="0 0 24 24"><path d="M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z"/></symbol>
    <symbol id="mp-icon-users" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></symbol>
    <symbol id="mp-icon-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
    <symbol id="mp-icon-minus" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>
    <symbol id="mp-icon-rotate-ccw" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></symbol>
    <symbol id="mp-icon-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
    <symbol id="mp-icon-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></symbol>
    <symbol id="mp-icon-chevron-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
    <symbol id="mp-icon-search-x" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4M8.5 8.5l5 5m0-5-5 5"/></symbol>
    <symbol id="mp-icon-refresh" viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.9-4L3 10M3 4v6h6M4 13a8 8 0 0 0 14.9 4L21 14m0 6v-6h-6"/></symbol>
    <symbol id="mp-icon-alert" viewBox="0 0 24 24"><path d="M10.3 4.1 2.7 17.2A2 2 0 0 0 4.4 20h15.2a2 2 0 0 0 1.7-2.8L13.7 4.1a2 2 0 0 0-3.4 0ZM12 9v4M12 17h.01"/></symbol>
    <symbol id="mp-icon-ranking" viewBox="0 0 24 24"><path d="M10 6h11M10 12h11M10 18h11M4 4h1v4M4 8h2M6 18H4c0-1 2-2 2-3s-.7-1.5-2-1.5"/></symbol>
    <symbol id="mp-icon-chart" viewBox="0 0 24 24"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></symbol>
    <symbol id="mp-icon-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/></symbol>
  </svg>`;
}

function iconUse(name: string, size = 18, className = ''): string {
  const classes = ['mp-icon', className].filter(Boolean).join(' ');
  return `<svg class="${classes}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><use href="#mp-icon-${name}"></use></svg>`;
}

function htmlNav(active: 'home' | 'analytics' | 'detail' | 'method' = 'home', variant: 'light' | 'dark' = 'light'): string {
  return `${iconSprite()}
  <nav class="mp-header" aria-label="主要導覽" data-tone="${variant}">
    <div class="mp-header-inner">
      <a href="/" class="mp-wordmark"><span class="mp-wordmark-name">Metro<span>Pulse</span></span><span class="mp-wordmark-sub">台北捷運智慧推薦</span></a>
      <div class="mp-nav-links">
        <a href="/" ${active === 'home' ? 'aria-current="page"' : ''}>開始推薦</a>
        ${staticHome ? `<a href="/analytics" ${active === 'analytics' ? 'aria-current="page"' : ''}>旅運量分析</a>` : '<a href="/city">城市的一天</a><a href="/study">研究</a>'}
        <a href="/method" ${active === 'method' ? 'aria-current="page"' : ''}>推薦方法</a>
      </div>
    </div>
  </nav>`;
}

function htmlFooter(showSources = true): string {
  return `<footer class="mp-footer"><div class="mp-container">
    <p>MetroPulse — 台北捷運智慧推薦</p>
    <p>基於 PageRank 與旅運資料的可解釋推薦；學術專題延伸作品。</p>
    ${showSources ? `<p>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a><a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a></p>
    <details id="data-credits">
      <summary>政府開放資料來源與使用條款</summary>
      <p>臺北大眾捷運股份有限公司</p>
      <a href="https://data.taipei/dataset/detail?id=63f31c7e-7fc3-418b-bd82-b95158755b4d">臺北捷運各站分時進出量統計（2025、2026 月檔）</a>
      <a href="https://data.gov.tw/dataset/128428">臺北捷運車站出入口座標（2026 年快照）</a>
      <p>交通部觀光署</p>
      <a href="https://data.gov.tw/dataset/7777">景點－觀光資訊資料庫（2026 年快照）</a>
      <p>以上資料依<a href="https://data.gov.tw/license">政府資料開放授權條款第 1 版</a>公開，遵守條款即可利用。本站自行整理、分類及計算推薦，提供機關未為結果背書。</p>
    </details>` : ''}
    <a href="/method">推薦方法</a><a href="/api">API 說明</a>
  </div></footer>`;
}

// ============================================================
// 首頁（查詢 + 路線圖 + 推薦結果）
// ============================================================
export function renderHomePage(offline = false, hostedHead = ''): string {
  const hosted = Boolean(hostedHead);
  return `${hosted ? '<!DOCTYPE html><html lang="zh-TW"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>MetroPulse — 台北捷運智慧推薦</title>' + hostedHead + '</head>' : htmlHead('MetroPulse — 台北捷運智慧推薦')}
<body class="mp-home mp-font mp-page antialiased">
  <a class="mp-query-skip" href="#station-search">跳至推薦查詢</a>
  ${htmlNav('home', 'light')}
  <main id="main-content">

  <!-- 查詢優先：所有裝置共用同一份表單與 state -->
  <section class="mp-query-intro">
    <h1 class="mp-h1">搭捷運，下一站去哪？</h1>
    <p>${hosted ? '依歷史人流推薦，預設使用 2026 年 5 月，不代表即時人潮。<a class="mp-text-link" href="/full">查詢其他月份、年度、連假與站點詳情</a>' : '選擇出發站、時段與偏好，找出值得探索的站點。'}</p>
  </section>

  <section class="mp-query-layout" aria-label="設定推薦條件">
    <form id="query-panel" class="mp-query-panel" novalidate aria-labelledby="query-title">
      <h2 id="query-title" class="mp-query-title">設定你的下一站</h2>
      <div class="mp-query-field" id="origin-field">
        <label for="station-search" class="mp-inline-icon-label">${iconUse('map-pin')}<span>出發站</span></label>
        <div class="mp-query-search-row">
          <div class="mp-query-combobox">
            <input type="text" id="station-search" class="mp-query-control" placeholder="搜尋站名或代碼"
              autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list"
              aria-expanded="false" aria-controls="station-dropdown" aria-required="true"
              aria-describedby="origin-hint origin-error">
            <input type="hidden" id="selected-station-id" value="">
            <div id="station-dropdown" role="listbox" aria-label="站點建議" class="mp-query-suggestions" hidden></div>
          </div>
          <button type="button" id="clear-station" class="mp-query-secondary" aria-label="清除出發站" disabled>清除</button>
        </div>
        <p id="origin-hint" class="mp-query-help">輸入中文、英文或站碼，再從清單選取。</p>
        <p id="origin-error" class="mp-query-error" role="alert" hidden></p>
        <div id="selected-station-badge" class="mp-query-origin" hidden></div>
        <p id="station-search-status" class="mp-query-help" role="status" aria-live="polite" aria-atomic="true"></p>
        <p id="stations-data-status" class="mp-query-help" role="status" aria-live="polite">正在載入站點清單…</p>
        <button type="button" id="retry-stations" class="mp-query-secondary" hidden>${iconUse('refresh')}<span>重新載入站點</span></button>
        <button type="button" id="map-toggle" class="mp-query-secondary mp-query-map-toggle" aria-expanded="false" aria-controls="map-area">${iconUse('map', 16)}<span>從路線圖選站</span></button>
      </div>

      <div class="mp-query-field">
        <label for="time-period-options" class="mp-inline-icon-label">${iconUse('clock')}<span>時段</span></label>
        <select id="time-period-options" class="mp-query-control" name="time_period">
          <option value="morning_peak">晨峰 07:00–09:00</option>
          <option value="morning">上午 09:00–12:00</option>
          <option value="noon">午間 12:00–14:00</option>
          <option value="afternoon" selected>下午 14:00–17:00</option>
          <option value="evening_peak">晚峰 17:00–19:00</option>
          <option value="night">夜間 19:00–23:00</option>
        </select>
      </div>


      <fieldset class="mp-query-field">
        <legend><span class="mp-inline-icon-label">${iconUse('compass')}<span>偏好</span></span></legend>
        <div id="preference-options" class="mp-query-preferences">
          <label class="mp-query-chip"><input type="radio" name="preference" value="all" checked><span class="mp-query-chip-content">${iconUse('compass', 16)}<span>不限</span></span></label>
          <label class="mp-query-chip"><input type="radio" name="preference" value="attraction"><span class="mp-query-chip-content">${iconUse('landmark', 16)}<span>景點</span></span></label>
          <label class="mp-query-chip"><input type="radio" name="preference" value="food"><span class="mp-query-chip-content">${iconUse('utensils', 16)}<span>美食</span></span></label>
          <label class="mp-query-chip"><input type="radio" name="preference" value="shopping"><span class="mp-query-chip-content">${iconUse('shopping-bag', 16)}<span>購物</span></span></label>
          <label class="mp-query-chip"><input type="radio" name="preference" value="nightlife"><span class="mp-query-chip-content">${iconUse('moon', 16)}<span>夜生活</span></span></label>
          <label class="mp-query-chip"><input type="radio" name="preference" value="family"><span class="mp-query-chip-content">${iconUse('users', 16)}<span>親子</span></span></label>
        </div>
      </fieldset>

      <details class="mp-query-field mp-range-details" id="range-field" hidden>
        <summary>${iconUse('calendar', 16)}<span>資料期間：<span id="range-summary">${hosted ? "2026 年 05 月（預設）" : "最新月份（自動）"}</span></span></summary>
        <fieldset>
          <legend class="sr-only">資料範圍</legend>
          <div id="range-mode-options" class="mp-query-preferences mp-range-mode-options">
            <label class="mp-query-chip"><input type="radio" name="range_mode" value="month" checked><span class="mp-query-chip-content">月份</span></label>
            <label class="mp-query-chip"><input type="radio" name="range_mode" value="year"><span class="mp-query-chip-content">年度</span></label>
            <label class="mp-query-chip"><input type="radio" name="range_mode" value="holiday"><span class="mp-query-chip-content">連假</span></label>
          </div>
          <div id="range-month-panel">
            <label for="sel-data-month" class="mp-select-field-label">資料月份</label>
            <select id="sel-data-month" class="mp-query-control" aria-label="選擇資料月份"></select>
            <p class="mp-query-help">${hosted ? '提供 2025 年 7、9、11、12 月及 2026 年 2、5 月。廣慈／奉天宮於這些月份尚未通車，僅供試算。' : '預設使用最新已匯入月份；可改選其他月份查看該月推薦。'}</p>
          </div>
          <div id="range-year-panel" hidden>
            <label for="sel-data-year" class="mp-select-field-label">資料年度</label>
            <select id="sel-data-year" class="mp-query-control" aria-label="選擇資料年度"></select>
            <p id="range-year-help" class="mp-query-help">年度推薦需要完整 365（閏年 366）天的逐日資料才會計算，可能少於已匯入的月份數。</p>
            <p id="range-year-unavailable" class="mp-query-help" role="status" hidden>目前沒有完整年度資料可用，請改用月份查詢。</p>
          </div>
          <div id="range-holiday-panel" hidden>
            <label for="sel-data-holiday-event" class="mp-select-field-label">連假</label>
            <select id="sel-data-holiday-event" class="mp-query-control" aria-label="選擇連假"></select>
            <label for="sel-data-holiday-year" class="mp-select-field-label">連假年份與日期</label>
            <select id="sel-data-holiday-year" class="mp-query-control" aria-label="選擇連假年份"></select>
            <p id="range-holiday-help" class="mp-query-help">連假推薦需要整段連假期間每一天、每個時段的資料都完整才會計算。</p>
            <p id="range-holiday-unavailable" class="mp-query-help" role="status" hidden>目前沒有完整連假資料可用，請改用月份或年度查詢。</p>
          </div>
          <p id="range-mode-error" class="mp-query-error" role="alert" hidden></p>
        </fieldset>
      </details>

      <p id="query-changed" class="mp-query-notice" role="status" hidden>條件已變更，請重新查詢</p>
      <button type="submit" id="recommend-btn" class="mp-query-primary" aria-busy="false">查看推薦</button>
      <p id="query-status" class="mp-query-help" role="status" aria-live="polite" aria-atomic="true"></p>
      <div id="query-error" class="mp-query-error-box" hidden>
        <p class="mp-state-line">${iconUse('alert')}<span id="query-error-message" role="alert"></span></p>
        <button type="button" id="retry-recommend" class="mp-query-secondary">${iconUse('refresh')}<span>重試推薦</span></button>
      </div>
    </form>

    <aside class="mp-query-map-panel" aria-label="從路線圖選站">
      <div id="map-area" class="mp-query-map-area" hidden>
        <div class="mp-map-mode-header">
          <h2 id="map-heading" class="mp-query-title mp-heading-with-icon" tabindex="-1">${iconUse('map')}<span>從路線圖選站</span></h2>
          <button type="button" id="close-map" class="mp-query-secondary mp-query-map-close" aria-label="關閉路線圖並返回查詢">返回查詢</button>
        </div>
        <p class="mp-query-help mp-map-instructions">放大後可拖曳查看路網。手機選站後需明確確認；也可返回表單搜尋站名。</p>
        <div class="mp-map-toolbar" role="group" aria-label="路線圖檢視控制">
          <button type="button" id="map-zoom-in" class="mp-query-secondary" aria-label="放大路線圖">${iconUse('plus', 16)}<span>放大</span></button>
          <button type="button" id="map-zoom-out" class="mp-query-secondary" aria-label="縮小路線圖">${iconUse('minus', 16)}<span>縮小</span></button>
          <button type="button" id="map-reset" class="mp-query-secondary" aria-label="重設並顯示完整路網">${iconUse('rotate-ccw', 16)}<span>重設全圖</span></button>
        </div>
        <p id="map-view-status" class="mp-query-help" role="status" aria-live="polite">目前顯示完整路網。</p>
        <div class="mp-map-legend" aria-label="捷運路線圖例">
          <span><b class="mp-route-badge" data-route="BL">BL</b>板南線</span><span><b class="mp-route-badge" data-route="R">R</b>淡水信義線</span><span><b class="mp-route-badge" data-route="G">G</b>松山新店線</span><span><b class="mp-route-badge" data-route="O">O</b>中和新蘆線</span><span><b class="mp-route-badge" data-route="BR">BR</b>文湖線</span><span><b class="mp-route-badge" data-route="Y">Y</b>環狀線</span>
        </div>
        <div id="mrt-map-container" class="mp-query-map-canvas"></div>
        <p class="mp-query-help">路線示意，非實際地理比例。深色「出發」為已確認起站，數字為推薦名次；「預選」尚未改變查詢。密集站點需放大，或使用站名搜尋。</p>
        <div id="map-selection" class="mp-map-selection" aria-live="polite">
          <p id="map-selection-preview">尚未預選站點。</p>
          <div>
            <button type="button" id="confirm-map-station" class="mp-query-primary" disabled>使用此站</button>
            <button type="button" id="cancel-map-draft" class="mp-query-secondary" disabled>取消預選</button>
          </div>
        </div>
        <button type="button" id="map-search-alternative" class="mp-query-secondary mp-map-search-alternative">改用站名搜尋</button>
      </div>
    </aside>
  </section>

  <section id="results-section" class="mp-results mp-container hidden" tabindex="-1" aria-labelledby="results-heading">
    <div class="mp-results-heading-row">
      <h2 id="results-heading" class="mp-query-results-heading" tabindex="-1">本次推薦結果</h2>
      <button type="button" id="edit-query" class="mp-query-secondary">修改查詢條件</button>
    </div>
    <p id="results-stale-note" class="mp-query-notice" hidden>條件已變更，請重新查詢；以下保留上次查詢結果。</p>
    <div id="query-summary"></div>
    <div class="mp-results-body">
      <div id="metadata-section" class="mp-results-meta"></div>
      <p id="score-legend" class="mp-score-legend" aria-hidden="true"></p>
      <figure id="results-map" class="mp-results-map" hidden>
        <div id="results-map-canvas" class="mp-results-map-canvas"></div>
        <figcaption>路網示意：出發站與推薦站的位置，數字為名次；不代表實際距離或搭乘路線。</figcaption>
      </figure>
      <ol id="recommendations-list" class="mp-recommendations" aria-label="推薦站點排名"></ol>
    </div>
  </section>

  <section id="about" class="mp-method mp-container" aria-labelledby="method-heading">
    <h2 id="method-heading">推薦方法</h2>
    <p class="mp-method-lead">先挑出符合偏好的站，再看三項加分：偏好、這個時段比平常熱門多少、從出發站是否特別常去，最後扣除旅行成本。分數只用來排列這次的候選站。</p>
    <a class="mp-text-link mp-icon-link" href="/method">了解完整推薦方法${iconUse('arrow-right', 16)}</a>
  </section>

  </main>
  ${htmlFooter(!offline || hosted)}

  <!-- SVG Map Module -->
  <script src="/static/mrt-map.js"></script>

  <script>
    // ============================================================
    // 全域狀態
    // ============================================================
    // Draft controls, committed station and submitted results have separate ownership.
    let allStations = [];
    let stationGroups = [];
    let stationGroupById = new Map();
    let usingStationsFallback = false;
    let stationsLoading = false;
    let availableDataMonths = [];
    let availableDataYears = [];
    let availableHolidayEvents = [];
    const queryState = {
      draftInput: '', committedOrigin: null,
      draftQuery: { timePeriod: 'afternoon', preference: 'all', monthValue: '', rangeMode: 'month', yearValue: '', holidayEventKey: '', holidayYearValue: '' },
      submittedQuery: null, currentRequest: null, requestSequence: 0, phase: 'idle'
    };
    let suggestions = [];
    let activeSuggestion = -1;
    let composing = false;
    let compositionJustEnded = false;
    let suppressFocusSuggestions = false;
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    let mapOpen = false;
    let mapReady = false;
    let mapDraftOrigin = null;
    let mapReturnFocus = null;
    let mapBodyScrollY = 0;
    let mapBodyLocked = false;
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const byId = (id) => document.getElementById(id);
    const offlineMode = ${offline};
    const hostedMode = ${hosted};
    const homeRequest = offlineMode ? (...args) => window.MetroOffline.request(...args) : window.fetch.bind(window);

    document.addEventListener('DOMContentLoaded', async () => {
      if (offlineMode && !window.MetroOffline?.request) {
        byId('query-panel').addEventListener('submit', event => event.preventDefault());
        byId('recommend-btn').disabled = true;
        byId('query-error-message').textContent = '推薦程式載入失敗，請重新載入頁面。';
        byId('query-error').hidden = false;
        byId('retry-recommend').onclick = () => window.location.reload();
        return;
      }
      setupEventListeners();
      updateMapVisibility();
      desktopQuery.addEventListener('change', handleMapBreakpointChange);
      const nav = document.querySelector('nav');
      const updateOffset = () => document.body.style.setProperty('--mp-query-scroll-offset', (nav ? nav.getBoundingClientRect().height + 20 : 20) + 'px');
      updateOffset();
      if (nav && typeof ResizeObserver !== 'undefined') new ResizeObserver(updateOffset).observe(nav);
      applyQueryFromUrl();
      window.MetroSelect?.refresh();
      if (offlineMode) {
        byId('range-mode-options').hidden = true;
        await Promise.all([loadStations(), loadDataMonths()]);
      } else {
        await Promise.all([loadStations(), loadDataMonths(), loadDataYears(), loadDataHolidays()]);
      }
      updateRangeFieldVisibility();
      applyRangeContextFromUrl();
      const restoredMonth = queryState.draftQuery.monthValue;
      if (hostedMode && !restoredMonth) queryState.draftQuery.monthValue = byId('sel-data-month').value;
      updateRangeSummary();
      window.MetroSelect?.refresh();
      // Do not overwrite a station the user started entering while the list loaded.
      const fromId = new URLSearchParams(window.location.search).get('from');
      const restoreResults = new URLSearchParams(window.location.search).get('restore') === 'recommendations';
      if (fromId && !queryState.draftInput && !queryState.committedOrigin) {
        const selected = selectStation(fromId);
        if (selected && restoreResults) {
          const params = new URLSearchParams(window.location.search);
          if (offlineMode && ((params.has('range_type') && params.get('range_type') !== 'month')
              || ((params.has('year') || params.has('month')) && !restoredMonth))) {
            byId('query-error-message').textContent = '此頁沒有指定的資料期間，請選擇可用月份後重新查詢。';
            byId('query-error').hidden = false;
            return;
          }
          submitRecommendation();
        }
      }
    });

    function escapeHtml(str) {
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    async function fetchStationList(url) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await homeRequest(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Station list unavailable');
        return await response.json();
      } finally { clearTimeout(timeout); }
    }

    async function loadStations() {
      if (stationsLoading) return;
      stationsLoading = true;
      byId('retry-stations').disabled = true;
      byId('stations-data-status').textContent = '正在載入站點清單…';
      let nextStations = [];
      usingStationsFallback = false;
      try {
        const data = await fetchStationList('/api/stations');
        if (data.success && Array.isArray(data.stations)) nextStations = data.stations;
      } catch (_) { /* Keep the existing built-in station-list fallback. */ }
      if (!nextStations.length) {
        try {
          const fallback = await fetchStationList('/static/stations-fallback.json');
          if (Array.isArray(fallback) && fallback.length) {
            nextStations = fallback;
            usingStationsFallback = true;
          }
        } catch (_) { /* Surface a recoverable inline state below. */ }
      }
      allStations = nextStations;
      buildStationGroups(allStations);
      stationsLoading = false;
      byId('retry-stations').disabled = false;
      byId('retry-stations').hidden = !!allStations.length && !usingStationsFallback;
      byId('stations-data-status').textContent = !allStations.length
        ? '站點清單暫時無法載入，請重新載入後選站。'
        : usingStationsFallback ? '目前使用內建站點清單；推薦服務是否可用，將於查詢時確認。' : '';
      if (typeof MRTMap !== 'undefined') {
        MRTMap.init('mrt-map-container', allStations, { externalLegend: true, onSelect: (id) => {
          const station = primaryStation(id);
          if (!station) {
            byId('stations-data-status').textContent = '這個站點目前無法選取，請使用站名搜尋。';
            queueMicrotask(syncMapSelection);
            return;
          }
          if (desktopQuery.matches) {
            selectStation(id);
            MRTMap.clearDraft();
            byId('map-view-status').textContent = '已將 ' + station.name_zh + ' ' + stationCodes(station) + ' 設為出發站。';
          } else {
            mapDraftOrigin = station;
            MRTMap.setDraft(id);
            renderMapDraft();
          }
        } });
        mapReady = true;
        syncMapSelection();
        updateMapControls();
      } else {
        byId('mrt-map-container').textContent = '路線圖暫時無法載入，請使用站名搜尋。';
      }
      if (document.activeElement === byId('station-search')) showStationDropdown();
    }

    // 轉乘站在站點清單裡每條線各一筆（如 BL12／R10 都是台北車站）。選站以實體站為單位，
    // 代表站碼依路線順序取第一個，與 ETL 的主線代表站一致；推薦 API 也會再依資料解析一次。
    function buildStationGroups(stations) {
      const lineOrder = Object.keys(ROUTE_NAMES);
      const lineRank = (station) => {
        const rank = lineOrder.indexOf(station.line);
        return rank === -1 ? lineOrder.length : rank;
      };
      const byName = new Map();
      for (const station of stations) {
        if (!byName.has(station.name_zh)) byName.set(station.name_zh, []);
        byName.get(station.name_zh).push(station);
      }
      stationGroups = [];
      stationGroupById = new Map();
      for (const members of byName.values()) {
        members.sort((a, b) => lineRank(a) - lineRank(b));
        const group = { primary: members[0], ids: members.map(station => station.id) };
        stationGroups.push(group);
        for (const station of members) stationGroupById.set(station.id, group);
      }
    }

    function primaryStation(id) {
      const group = stationGroupById.get(id);
      return group ? group.primary : null;
    }

    function stationCodes(station) {
      const group = stationGroupById.get(station.id);
      return (group ? group.ids : [station.id]).join('／');
    }

    async function loadDataMonths() {
      try {
        const data = await fetchStationList('/api/analytics/months');
        availableDataMonths = data.success && Array.isArray(data.months) ? data.months : [];
      } catch (_) {
        availableDataMonths = [];
      }
      const select = byId('sel-data-month');
      select.replaceChildren();
      if (!availableDataMonths.length) return;
      // 由新到舊排序時，第一筆即為最新月份；latest 選項預設對應「未指定」的既有行為。
      const latestOption = document.createElement('option');
      latestOption.value = '';
      latestOption.textContent = '最新月份（自動）';
      if (!hostedMode) select.appendChild(latestOption);
      availableDataMonths.forEach((month,index) => {
        const option = document.createElement('option');
        option.value = month.year + '-' + String(month.month).padStart(2, '0');
        option.textContent = month.label || (month.year + '年' + month.month + '月');
        if (hostedMode && index === 0) option.textContent += '（預設）';
        select.appendChild(option);
      });
      if (!hostedMode) select.value = queryState.draftQuery.monthValue || '';
    }

    async function loadDataYears() {
      try {
        const data = await fetchStationList('/api/analytics/years');
        availableDataYears = data.success && Array.isArray(data.years) ? data.years : [];
      } catch (_) {
        availableDataYears = [];
      }
      const select = byId('sel-data-year');
      select.replaceChildren();
      availableDataYears.forEach(y => {
        const option = document.createElement('option');
        option.value = String(y.year);
        option.textContent = y.label || (y.year + '年（全年）');
        select.appendChild(option);
      });
      const hasYears = availableDataYears.length > 0;
      // 年度沒有「最新自動」這個既有行為要延續，直接預設最新一個完整年度。
      if (hasYears && !queryState.draftQuery.yearValue) {
        queryState.draftQuery.yearValue = String(availableDataYears[0].year);
      }
      select.value = queryState.draftQuery.yearValue || '';
      select.hidden = !hasYears;
      byId('range-year-unavailable').hidden = hasYears;
    }

    // 連假 event／年份選項一律來自 API，不 hardcode：event 與年份都只列出已完整 materialize 的實例。
    async function loadDataHolidays() {
      try {
        const data = await fetchStationList('/api/analytics/holidays');
        availableHolidayEvents = data.success && Array.isArray(data.events) ? data.events : [];
      } catch (_) {
        availableHolidayEvents = [];
      }
      const eventSelect = byId('sel-data-holiday-event');
      eventSelect.replaceChildren();
      availableHolidayEvents.forEach(ev => {
        const option = document.createElement('option');
        option.value = ev.event_key;
        option.textContent = ev.name_zh;
        eventSelect.appendChild(option);
      });
      const hasEvents = availableHolidayEvents.length > 0;
      if (hasEvents && !availableHolidayEvents.some(ev => ev.event_key === queryState.draftQuery.holidayEventKey)) {
        queryState.draftQuery.holidayEventKey = availableHolidayEvents[0].event_key;
        queryState.draftQuery.holidayYearValue = '';
      }
      eventSelect.value = queryState.draftQuery.holidayEventKey || '';
      eventSelect.hidden = !hasEvents;
      populateHolidayYearOptions();
      byId('range-holiday-unavailable').hidden = hasEvents;
    }

    // 年份選項依目前選中的 event 過濾——同一 event_key 跨年份各自獨立的 materialized 實例。
    function populateHolidayYearOptions() {
      const yearSelect = byId('sel-data-holiday-year');
      yearSelect.replaceChildren();
      const event = availableHolidayEvents.find(ev => ev.event_key === queryState.draftQuery.holidayEventKey);
      const years = event ? event.years : [];
      years.forEach(y => {
        const option = document.createElement('option');
        option.value = String(y.year);
        option.textContent = y.label || (y.year + '年');
        if (y.start_date && y.end_date) {
          option.dataset.title = option.textContent;
          option.dataset.description = y.start_date + ' – ' + y.end_date;
          option.textContent += '（' + option.dataset.description + '）';
        }
        yearSelect.appendChild(option);
      });
      const hasYears = years.length > 0;
      if (hasYears && !years.some(y => String(y.year) === queryState.draftQuery.holidayYearValue)) {
        queryState.draftQuery.holidayYearValue = String(years[0].year);
      }
      if (!hasYears) queryState.draftQuery.holidayYearValue = '';
      yearSelect.value = queryState.draftQuery.holidayYearValue || '';
      yearSelect.hidden = !hasYears;
    }

    // 「資料範圍」欄位整體只在有任何真實月份資料時出現——沒有真實資料就完全沿用既有 synthetic/fallback 行為，
    // 不虛構月份或年度選項；年度分頁即使沒有完整年度資料，仍保持可見並顯示誠實的 unavailable 狀態，
    // 不影響月份推薦。
    function updateRangeFieldVisibility() {
      byId('range-field').hidden = !availableDataMonths.length;
      updateRangeSummary();
    }

    // 收合的「資料期間」摘要顯示目前選擇，不展開也知道這次用哪段資料
    function updateRangeSummary() {
      const selectedText = (id) => {
        const select = byId(id);
        return select.selectedIndex >= 0 ? select.options[select.selectedIndex].text : '';
      };
      const mode = queryState.draftQuery.rangeMode;
      byId('range-summary').textContent = mode === 'year' ? (selectedText('sel-data-year') || '年度')
        : mode === 'holiday' ? ([selectedText('sel-data-holiday-event'), selectedText('sel-data-holiday-year')].filter(Boolean).join(' ') || '連假')
        : (selectedText('sel-data-month') || '最新月份（自動）');
    }

    function applyQueryFromUrl() {
      // Preserve station-detail deep links as an explicit preselection.
      const params = new URLSearchParams(window.location.search);
      const time = Array.from(byId('time-period-options').options).find(o => o.value === params.get('time_period'));
      if (time) {
        byId('time-period-options').value = time.value;
        queryState.draftQuery.timePeriod = time.value;
      }
      const preference = Array.from(document.querySelectorAll('input[name="preference"]')).find(radio => radio.value === params.get('preference'));
      if (preference) {
        preference.checked = true;
        queryState.draftQuery.preference = preference.value;
      }
    }

    // 從「返回本次推薦」deep link 還原 range_mode/年度/月份，讓 Detail 頁返回首頁時本次查詢的
    // temporal context 不會遺失（不還原就會悄悄退回月模式的預設查詢，結果與離開前不同）。
    // 必須在 loadDataMonths()/loadDataYears() 之後執行，才能對照實際可用的月份／年度做驗證，
    // 無效或不存在的年度不會被接受——不虛構選項，維持既有的誠實 fallback 風格。
    function applyRangeContextFromUrl() {
      const params = new URLSearchParams(window.location.search);
      const rangeTypeParam = params.get('range_type');
      if (rangeTypeParam === 'holiday') {
        const eventKeyParam = params.get('event_key');
        const yearParam = params.get('year');
        const event = availableHolidayEvents.find(ev => ev.event_key === eventKeyParam);
        const match = event && event.years.find(y => String(y.year) === yearParam);
        if (event && match) {
          queryState.draftQuery.rangeMode = 'holiday';
          queryState.draftQuery.holidayEventKey = event.event_key;
          queryState.draftQuery.holidayYearValue = String(match.year);
          const radio = document.querySelector('input[name="range_mode"][value="holiday"]');
          if (radio) radio.checked = true;
          byId('range-month-panel').hidden = true;
          byId('range-year-panel').hidden = true;
          byId('range-holiday-panel').hidden = false;
          byId('sel-data-holiday-event').value = queryState.draftQuery.holidayEventKey;
          populateHolidayYearOptions();
        }
        return;
      }
      if (rangeTypeParam === 'year') {
        const yearParam = params.get('year');
        const match = availableDataYears.find(y => String(y.year) === yearParam);
        if (match) {
          queryState.draftQuery.rangeMode = 'year';
          queryState.draftQuery.yearValue = String(match.year);
          const radio = document.querySelector('input[name="range_mode"][value="year"]');
          if (radio) radio.checked = true;
          byId('range-month-panel').hidden = true;
          byId('range-year-panel').hidden = false;
          byId('range-holiday-panel').hidden = true;
          byId('sel-data-year').value = queryState.draftQuery.yearValue;
        }
        return;
      }
      const yearParam = params.get('year');
      const monthParam = params.get('month');
      if (yearParam && monthParam) {
        const monthValue = yearParam + '-' + String(monthParam).padStart(2, '0');
        const match = availableDataMonths.find(m => (m.year + '-' + String(m.month).padStart(2, '0')) === monthValue);
        if (match) {
          queryState.draftQuery.rangeMode = 'month';
          queryState.draftQuery.monthValue = monthValue;
          const radio = document.querySelector('input[name="range_mode"][value="month"]');
          if (radio) radio.checked = true;
          byId('range-month-panel').hidden = false;
          byId('range-year-panel').hidden = true;
          byId('range-holiday-panel').hidden = true;
          byId('sel-data-month').value = monthValue;
        }
      }
    }

    function setupEventListeners() {
      const input = byId('station-search');
      byId('query-panel').addEventListener('submit', event => {
        event.preventDefault();
        if (!composing && !compositionJustEnded) submitRecommendation();
      });
      input.addEventListener('compositionstart', () => { composing = true; closeSuggestions(); });
      input.addEventListener('compositionend', () => {
        composing = false;
        compositionJustEnded = true;
        setTimeout(() => { compositionJustEnded = false; }, 0);
        handleOriginInput();
      });
      input.addEventListener('input', handleOriginInput);
      input.addEventListener('focus', () => {
        // 驗證失敗時移入焦點只是為了指出錯誤，不展開清單，避免蓋住錯誤訊息
        if (suppressFocusSuggestions) { suppressFocusSuggestions = false; return; }
        if (!composing && !queryState.committedOrigin) showStationDropdown();
      });
      input.addEventListener('keydown', event => {
        if (composing || compositionJustEnded || event.isComposing || event.keyCode === 229) {
          if (event.key === 'Enter') event.preventDefault();
          return;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (byId('station-dropdown').hidden) showStationDropdown({ browseAll: true });
          if (!suggestions.length) return;
          activeSuggestion = event.key === 'ArrowDown'
            ? (activeSuggestion + 1) % suggestions.length
            : (activeSuggestion <= 0 ? suggestions.length - 1 : activeSuggestion - 1);
          updateActiveSuggestion();
        } else if (event.key === 'Enter' && !byId('station-dropdown').hidden) {
          event.preventDefault();
          // 沒有用方向鍵選時，Enter 直接選第一筆（已依完全符合優先排序）
          if (activeSuggestion >= 0) selectStation(suggestions[activeSuggestion].id);
          else if (suggestions.length) selectStation(suggestions[0].id);
          else if (!queryState.committedOrigin) commitTypedOrigin();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          closeSuggestions();
        } else if (event.key === 'Tab') closeSuggestions();
      });
      input.addEventListener('blur', () => { setTimeout(() => {
        if (document.activeElement !== input) closeSuggestions();
      }, 0); });
      byId('station-dropdown').addEventListener('mousedown', event => event.preventDefault());
      byId('station-dropdown').addEventListener('click', event => {
        const option = event.target.closest('[role="option"]');
        if (option) selectStation(option.dataset.stationId);
      });
      document.addEventListener('click', event => {
        if (!byId('origin-field').contains(event.target)) closeSuggestions();
      });
      byId('clear-station').addEventListener('click', clearStation);
      byId('time-period-options').addEventListener('change', event => {
        queryState.draftQuery.timePeriod = event.target.value;
        queryChanged();
      });
      byId('sel-data-month').addEventListener('change', event => {
        queryState.draftQuery.monthValue = event.target.value;
        queryChanged();
      });
      byId('sel-data-year').addEventListener('change', event => {
        queryState.draftQuery.yearValue = event.target.value;
        queryChanged();
      });
      byId('sel-data-holiday-event').addEventListener('change', event => {
        queryState.draftQuery.holidayEventKey = event.target.value;
        queryState.draftQuery.holidayYearValue = '';
        populateHolidayYearOptions();
        queryChanged();
      });
      byId('sel-data-holiday-year').addEventListener('change', event => {
        queryState.draftQuery.holidayYearValue = event.target.value;
        queryChanged();
      });
      byId('range-mode-options').addEventListener('change', event => {
        if (!event.target.matches('input[name="range_mode"]')) return;
        queryState.draftQuery.rangeMode = event.target.value;
        byId('range-month-panel').hidden = event.target.value !== 'month';
        byId('range-year-panel').hidden = event.target.value !== 'year';
        byId('range-holiday-panel').hidden = event.target.value !== 'holiday';
        clearOriginError();
        byId('range-mode-error').hidden = true;
        queryChanged();
      });
      byId('preference-options').addEventListener('change', event => {
        if (event.target.matches('input[name="preference"]')) {
          queryState.draftQuery.preference = event.target.value;
          queryChanged();
        }
      });
      byId('retry-stations').addEventListener('click', loadStations);
      byId('retry-recommend').addEventListener('click', submitRecommendation);
      byId('edit-query').addEventListener('click', () => focusAndReveal(input));
      byId('map-toggle').addEventListener('click', openMapMode);
      byId('close-map').addEventListener('click', () => closeMapMode());
      byId('map-search-alternative').addEventListener('click', () => {
        if (desktopQuery.matches) focusAndReveal(input);
        else closeMapMode({ focusTarget: input });
      });
      byId('confirm-map-station').addEventListener('click', confirmMapStation);
      byId('cancel-map-draft').addEventListener('click', cancelMapDraft);
      byId('map-zoom-in').addEventListener('click', () => changeMapView('in'));
      byId('map-zoom-out').addEventListener('click', () => changeMapView('out'));
      byId('map-reset').addEventListener('click', () => changeMapView('reset'));
      byId('mrt-map-container').addEventListener('mrtmapviewchange', updateMapControls);
      byId('map-area').addEventListener('keydown', handleMapModeKeydown);
    }

    function updateMapVisibility() {
      const visible = desktopQuery.matches || mapOpen;
      byId('map-area').hidden = !visible;
      byId('map-toggle').setAttribute('aria-expanded', String(visible));
      if (desktopQuery.matches) {
        byId('map-area').removeAttribute('role');
        byId('map-area').removeAttribute('aria-modal');
        byId('map-area').removeAttribute('aria-labelledby');
      } else if (mapOpen) {
        byId('map-area').setAttribute('role', 'dialog');
        byId('map-area').setAttribute('aria-modal', 'true');
        byId('map-area').setAttribute('aria-labelledby', 'map-heading');
      }
      renderMapDraft();
    }

    function handleMapBreakpointChange() {
      if (desktopQuery.matches && mapOpen) {
        mapOpen = false;
        mapDraftOrigin = null;
        if (mapReady) MRTMap.clearDraft();
        unlockMapBody();
      }
      updateMapVisibility();
      updateMapControls();
    }

    function openMapMode() {
      if (desktopQuery.matches) return;
      mapReturnFocus = document.activeElement;
      mapDraftOrigin = queryState.committedOrigin;
      mapOpen = true;
      if (mapReady) {
        MRTMap.closeStationChoice({ restoreFocus: false });
        MRTMap.setDraft(mapDraftOrigin ? mapDraftOrigin.id : null);
      }
      lockMapBody();
      updateMapVisibility();
      requestAnimationFrame(() => byId('map-heading').focus({ preventScroll: true }));
    }

    function closeMapMode({ focusTarget = null } = {}) {
      if (!desktopQuery.matches) {
        mapOpen = false;
        mapDraftOrigin = null;
        if (mapReady) {
          MRTMap.closeStationChoice({ restoreFocus: false });
          MRTMap.clearDraft();
          syncMapSelection();
        }
        updateMapVisibility();
        unlockMapBody();
        const target = focusTarget || mapReturnFocus || byId('map-toggle');
        mapReturnFocus = null;
        requestAnimationFrame(() => focusAndReveal(target));
      }
    }

    function confirmMapStation() {
      if (!mapDraftOrigin) return;
      const selected = mapDraftOrigin;
      if (!selectStation(selected.id)) return;
      byId('station-search-status').textContent = '已從路線圖選取 ' + selected.name_zh + '，站碼 ' + stationCodes(selected) + '。';
      closeMapMode({ focusTarget: byId('station-search') });
    }

    function cancelMapDraft() {
      mapDraftOrigin = queryState.committedOrigin;
      if (mapReady) MRTMap.setDraft(mapDraftOrigin ? mapDraftOrigin.id : null);
      renderMapDraft();
      byId('map-view-status').textContent = queryState.committedOrigin
        ? '已取消預選；出發站仍是 ' + queryState.committedOrigin.name_zh + '。'
        : '已取消預選；尚未設定出發站。';
    }

    function renderMapDraft() {
      const selection = byId('map-selection');
      if (!selection) return;
      selection.hidden = desktopQuery.matches;
      const changed = !!mapDraftOrigin && (!queryState.committedOrigin || mapDraftOrigin.id !== queryState.committedOrigin.id);
      byId('map-selection-preview').textContent = mapDraftOrigin
        ? (changed ? '預選：' : '目前出發站：') + mapDraftOrigin.name_zh + ' · ' + stationCodes(mapDraftOrigin)
        : '尚未預選站點。請在地圖點選，或改用站名搜尋。';
      byId('confirm-map-station').disabled = !mapDraftOrigin || !changed;
      byId('cancel-map-draft').disabled = !changed;
    }

    function changeMapView(action) {
      if (!mapReady) return;
      if (action === 'in') MRTMap.zoomIn();
      else if (action === 'out') MRTMap.zoomOut();
      else MRTMap.resetView();
      const state = MRTMap.getViewState();
      byId('map-view-status').textContent = action === 'reset' || state.isOverview
        ? '目前顯示完整路網。'
        : '地圖已縮放至 ' + Math.round(state.zoom * 100) + '%；可拖曳查看其他區域。';
      updateMapControls();
    }

    function updateMapControls() {
      if (!mapReady || typeof MRTMap === 'undefined') return;
      const state = MRTMap.getViewState();
      byId('map-zoom-in').disabled = state.zoom >= state.maxZoom - 0.01;
      byId('map-zoom-out').disabled = state.zoom <= state.minZoom + 0.01;
    }

    function handleMapModeKeydown(event) {
      if (desktopQuery.matches || !mapOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMapMode();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(byId('map-area').querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'))
        .filter(element => !element.hidden && element.getClientRects().length);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const currentIndex = focusable.indexOf(document.activeElement);
      if (event.shiftKey && currentIndex <= 0) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (currentIndex < 0 || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    }

    function setMapBackgroundInert(inert) {
      document.querySelectorAll('.mp-header, .mp-footer, .mp-query-skip, .mp-query-intro, #query-panel, #results-section, #about, #map-toggle')
        .forEach(element => { element.inert = inert; });
    }

    function lockMapBody() {
      if (mapBodyLocked) return;
      mapBodyScrollY = window.scrollY;
      document.body.style.top = '-' + mapBodyScrollY + 'px';
      document.body.classList.add('mp-map-mode-open');
      setMapBackgroundInert(true);
      mapBodyLocked = true;
    }

    function unlockMapBody() {
      if (!mapBodyLocked) return;
      document.body.classList.remove('mp-map-mode-open');
      setMapBackgroundInert(false);
      document.body.style.removeProperty('top');
      window.scrollTo(0, mapBodyScrollY);
      mapBodyLocked = false;
    }

    function focusAndReveal(element) {
      element.focus({ preventScroll: true });
      element.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
    }

    function handleOriginInput() {
      queryState.draftInput = byId('station-search').value;
      // Any manual edit invalidates the previous commitment, even if text is later restored.
      queryState.committedOrigin = null;
      syncOriginControl();
      queryChanged();
      clearOriginError();
      if (!composing) showStationDropdown();
    }

    function showStationDropdown({ browseAll = false } = {}) {
      const filter = queryState.draftInput.trim().toLowerCase();
      // 空白欄位聚焦時不倒出全部站點；鍵盤按下方向鍵（browseAll）才列出全部，瀏覽也可改用路線圖
      if (!filter && !browseAll) {
        closeSuggestions();
        suggestions = [];
        return;
      }
      // 完全符合站名或站碼排最前，其次是開頭符合，最後是包含；同一層維持路線順序。
      const matchRank = (group) => {
        if (!filter) return 2;
        const name = group.primary.name_zh;
        const nameEn = (group.primary.name_en || '').toLowerCase();
        const ids = group.ids.map(id => id.toLowerCase());
        if (name === filter || ids.includes(filter)) return 0;
        if (name.startsWith(filter) || nameEn.startsWith(filter)) return 1;
        if (name.includes(filter) || nameEn.includes(filter) || ids.some(id => id.includes(filter))) return 2;
        return -1;
      };
      suggestions = stationGroups.map(group => ({ group, rank: matchRank(group) }))
        .filter(item => item.rank >= 0)
        .sort((a, b) => a.rank - b.rank)
        .map(item => item.group.primary);
      activeSuggestion = -1;
      const list = byId('station-dropdown');
      list.replaceChildren();
      for (const [index, station] of suggestions.entries()) {
        const option = document.createElement('div');
        option.id = 'station-option-' + index;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.dataset.stationId = station.id;
        option.innerHTML = '<span class="mp-route-badges" aria-hidden="true">' + routeBadges(station) + '</span>' +
          '<span class="mp-suggestion-name">' + escapeHtml(station.name_zh) + '</span>' +
          '<span class="mp-suggestion-meta">' + escapeHtml([stationCodes(station), station.name_en].filter(Boolean).join(' · ')) + '</span>';
        list.append(option);
      }
      list.hidden = !suggestions.length;
      byId('station-search').setAttribute('aria-expanded', String(!list.hidden));
      byId('station-search').removeAttribute('aria-activedescendant');
      byId('station-search-status').textContent = suggestions.length
        ? '找到 ' + suggestions.length + ' 個站點，' + (coarsePointer.matches ? '點選一個即可。' : '使用上下方向鍵選擇，Enter 確認。')
        : stationsLoading ? '正在載入站點…' : allStations.length ? '找不到符合的站點，請換個站名或代碼。' : '';
    }

    function updateActiveSuggestion() {
      const options = byId('station-dropdown').children;
      Array.from(options).forEach((option, index) => option.setAttribute('aria-selected', String(index === activeSuggestion)));
      const active = options[activeSuggestion];
      if (active) {
        byId('station-search').setAttribute('aria-activedescendant', active.id);
        active.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    }

    function closeSuggestions() {
      byId('station-dropdown').hidden = true;
      byId('station-search').setAttribute('aria-expanded', 'false');
      byId('station-search').removeAttribute('aria-activedescendant');
      activeSuggestion = -1;
      byId('station-search-status').textContent = '';
    }

    function selectStation(id) {
      // 任何站碼（含網址的 from=R10、地圖選到的站碼）都換成同一實體站的代表站碼
      const station = primaryStation(id);
      if (!station) return false;
      queryState.committedOrigin = station;
      queryState.draftInput = station.name_zh;
      byId('station-search').value = queryState.draftInput;
      closeSuggestions();
      syncOriginControl();
      clearOriginError();
      queryChanged();
      byId('station-search-status').textContent = '已選取 ' + station.name_zh + '，站碼 ' + stationCodes(station) + '。';
      return true;
    }

    function clearStation() {
      queryState.draftInput = '';
      queryState.committedOrigin = null;
      byId('station-search').value = '';
      syncOriginControl();
      clearOriginError();
      queryChanged();
      byId('station-search').focus({ preventScroll: true });
      closeSuggestions();
      byId('station-search-status').textContent = '已清除出發站。';
    }

    function syncOriginControl() {
      const station = queryState.committedOrigin;
      byId('selected-station-id').value = station ? station.id : '';
      byId('clear-station').disabled = !queryState.draftInput && !station;
      const badge = byId('selected-station-badge');
      badge.replaceChildren();
      badge.hidden = !station;
      if (station) {
        const label = document.createElement('span');
        label.textContent = '已選：' + station.name_zh + ' · ' + stationCodes(station);
        const link = document.createElement('a');
        link.href = '/station/' + encodeURIComponent(station.id);
        link.textContent = '站點詳情';
        badge.append(label, link);
      }
      syncMapSelection();
    }

    function syncMapSelection() {
      if (!mapReady) return;
      if (queryState.committedOrigin) MRTMap.setSelected(queryState.committedOrigin.id);
      else MRTMap.clearSelected();
    }

    function clearOriginError() {
      byId('origin-error').hidden = true;
      byId('origin-error').textContent = '';
      byId('station-search').removeAttribute('aria-invalid');
    }

    // 使用者打完站名直接送出時：完全符合站名或站碼、或只剩一個候選，就直接當作選取；
    // 否則依情況給出具體錯誤，而不是一律要求「請輸入站名」。
    function commitTypedOrigin() {
      const typed = queryState.draftInput.trim();
      if (!typed) {
        showOriginError('請輸入出發站，或從路線圖選一站。');
        return false;
      }
      const lower = typed.toLowerCase();
      const exact = stationGroups.find(group => group.primary.name_zh === typed || group.ids.some(id => id.toLowerCase() === lower));
      const partial = stationGroups.filter(group => group.primary.name_zh.includes(typed)
        || (group.primary.name_en || '').toLowerCase().includes(lower) || group.ids.some(id => id.toLowerCase().includes(lower)));
      const match = exact || (partial.length === 1 ? partial[0] : null);
      if (match) return selectStation(match.primary.id);
      showOriginError(partial.length
        ? '「' + typed + '」符合 ' + partial.length + ' 個站點，請從清單選一站。'
        : '找不到「' + typed + '」，請換個站名或站碼。');
      return false;
    }

    function showOriginError(message) {
      byId('origin-error').textContent = message;
      byId('origin-error').hidden = false;
      byId('station-search').setAttribute('aria-invalid', 'true');
      closeSuggestions();
      suppressFocusSuggestions = document.activeElement !== byId('station-search');
      byId('station-search').focus({ preventScroll: true });
      // 捲到整個出發站欄位（含標籤與錯誤訊息），並保留 sticky header 的高度
      byId('origin-field').scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
    }

    function matchesDraft(snapshot) {
      return !!snapshot && !!queryState.committedOrigin
        && snapshot.from_station.id === queryState.committedOrigin.id
        && snapshot.time_period === queryState.draftQuery.timePeriod
        && snapshot.preference === queryState.draftQuery.preference
        && snapshot.range_mode === queryState.draftQuery.rangeMode
        && snapshot.month_value === (queryState.draftQuery.monthValue || '')
        && snapshot.year_value === (queryState.draftQuery.yearValue || '')
        && snapshot.holiday_event_key === (queryState.draftQuery.holidayEventKey || '')
        && snapshot.holiday_year_value === (queryState.draftQuery.holidayYearValue || '');
    }

    function queryChanged() {
      const request = queryState.currentRequest;
      if (request && !matchesDraft(request.snapshot)) {
        queryState.currentRequest = null;
        clearTimeout(request.timeout);
        request.controller.abort();
        queryState.phase = 'idle';
        byId('query-status').textContent = '條件已變更，先前查詢已取消。';
      }
      updateRangeSummary();
      const changed = !!queryState.submittedQuery && !matchesDraft(queryState.submittedQuery);
      byId('query-changed').hidden = !changed;
      byId('results-stale-note').hidden = !changed;
      byId('query-error').hidden = true;
      updateSubmitState();
    }

    function updateSubmitState() {
      const loading = !!queryState.currentRequest;
      byId('recommend-btn').setAttribute('aria-busy', String(loading));
      byId('recommend-btn').disabled = loading;
      byId('recommend-btn').textContent = loading ? '正在查詢…' : '查看推薦';
      byId('retry-recommend').disabled = loading;
    }

    function clearResults() {
      ['recommendations-list', 'query-summary', 'metadata-section', 'score-legend', 'results-map-canvas'].forEach(id => byId(id).replaceChildren());
      resultsMapArgs = null;
      byId('results-map').hidden = true;
      byId('results-section').classList.add('hidden');
      byId('results-stale-note').hidden = true;
    }

    async function submitRecommendation() {
      if (composing || compositionJustEnded) return;
      if (!queryState.committedOrigin && !commitTypedOrigin()) return;
      const rangeMode = queryState.draftQuery.rangeMode;
      if (rangeMode === 'year' && !queryState.draftQuery.yearValue) {
        byId('range-mode-error').textContent = '目前沒有完整年度資料可用，請改選月份查詢。';
        byId('range-mode-error').hidden = false;
        byId('range-field').open = true;
        focusAndReveal(byId('sel-data-year'));
        return;
      }
      if (rangeMode === 'holiday' && (!queryState.draftQuery.holidayEventKey || !queryState.draftQuery.holidayYearValue)) {
        byId('range-mode-error').textContent = '目前沒有完整連假資料可用，請改選月份或年度查詢。';
        byId('range-mode-error').hidden = false;
        byId('range-field').open = true;
        focusAndReveal(byId('sel-data-holiday-event'));
        return;
      }
      if (queryState.currentRequest && matchesDraft(queryState.currentRequest.snapshot)) return;
      closeSuggestions();
      clearOriginError();
      byId('range-mode-error').hidden = true;
      const timeControl = byId('time-period-options');
      const checkedPreference = document.querySelector('input[name="preference"]:checked');
      const monthValue = queryState.draftQuery.monthValue || '';
      const yearValue = queryState.draftQuery.yearValue || '';
      const holidayEventKey = queryState.draftQuery.holidayEventKey || '';
      const holidayYearValue = queryState.draftQuery.holidayYearValue || '';
      const [reqYear, reqMonth] = rangeMode === 'month' && monthValue ? monthValue.split('-').map(Number) : [null, null];
      const requestedYearForYearMode = rangeMode === 'year' && yearValue ? Number(yearValue) : null;
      const requestedYearForHolidayMode = rangeMode === 'holiday' && holidayYearValue ? Number(holidayYearValue) : null;
      const snapshot = Object.freeze({
        from_station: Object.freeze({ id: queryState.committedOrigin.id, name: queryState.committedOrigin.name_zh }),
        time_period: queryState.draftQuery.timePeriod,
        time_period_label: timeControl.selectedOptions[0].textContent,
        preference: queryState.draftQuery.preference,
        preference_label: checkedPreference.nextElementSibling.textContent,
        range_mode: rangeMode,
        month_value: monthValue,
        year_value: yearValue,
        holiday_event_key: holidayEventKey,
        holiday_year_value: holidayYearValue,
        requested_year: rangeMode === 'year' ? requestedYearForYearMode : rangeMode === 'holiday' ? requestedYearForHolidayMode : reqYear,
        requested_month: rangeMode === 'month' ? reqMonth : null,
        requested_event_key: rangeMode === 'holiday' ? holidayEventKey : null,
        top_n: 5
      });
      const request = { id: ++queryState.requestSequence, snapshot, controller: new AbortController(), timeout: null, timedOut: false };
      queryState.currentRequest = request;
      queryState.submittedQuery = snapshot;
      queryState.phase = 'loading';
      clearResults();
      byId('query-error').hidden = true;
      byId('query-changed').hidden = true;
      byId('query-status').textContent = '正在查詢推薦站點…';
      updateSubmitState();
      request.timeout = setTimeout(() => { request.timedOut = true; request.controller.abort(); }, 20000);
      const isCurrent = () => queryState.currentRequest === request && matchesDraft(snapshot);
      try {
        const params = new URLSearchParams({ from: snapshot.from_station.id, time_period: snapshot.time_period, preference: snapshot.preference, model: offlineMode ? 'diverse' : 'trial', top_n: String(snapshot.top_n) });
        if (offlineMode) params.set('places', '1'); // 舊的離線檔只有 diverse 結果
        if (snapshot.range_mode === 'holiday' && snapshot.requested_event_key && snapshot.requested_year != null) {
          params.set('range_type', 'holiday');
          params.set('event_key', snapshot.requested_event_key);
          params.set('year', String(snapshot.requested_year));
        } else if (snapshot.range_mode === 'year' && snapshot.requested_year != null) {
          params.set('range_type', 'year');
          params.set('year', String(snapshot.requested_year));
        } else if (snapshot.requested_year != null && snapshot.requested_month != null) {
          params.set('year', String(snapshot.requested_year));
          params.set('month', String(snapshot.requested_month));
        }
        const response = await homeRequest('/api/recommend?' + params, { signal: request.controller.signal });
        const data = await response.json();
        if (!isCurrent()) return;
        if (response.status === 404 && data && data.error) throw new Error(data.error, { cause: 'not-found' });
        if (!response.ok || !data.success || !Array.isArray(data.recommendations)) throw new Error('Recommendation unavailable');
        renderResults(data, snapshot);
        queryState.phase = data.recommendations.length ? 'success' : 'empty';
        // 名次只標在結果旁的路網縮圖；上方大地圖專心當「選出發站」工具，避免兩張地圖都標名次
        byId('query-status').textContent = data.recommendations.length ? '已找到 ' + data.recommendations.length + ' 個推薦站點。' : '這次查詢沒有推薦結果。';
        focusAndReveal(byId('results-heading'));
      } catch (error) {
        if (!isCurrent()) return;
        clearResults();
        queryState.phase = 'error';
        byId('query-status').textContent = '';
        byId('query-error').hidden = false;
        byId('query-error-message').textContent = offlineMode
          ? (error?.cause === 'not-found' ? error.message : '推薦資料無法讀取，請重試或使用新版瀏覽器。')
          : error && error.cause === 'not-found'
          ? error.message + (snapshot.range_mode === 'holiday' ? '，請改選其他連假或年份。' : snapshot.range_mode === 'year' ? '，請改選其他年度。' : '，請改選其他月份。')
          : request.timedOut
            ? '查詢等候時間較長，條件已保留，請重試。'
            : '暫時無法取得推薦，條件已保留。請確認連線後重試。';
      } finally {
        clearTimeout(request.timeout);
        if (queryState.currentRequest === request) {
          queryState.currentRequest = null;
          updateSubmitState();
        }
      }
    }

    // ============================================================
    // 結果渲染
    // ============================================================
    // Presentation only: ranking and all numerical values remain owned by the API.
    function numberText(value, digits = 2) {
      return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '未知';
    }

    const ROUTE_NAMES = { BL: '板南線', R: '淡水信義線', G: '松山新店線', O: '中和新蘆線', BR: '文湖線', Y: '環狀線' };
    function routeBadges(station) {
      let transfers = [];
      try { transfers = Array.isArray(station.transfer_lines) ? station.transfer_lines : JSON.parse(station.transfer_lines || '[]'); } catch (_) { /* Unknown transfer data stays unknown. */ }
      const codes = [...new Set([station.line, ...(Array.isArray(transfers) ? transfers : [])])].filter(code => Object.hasOwn(ROUTE_NAMES, code));
      return codes.length ? codes.map(code => '<span class="mp-route-badge" data-route="' + code + '" aria-label="' + code + ' ' + ROUTE_NAMES[code] + '">' + code + '</span>').join('') : '<span class="mp-route-unknown">路線未知</span>';
    }

    function stationReason(rec, snapshot) {
      // Match only the exact legacy reason prefixes emitted by recommender.ts.
      // No broad Unicode/emoji removal, and no parsing unverified travel estimates.
      const icons = { attraction: '🏛️', food: '🍜', shopping: '🛍️', nightlife: '🌙', family: '👨‍👩‍👧‍👦' };
      const prefix = icons[snapshot.preference] + ' ' + snapshot.preference_label + '匹配度 ';
      const reason = (Array.isArray(rec.reasons) ? rec.reasons : []).find(reason => typeof reason === 'string' && reason.startsWith(prefix));
      if (reason && reason.includes('：')) return snapshot.preference_label + '：' + reason.slice(reason.indexOf('：') + 1);
      const tags = (Array.isArray(rec.tags) ? rec.tags : []).filter(tag => typeof tag === 'string');
      return tags.length ? '站點標籤：' + tags.join('、') + '。可從這些特色開始探索。' : '目前缺少具體站點特色說明，可展開評分依據了解排序。';
    }

    function nearbyList(rec, first) {
      if (!Array.isArray(rec.nearby)) return '';
      if (!rec.nearby.length) return '<p class="mp-data-limit">目前沒有符合此時段和偏好的地點資料，可試試其他時段。</p>';
      const point = xy => Array.isArray(xy) && xy.length === 2 && xy.every(Number.isFinite)
        && xy[0] > 24 && xy[0] < 26 && xy[1] > 121 && xy[1] < 123;
      const weekdays = {Mo:'週一',Tu:'週二',We:'週三',Th:'週四',Fr:'週五',Sa:'週六',Su:'週日',PH:'國定假日',off:'休息',closed:'休息'};
      const hoursLabel = text => text === '24/7' ? '每天 24 小時' : text
        .replace(/Mo-Su/g,'每天')
        .replace(/Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed/g, word => weekdays[word])
        .replace(/-(2[4-9]|30):([0-5][0-9])/g, (_,h,m) => '–次日' + String(Number(h)-24).padStart(2,'0') + ':' + m);
      const items = rec.nearby.map(place => {
        const hours = place.opening_hours
          ? (place.hours_status === 'overlap' ? escapeHtml(hoursLabel(place.opening_hours))
             : escapeHtml(place.opening_hours) + '（未判讀時段）')
          : '時間未提供';
        const cuisine = Array.isArray(place.cuisine) ? place.cuisine.map(escapeHtml) : [];
        const tags = [escapeHtml(place.kind), ...cuisine].join(' · ');
        const source = place.source === 'tourism' ? '觀光署' : 'OSM';
        const directions = point(place.position) && point(place.exit_position);
        const exit = place.exit_code ? escapeHtml(place.exit_code) + ' 出口' : '出口未編號';
        const route = directions ? new URLSearchParams({
          api:'1', origin:place.exit_position.join(','), destination:place.position.join(','), travelmode:'walking'
        }) : null;
        const link = route ? '<a class="mp-place-route" href="https://www.google.com/maps/dir/?' +
          escapeHtml(route.toString()) + '" target="_blank" rel="noopener noreferrer" aria-label="用 Google 地圖開啟步行路線到' +
          escapeHtml(place.name) + '（另開分頁）">步行導航 ↗</a>' : '';
        return '<li><div><b>' + escapeHtml(place.name) + '</b><small>' + tags +
          '</small></div>' + link + '<strong>' + (directions ? exit + ' · ' : '') + '直線約 ' +
          Math.max(1, Math.round(place.nearest_exit_m)) + ' 公尺</strong><small>' + source + ' · ' + hours + '</small></li>';
      }).join('');
      const note = rec.nearby.some(p => point(p.exit_position) && point(p.position))
        ? '點「步行導航」才會連到 Google 地圖，傳送出口和目的地座標。最近出口按直線估算，可能不是最佳步行路線。'
        : '距離按最近出口直線估算。';
      return '<details class="mp-nearby"' + (first ? ' open' : '') + '><summary>到站後去哪裡？<span>' +
        rec.nearby.length + ' 個地點</span></summary><ul>' + items +
        '</ul><p>' + note + ' 營業時間與場次請再確認。未判讀的時間依原文顯示。</p></details>';
    }

    // 兩套公式共用同一組欄位，名稱依本次回應的公式顯示。
    let scoreModel = 'fixed';
    const partName = key => scoreModel === 'trial'
      ? ({ popularity: '時段熱度', connectivity: '特別常去', preference_match: '偏好', travel_cost: '旅行成本' })[key]
      : ({ popularity: '熱門度', connectivity: '人流連結', preference_match: '偏好', travel_cost: '旅行成本' })[key];

    function scoreEvidence(rec) {
      const breakdown = rec.score_breakdown || {};
      const dimensions = [['popularity', scoreModel === 'trial' ? '時段熱度（這個時段 ÷ 六時段平均）' : '熱門度（PageRank）'], ['connectivity', partName('connectivity')], ['preference_match', '偏好'], ['travel_cost', '旅行成本']];
      return dimensions.map(([key, label]) => {
        if (key === 'connectivity' && ['no_pair', 'no_origin'].includes(rec.flow_status)) {
          return '<div class="mp-evidence-row"><h4>' + partName(key) + '</h4><p>缺少這段旅次的觀測資料，本項不加分。不能據此判斷旅客多寡。</p></div>';
        }
        const dim = breakdown[key] || {};
        if (scoreModel === 'trial' && dim.raw === null) {
          return '<div class="mp-evidence-row"><h4>' + label + '</h4><p>資料不足，本項不加分。</p></div>';
        }
        const contribution = typeof dim.weighted === 'number' && Number.isFinite(dim.weighted)
          ? (dim.weighted === 0 ? '0.0000' : (key === 'travel_cost' ? '−' : '+') + numberText(dim.weighted, 4)) : '未知';
        return '<div class="mp-evidence-row"><h4>' + label + '</h4><dl>' +
          '<div><dt>原始值</dt><dd>' + numberText(dim.raw, 4) + '</dd></div>' +
          '<div><dt>' + (key === 'preference_match' ? '偏好評分（0–1）' : '換算值（0–1）') + '</dt><dd>' + numberText(dim.normalized) + '</dd></div>' +
          '<div><dt>權重</dt><dd>' + numberText(dim.weight) + '</dd></div>' +
          '<div><dt>加權分數</dt><dd>' + contribution + '</dd></div></dl></div>';
      }).join('');
    }

    function selectionNote(rec) {
      const evidence = rec.place_evidence;
      if (!evidence || rec.rank === 1) return '';
      const comparison = evidence.max_overlap === null
        ? '地點樣本不足，按最大重疊保守計算'
        : '與已選站點的地點重疊最高約 ' + Math.round(evidence.max_overlap * 100) + '%';
      return '<p>基礎排名第 ' + escapeHtml(evidence.base_rank) + '。' + comparison +
        '。基礎分扣除重疊調整後，本輪選站分為 ' + numberText(evidence.selection_score, 4) + '。</p>';
    }

    // 結果卡的「主要加分」與分數組成條：只呈現 API 回傳的 score_breakdown，不在前端重新計分。
    const SCORE_PARTS = [['popularity', '熱門度', 'pr'], ['connectivity', '人流連結', 'flow'], ['preference_match', '偏好', 'pref']];

    function weightedOf(rec, key) {
      const value = rec.score_breakdown?.[key]?.weighted;
      return typeof value === 'number' && Number.isFinite(value) ? value : 0;
    }

    function leadReason(rec, snapshot) {
      if (rec.place_evidence?.count === 0) return '地點樣本不足，偏好暫採中間分數。';
      const phrases = {
        popularity: String(snapshot.time_period_label || '').split(' ')[0] + (scoreModel === 'trial' ? '比平常熱門' : '熱門度'),
        connectivity: scoreModel === 'trial' ? '從' + snapshot.from_station.name + '特別常去' : '與' + snapshot.from_station.name + '的人流連結',
        preference_match: snapshot.preference === 'all' ? '整體站點特色' : '「' + snapshot.preference_label + '」偏好',
      };
      const ranked = SCORE_PARTS.map(([key]) => [key, weightedOf(rec, key)]).sort((a, b) => b[1] - a[1]);
      if (ranked[0][1] <= 0) return null;
      // 與最大項差距在一成以內的項目一起列出，避免把幾乎同分的因素說成唯一原因
      const lead = ranked.filter(([, value]) => value > 0 && value >= ranked[0][1] * 0.9);
      return '主要加分：' + lead.map(([key]) => phrases[key]).join('、');
    }

    function scoreBar(rec) {
      // 滿格＝三項加分權重總和（最高可能分數），五張卡共用同一尺度，可以直接比較長短與組成
      const max = SCORE_PARTS.reduce((sum, [key]) => sum + (rec.score_breakdown?.[key]?.weight || 0), 0) || 1;
      const segments = SCORE_PARTS.map(([key, , part]) => {
        const value = weightedOf(rec, key);
        return value > 0 ? '<span class="mp-score-seg" data-part="' + part + '" style="width:' + Math.min(100, value / max * 100).toFixed(1) + '%"></span>' : '';
      }).join('');
      const cost = weightedOf(rec, 'travel_cost');
      const label = '分數組成：' + SCORE_PARTS.map(([key]) => partName(key) + ' +' + numberText(weightedOf(rec, key))).join('、') + (cost > 0 ? '；旅行成本 −' + numberText(cost) : '');
      return '<div class="mp-score-bar" role="img" aria-label="' + escapeHtml(label) + '">' + segments + '</div>';
    }

    function detailContextHref(stationId, snapshot) {
      const params = new URLSearchParams({
        context: 'recommendation',
        from: snapshot.from_station.id,
        time_period: snapshot.time_period,
        preference: snapshot.preference
      });
      // 把本次推薦用的資料範圍一起帶進 Detail 的 deep link，讓「回本次推薦」與 Detail 頁的
      // 連假／年度／月度證據能維持同一個 temporal context，而不是每次都悄悄退回月模式。
      if (snapshot.range_mode === 'holiday' && snapshot.requested_event_key && snapshot.requested_year != null) {
        params.set('range_type', 'holiday');
        params.set('event_key', snapshot.requested_event_key);
        params.set('year', String(snapshot.requested_year));
      } else if (snapshot.range_mode === 'year' && snapshot.requested_year != null) {
        params.set('range_type', 'year');
        params.set('year', String(snapshot.requested_year));
      } else if (snapshot.requested_year != null && snapshot.requested_month != null) {
        params.set('year', String(snapshot.requested_year));
        params.set('month', String(snapshot.requested_month));
      }
      return '/station/' + encodeURIComponent(stationId) + '?' + params.toString();
    }

    // 符合偏好的站不足三個時說明原因，不拿低分的站補滿。
    function fewNote(meta, snapshot) {
      const n = meta.eligible_stations;
      if (meta.model !== 'trial' || typeof n !== 'number' || n >= 3) return '';
      const label = escapeHtml(snapshot.preference_label);
      return (n ? '從這裡出發，符合「' + label + '」的站只有 ' + n + ' 個，所以沒有列滿。' : '從這裡出發，目前沒有符合「' + label + '」的站。') +
        '只列偏好分數達 0.6 的站，其他站沒有拿來湊數。可以改選其他偏好或「不限」。';
    }

    function renderResults(data, snapshot) {
      const recs = data.recommendations;
      const meta = data.metadata || {};
      scoreModel = meta.model || 'fixed';
      const few = fewNote(meta, snapshot);
      // 資料範圍一律取自 API 回應的確認後 metadata（range_type/range_label），不使用送出時的
      // 草稿選擇——避免條件變更後（例如月份/年度互換）舊結果被誤認為屬於新的範圍。
      const actualRangeLabel = typeof meta.range_label === 'string' && meta.range_label.trim() ? meta.range_label.trim() : null;
      const rangeText = meta.data_source === 'real'
        ? (actualRangeLabel || '資料範圍未知')
        : meta.data_source === 'synthetic' ? '合成示範資料（無日期範圍）' : '未知';
      byId('results-section').classList.remove('hidden');
      byId('results-heading').textContent = recs.length ? '本次推薦結果' : '目前沒有推薦結果';
      byId('query-summary').innerHTML = '<dl class="mp-query-summary"><div><dt>出發站</dt><dd>' + escapeHtml(snapshot.from_station.name) + ' <span>' + escapeHtml(stationCodes({ id: snapshot.from_station.id })) + '</span></dd></div><div><dt>時段</dt><dd>' + escapeHtml(snapshot.time_period_label) + '</dd></div><div><dt>偏好</dt><dd>' + escapeHtml(snapshot.preference_label) + '</dd></div><div><dt>資料範圍</dt><dd>' + escapeHtml(rangeText) + '</dd></div></dl>';
      if (!recs.length) {
        byId('recommendations-list').innerHTML = '<li class="mp-query-empty">${iconUse('search-x')}<span>' + (few || '這組條件目前沒有推薦站點。請修改時段、偏好或出發站後再查詢。') + '</span></li>';
        renderResultsMap(snapshot, []);
        return;
      }
      renderMetadata(meta, snapshot.preference, snapshot.from_station.id);
      if (few) byId('metadata-section').insertAdjacentHTML('afterbegin', '<p class="mp-query-notice" id="few-stations">' + few + '</p>');
      byId('recommendations-list').innerHTML = recs.map((rec, index) => {
        const station = rec.station || {};
        const lead = leadReason(rec, snapshot);
        return '<li class="mp-recommendation' + (index === 0 ? ' mp-recommendation-first' : '') + '" value="' + escapeHtml(rec.rank) + '">' +
          '<div class="mp-rec-rank" aria-label="第 ' + escapeHtml(rec.rank) + ' 名">' + escapeHtml(rec.rank) + '</div>' +
          '<article aria-labelledby="rec-name-' + index + '"><div class="mp-rec-head"><div class="mp-rec-station">' +
          '<div class="mp-route-badges">' + routeBadges(station) + '</div><h3 id="rec-name-' + index + '">' + escapeHtml(station.name_zh || '站名未知') + '</h3>' +
          '<p class="mp-rec-station-meta">' + escapeHtml(station.id ? stationCodes(station) : '站碼未知') + (station.district ? ' · ' + escapeHtml(station.district) : '') + '</p></div>' +
          '<p class="mp-rec-score"><strong>' + numberText(rec.total_score) + '</strong><span>' + (rec.place_evidence ? '基礎分數' : '排序分數') + '</span></p></div>' +
          (rec.flow_status === 'no_pair' ? '<p class="mp-data-limit">這兩站之間沒有可用的人流紀錄，連結項目未加分。</p>' : '') +
          (lead ? '<p class="mp-rec-lead">' + escapeHtml(lead) + '</p>' : '') + scoreBar(rec) +
          '<p class="mp-rec-station-meta">' + escapeHtml(rec.trip?.label || '路網資料不足') + '</p>' +
          '<p class="mp-rec-reason">' + escapeHtml(stationReason(rec, snapshot)) + '</p>' +
          nearbyList(rec, index === 0) +
          (offlineMode ? '' : '<a class="mp-text-link mp-rec-detail mp-icon-link" href="' + escapeHtml(detailContextHref(station.id, snapshot)) + '">查看' + escapeHtml(station.name_zh || '站點') + '詳情${iconUse('arrow-right', 16)}</a>') +
          '<details class="mp-score-evidence"><summary>${iconUse('chevron-down', 18, 'mp-disclosure-icon')}<span>查看評分依據</span></summary><p>各項的原始值、換算值與權重。' + partName('connectivity') + '是本次候選之間的相對值，不是旅客前往機率。</p>' + scoreEvidence(rec) +
          selectionNote(rec) + '<p>' + (scoreModel === 'trial' ? '三項加分扣除旅行成本，名次依四捨五入前的分數排列。' : '三項加分扣除旅行成本後取兩位小數。') + '計算細節見<a href="/method">推薦方法</a>。</p></details></article></li>';
      }).join('');
      renderResultsMap(snapshot, recs);
    }

    // 結果路網縮圖：沿用主路線圖的路網資料，只亮出發站與推薦站；尺寸改變時重畫，維持標記與字級大小
    let resultsMapArgs = null;
    let resultsMapObserver = null;
    function renderResultsMap(snapshot, recs) {
      resultsMapArgs = recs.length ? [snapshot, recs] : null;
      const figure = byId('results-map');
      if (!resultsMapArgs || typeof MRTMap === 'undefined' || typeof MRTMap.renderSnapshot !== 'function') {
        figure.hidden = true;
        return;
      }
      figure.hidden = false;
      const ok = MRTMap.renderSnapshot('results-map-canvas', snapshot.from_station.id, recs.map(rec => rec.station?.id));
      figure.hidden = !ok;
      if (!ok) return;
      const label = '路網示意：從' + snapshot.from_station.name + '出發；' + recs.map(rec => rec.rank + ' ' + (rec.station?.name_zh || '站名未知')).join('、') + '。';
      byId('results-map-canvas').querySelector('svg').setAttribute('aria-label', label);
      if (!resultsMapObserver && typeof ResizeObserver !== 'undefined') {
        let lastWidth = byId('results-map-canvas').clientWidth;
        resultsMapObserver = new ResizeObserver(() => {
          const width = byId('results-map-canvas').clientWidth;
          if (!resultsMapArgs || !width || Math.abs(width - lastWidth) < 8) return;
          lastWidth = width;
          renderResultsMap(...resultsMapArgs);
        });
        resultsMapObserver.observe(byId('results-map-canvas'));
      }
    }

    function renderMetadata(meta, preference, fromId) {
      const rangeSentence = meta.range_type === 'holiday' && meta.range && meta.range.year
        ? '依 ' + meta.range.year + ' ' + (meta.range.event_name || meta.range_label || '') + '連假旅運資料（' + meta.range.start_date + ' ～ ' + meta.range.end_date + '）'
        : meta.range_type === 'year' && meta.range && meta.range.year
        ? '依 ' + meta.range.year + ' 全年度旅運資料'
        : (typeof meta.range_label === 'string' && meta.range_label.trim() ? '依 ' + meta.range_label.trim() + ' 旅運資料' : null);
      let source = '資料來源未知；資料範圍未知。';
      if (meta.data_source === 'real') source = rangeSentence || '使用旅運資料；資料範圍未知。';
      else if (meta.data_source === 'synthetic') source = '使用合成示範資料；不代表實際旅運觀測。';
      else if (rangeSentence) source = '資料來源未知；API 標示範圍：' + rangeSentence.replace(/^依 /, '') + '。';
      if (offlineMode) source = '${hosted ? '歷史月份試算' : '本機離線試算'} · ' + source;
      if (hostedMode) source += '。地點採 2026 年 12 月 12 日快照，未還原當月店家。精選月份使用修正後的人流資料，與完整查詢的版本可能不同。';
      if (offlineMode && fromId === 'R01') source += '。廣慈／奉天宮在這個月份尚未通車，僅供試算';
      if (meta.origin_flow_available === false) source += '。這個時段缺少出發站人流，所有站的' + partName('connectivity') + '都未加分。';
      if (meta.data_source === 'real') source += scoreModel === 'trial' ? (source.endsWith('。') ? '' : '。') + '沒有抵達紀錄的環狀線車站視為資料不足。' : ' 部分環狀線車站可能缺少抵達紀錄，熱門度可能偏低。';
      const profileNote = meta.model === 'diverse'
        ? (preference !== 'all' ? '優先考慮你的偏好與交通便利性。保留第一名，其餘名次會優先選擇周邊地點較少重複的站，因此基礎分數可能較高卻排在後面。' : '不限偏好時，採用五類周邊地點的平均分數。')
          + ' 地點資料取自 ' + escapeHtml(meta.profile_version) + ' 北捷出口與 <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>。地點清單另含觀光署景點與晚間娛樂場所，不計入選站分數，未確認即時營業。'
        : meta.model === 'trial' ? (preference === 'all' ? '「不限」取五種車站特色分數的平均，不設門檻。' : '只列偏好分數達 0.6 的站。') + '車站特色分數由人工設定，尚未逐筆查證。'
        : '偏好特色來自既有站點標籤。';
      byId('metadata-section').innerHTML = '<div class="mp-data-note"><p>' + escapeHtml(source) + '</p><p>' + profileNote + '</p><p>站數與轉乘依固定路網估算，未計候車、步行時間或臨時營運調整。</p></div>' +
        '<p class="mp-score-note">長條是三項加分，滿格為最高可能分數；旅行成本另從總分扣除。分數只用來比較這次的候選站。<a href="/method">了解推薦方法</a></p>';
      byId('score-legend').innerHTML = SCORE_PARTS.map(([key, , part]) => '<span data-part="' + part + '">' + partName(key) + '</span>').join('');
    }
  </script>
</body>
</html>`;
}


// ============================================================
// 站點詳情頁
// ============================================================
function renderStationDetailPage(stationId: string): string {
  return `${htmlHead('站點詳情 — MetroPulse')}
<body class="mp-detail mp-font mp-page antialiased">
  <a class="mp-skip-link" href="#main-content">跳至站點內容</a>
  ${htmlNav('detail', 'light')}

  <main class="mp-detail-shell mp-container" id="main-content">
    <nav class="mp-context-nav" aria-label="返回推薦">
      <a id="detail-back-link" class="mp-text-link" href="/">返回開始推薦</a>
    </nav>
    <div id="detail-loading" class="mp-page-state" role="status" aria-live="polite">
      <div class="spinner mx-auto mb-4"></div>
      <p>正在載入站點資料…</p>
    </div>
    <div id="detail-error" class="mp-page-state mp-page-state-error" role="alert" hidden>
      <h1 class="mp-state-heading">${iconUse('alert')}<span id="detail-error-title">站點資料暫時無法載入</span></h1>
      <p id="detail-error-message">請稍後再試，或返回推薦頁。</p>
      <button type="button" id="detail-retry" class="mp-btn-secondary">${iconUse('refresh')}<span>重新載入</span></button>
    </div>
    <div id="detail-content" class="hidden"></div>
  </main>

  ${htmlFooter()}

  <script>
    const STATION_ID = ${JSON.stringify(stationId).replace(/</g, '\\u003c')};
    const ROUTE_NAMES = { BL:'板南線', R:'淡水信義線', G:'松山新店線', O:'中和新蘆線', BR:'文湖線', Y:'環狀線' };
    const PERIOD_LABELS = {
      morning_peak:'晨峰 07:00–09:00', morning:'上午 09:00–12:00', noon:'午間 12:00–14:00',
      afternoon:'下午 14:00–17:00', evening_peak:'晚峰 17:00–19:00', night:'夜間 19:00–23:00'
    };
    const PREFERENCE_LABELS = { all:'不限', attraction:'景點', food:'美食', shopping:'購物', nightlife:'夜生活', family:'親子' };
    const VALID_PERIODS = new Set(Object.keys(PERIOD_LABELS));
    const VALID_PREFERENCES = new Set(Object.keys(PREFERENCE_LABELS));
    const recommendationContext = readRecommendationContext();
    let prChart = null;
    let radarChart = null;
    let detailLoadId = 0;

    document.addEventListener('DOMContentLoaded', () => {
      configureDetailNavigation();
      document.getElementById('detail-retry').addEventListener('click', loadStationDetail);
      loadStationDetail();
    });

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
    }

    function readRecommendationContext() {
      const params = new URLSearchParams(window.location.search);
      const from = params.get('from');
      const timePeriod = params.get('time_period');
      const preference = params.get('preference');
      if (params.get('context') !== 'recommendation' || !/^[A-Z]+\\d{1,2}[A-Z]?$/.test(from || '') || !VALID_PERIODS.has(timePeriod) || !VALID_PREFERENCES.has(preference)) return null;
      // range context 是選填的：解析失敗就當作沒有帶（等同既有 month-mode 預設行為），不擋整個 context。
      const rangeTypeParam = params.get('range_type');
      const yearParam = params.get('year');
      const monthParam = params.get('month');
      const eventKeyParam = params.get('event_key');
      let rangeType = null, year = null, month = null, eventKey = null;
      if (rangeTypeParam === 'holiday' && /^\\d{4}$/.test(yearParam || '') && eventKeyParam) {
        rangeType = 'holiday';
        year = Number(yearParam);
        eventKey = eventKeyParam;
      } else if (rangeTypeParam === 'year' && /^\\d{4}$/.test(yearParam || '')) {
        rangeType = 'year';
        year = Number(yearParam);
      } else if (/^\\d{4}$/.test(yearParam || '') && /^(0?[1-9]|1[0-2])$/.test(monthParam || '')) {
        rangeType = 'month';
        year = Number(yearParam);
        month = Number(monthParam);
      }
      return Object.freeze({ from, timePeriod, preference, rangeType, year, month, eventKey });
    }

    function homeQueryUrl(from, restore) {
      const params = new URLSearchParams({ from });
      if (recommendationContext) {
        params.set('time_period', recommendationContext.timePeriod);
        params.set('preference', recommendationContext.preference);
        if (recommendationContext.rangeType === 'holiday') {
          params.set('range_type', 'holiday');
          params.set('event_key', recommendationContext.eventKey);
          params.set('year', String(recommendationContext.year));
        } else if (recommendationContext.rangeType === 'year') {
          params.set('range_type', 'year');
          params.set('year', String(recommendationContext.year));
        } else if (recommendationContext.rangeType === 'month') {
          params.set('year', String(recommendationContext.year));
          params.set('month', String(recommendationContext.month));
        }
        if (restore) params.set('restore', 'recommendations');
      }
      return '${staticHome ? '/full' : '/'}?' + params.toString() + (restore ? '#results-section' : '');
    }

    function configureDetailNavigation() {
      const back = document.getElementById('detail-back-link');
      if (recommendationContext) {
        back.href = homeQueryUrl(recommendationContext.from, true);
        back.textContent = '返回本次推薦';
      }
    }

    async function fetchJson(url) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch(url, { signal: controller.signal });
        let data = null;
        try { data = await response.json(); } catch (_) { /* handled below */ }
        if (!response.ok || !data?.success) {
          const error = new Error(data?.error || '資料服務暫時無法使用');
          error.status = response.status;
          throw error;
        }
        return data;
      } catch (error) {
        if (controller.signal.aborted) throw new Error('資料查詢逾時，請重新載入');
        throw error;
      } finally { clearTimeout(timeout); }
    }

    async function loadStationDetail() {
      const loadId = ++detailLoadId;
      if (prChart) { prChart.destroy(); prChart = null; }
      if (radarChart) { radarChart.destroy(); radarChart = null; }
      document.getElementById('detail-content').replaceChildren();
      document.getElementById('detail-loading').hidden = false;
      document.getElementById('detail-error').hidden = true;
      document.getElementById('detail-content').classList.add('hidden');
      try {
        const detailParams = new URLSearchParams();
        if (recommendationContext && recommendationContext.rangeType === 'holiday') {
          detailParams.set('range_type', 'holiday');
          detailParams.set('event_key', recommendationContext.eventKey);
          detailParams.set('year', String(recommendationContext.year));
        } else if (recommendationContext && recommendationContext.rangeType === 'year') {
          detailParams.set('range_type', 'year');
          detailParams.set('year', String(recommendationContext.year));
        } else if (recommendationContext && recommendationContext.rangeType === 'month') {
          detailParams.set('year', String(recommendationContext.year));
          detailParams.set('month', String(recommendationContext.month));
        }
        const detailQuery = detailParams.toString();
        const detailPromise = fetchJson('/api/station-detail/' + encodeURIComponent(STATION_ID) + (detailQuery ? '?' + detailQuery : ''));
        const recommendationPromise = recommendationContext
          ? fetchJson('/api/recommend?' + (() => {
              const p = new URLSearchParams({ from: recommendationContext.from, time_period: recommendationContext.timePeriod, preference: recommendationContext.preference, model:'trial', top_n:'5' });
              if (recommendationContext.rangeType === 'holiday') { p.set('range_type', 'holiday'); p.set('event_key', recommendationContext.eventKey); p.set('year', String(recommendationContext.year)); }
              else if (recommendationContext.rangeType === 'year') { p.set('range_type', 'year'); p.set('year', String(recommendationContext.year)); }
              else if (recommendationContext.rangeType === 'month') { p.set('year', String(recommendationContext.year)); p.set('month', String(recommendationContext.month)); }
              return p.toString();
            })()).catch(() => null)
          : Promise.resolve(null);
        const [data, recommendationData] = await Promise.all([detailPromise, recommendationPromise]);
        if (loadId !== detailLoadId) return;
        document.getElementById('detail-loading').hidden = true;
        document.getElementById('detail-content').classList.remove('hidden');
        // 推薦結果用代表站碼（如 BL12），直接開 /station/R10 時要以同站的所有站碼比對
        const sameIds = Array.isArray(data.station?.same_station_ids) && data.station.same_station_ids.length ? data.station.same_station_ids : [STATION_ID];
        const recommendation = recommendationData?.recommendations?.find(item => sameIds.includes(item.station?.id)) || null;
        renderStationDetail(data, recommendation, recommendationData?.metadata || null, recommendationData?.query || null);
      } catch (e) {
        if (loadId !== detailLoadId) return;
        document.getElementById('detail-loading').hidden = true;
        document.getElementById('detail-error').hidden = false;
        // 站碼不存在時重新載入不會好，改指引回首頁重新選站
        const notFound = e?.status === 404;
        document.getElementById('detail-error-title').textContent = notFound ? '找不到這個站點' : '站點資料暫時無法載入';
        document.getElementById('detail-error-message').textContent = notFound
          ? '站碼 ' + STATION_ID + ' 不存在。請回到首頁，用站名搜尋或路線圖重新選站。'
          : (e instanceof Error ? e.message + '。' : '') + '請稍後重新載入。';
        document.getElementById('detail-retry').hidden = notFound;
      }
    }

    function routeBadges(station) {
      let transfers = [];
      try { transfers = Array.isArray(station.transfer_lines) ? station.transfer_lines : JSON.parse(station.transfer_lines || '[]'); } catch (_) { /* unavailable transfer codes remain unavailable */ }
      const codes = [...new Set([station.line, ...(Array.isArray(transfers) ? transfers : [])])].filter(code => Object.hasOwn(ROUTE_NAMES, code));
      return codes.length ? codes.map(code => '<span class="mp-route-badge" data-route="' + code + '" aria-label="' + code + ' ' + ROUTE_NAMES[code] + '">' + code + '</span>').join('') : '<span class="mp-route-unknown">路線資料不足</span>';
    }

    function preferenceReason(recommendation) {
      if (!recommendationContext || !recommendation) return null;
      const tags = (recommendation.tags || []).filter(item => typeof item === 'string');
      if (recommendationContext.preference === 'all') return tags.length ? '站點標籤：' + tags.join('、') + '。' : null;
      const icons = { attraction:'🏛️', food:'🍜', shopping:'🛍️', nightlife:'🌙', family:'👨‍👩‍👧‍👦' };
      const label = PREFERENCE_LABELS[recommendationContext.preference];
      const prefix = icons[recommendationContext.preference] + ' ' + label + '匹配度 ';
      const reason = (recommendation.reasons || []).find(item => typeof item === 'string' && item.startsWith(prefix));
      if (reason?.includes('：')) return label + '：' + reason.slice(reason.indexOf('：') + 1);
      return tags.length ? '站點標籤：' + tags.join('、') + '。' : null;
    }

    // 詳情頁證據實際使用的資料範圍，以 API 確認後的 metadata 為準
    function evidenceSource(metadata) {
      const range = metadata?.range;
      if (range?.range_type === 'month') return { label: range.label + '旅運資料', sample: false };
      if (range?.range_type === 'year') return { label: range.year + ' 全年度旅運資料', sample: false };
      if (range?.range_type === 'holiday') return { label: range.year + ' ' + (range.event_name || '') + '連假旅運資料（' + range.start_date + ' ～ ' + range.end_date + '）', sample: false };
      return { label: '研究初版樣本資料', sample: true };
    }

    function transferText(station) {
      let transfers = [];
      try { transfers = Array.isArray(station.transfer_lines) ? station.transfer_lines : JSON.parse(station.transfer_lines || '[]'); } catch (_) { /* unavailable transfer codes remain unavailable */ }
      const codes = [...new Set([station.line, ...(Array.isArray(transfers) ? transfers : [])])].filter(code => Object.hasOwn(ROUTE_NAMES, code));
      // 「路線」一列列出所有路線（轉乘站即多條），不再另列「可轉乘路線」
      if (codes.length) return codes.map(code => ROUTE_NAMES[code]).join('、') + (station.is_transfer_station && codes.length < 2 ? '（轉乘資料不完整）' : '');
      return station.line_name || '資料不足';
    }

    // 與首頁結果卡相同的「主要加分」規則：只呈現 API 回傳的 score_breakdown，不重新計分
    function detailLeadReason(recommendation, query, model) {
      if (!recommendation || !recommendationContext) return null;
      if (recommendation.place_evidence?.count === 0) return '本次推薦第 ' + recommendation.rank + ' 名。地點樣本不足，偏好暫採中間分數。';
      const weighted = (key) => {
        const value = recommendation.score_breakdown?.[key]?.weighted;
        return typeof value === 'number' && Number.isFinite(value) ? value : 0;
      };
      const phrases = {
        popularity: PERIOD_LABELS[recommendationContext.timePeriod].split(' ')[0] + (model === 'trial' ? '比平常熱門' : '熱門度'),
        connectivity: model === 'trial' ? '從' + (query?.from_station?.name || recommendationContext.from) + '特別常去' : '與' + (query?.from_station?.name || recommendationContext.from) + '的人流連結',
        preference_match: recommendationContext.preference === 'all' ? '整體站點特色' : '「' + PREFERENCE_LABELS[recommendationContext.preference] + '」偏好',
      };
      const ranked = Object.keys(phrases).map(key => [key, weighted(key)]).sort((a, b) => b[1] - a[1]);
      if (ranked[0][1] <= 0) return null;
      return '本次推薦第 ' + recommendation.rank + ' 名。主要加分：' + ranked.filter(([, value]) => value > 0 && value >= ranked[0][1] * 0.9).map(([key]) => phrases[key]).join('、') + '。';
    }

    function renderStationDetail(data, recommendation, recommendationMetadata, recommendationQuery) {
      const { station, pagerank, preference, connections, metadata } = data;
      const preferredIndex = recommendationContext && recommendationContext.preference !== 'all'
        ? preference.categories.indexOf(recommendationContext.preference) : -1;
      const relationReason = preferenceReason(recommendation);
      const leadText = detailLeadReason(recommendation, recommendationQuery, recommendationMetadata?.model);
      // 推薦摘要句子的資料範圍描述，月／年／連假通用：優先用 API 確認後的 range_label／range.year，
      // 不用送出時的草稿選擇冒充，和首頁 renderMetadata() 的邏輯一致。
      const recSourceLabel = recommendationMetadata?.range_type === 'holiday' && recommendationMetadata.range?.year
        ? recommendationMetadata.range.year + ' ' + (recommendationMetadata.range.event_name || recommendationMetadata.range_label || '') + '連假'
        : recommendationMetadata?.range_type === 'year' && recommendationMetadata.range?.year
        ? recommendationMetadata.range.year + ' 全年度'
        : (recommendationMetadata?.range_label || recommendationMetadata?.data_month || '月份未知的');
      const source = evidenceSource(metadata);
      // 推薦與詳情證據是否來自同一個資料範圍；不同時要明說，避免使用者以為數字互相矛盾
      const recYear = recommendationMetadata?.range?.year ?? recommendationMetadata?.data_year;
      const sameSource = !source.sample && recommendationMetadata?.data_source === 'real'
        && recommendationMetadata.range_type === metadata?.range_type && recYear === metadata?.range?.year
        && (metadata.range_type !== 'month' || recommendationMetadata.data_month_num === metadata.range.month)
        && (metadata.range_type !== 'holiday' || recommendationMetadata.range?.event_key === metadata.range.event_key);
      const relationHtml = recommendationContext
        ? '<section class="mp-detail-section" aria-labelledby="relation-heading"><h2 id="relation-heading">與本次推薦的關係</h2>' +
          '<dl class="mp-context-summary"><div><dt>出發站</dt><dd>' + escapeHtml(recommendationQuery?.from_station?.name || recommendationContext.from) + (recommendationQuery?.from_station?.name ? ' <span>' + escapeHtml(recommendationContext.from) + '</span>' : '') + '</dd></div><div><dt>時段</dt><dd>' + escapeHtml(PERIOD_LABELS[recommendationContext.timePeriod]) + '</dd></div><div><dt>偏好</dt><dd>' + escapeHtml(PREFERENCE_LABELS[recommendationContext.preference]) + '</dd></div></dl>' +
          (leadText ? '<p>' + escapeHtml(leadText) + '</p>' : '') +
          (recommendationMetadata?.model === 'diverse' ? '<p class="mp-data-limit">推薦使用北捷出口與 <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> 的周邊地點資料。下方站點標籤另供參考。</p>' : '') +
          (relationReason ? '<p class="mp-detail-key-reason">' + escapeHtml(relationReason) + '</p>'
            : '<p>' + (!recommendationMetadata ? '暫時無法取得本次推薦結果，請返回推薦頁重新查詢。' : !recommendation ? '這一站不在本次推薦的前 5 名。' : '本次推薦沒有這一站的偏好說明。') + '</p>') +
          '<p class="mp-data-limit">' + (recommendation?.trip ? escapeHtml(recommendation.trip.label) + '。依固定路網估算，未計候車及步行時間。' : '此處沒有本次推薦的路網估算。') + (recommendationMetadata?.data_source === 'real' && !sameSource ? '本次推薦使用' + escapeHtml(recSourceLabel) + '旅運資料；下方資料依據使用' + escapeHtml(source.label) + '，數字可能不同。' : '') + '</p></section>'
        : '';
      const best = pagerank.best_period;
      const bestPeriod = best
        ? '<p><strong>最熱門的時段：</strong>' + escapeHtml(PERIOD_LABELS[best.time_period] || best.time_period_label) + (best.pr_rank == null ? '' : '，在所有車站中排第 ' + escapeHtml(best.pr_rank) + ' 名') + '。熱門度（PageRank）表示這個時段的人流在路網中匯集到這一站的程度，不是即時擁擠度。</p>'
        : '<p>目前沒有這一站的時段熱門度資料。</p>';
      // 資料範圍：克制的一行文字，不做成獨立卡片，以 Detail API 實際使用的範圍為準。
      // 退回樣本資料時誠實說明原因，絕不在「2026 春節」context 下偷偷混用月份／年度證據。
      const temporalRangeNote = '<p class="mp-data-limit">資料範圍：' + escapeHtml(source.label) + '</p>' +
        (source.sample ? '<p class="mp-data-limit">' + escapeHtml((metadata?.range_error ? metadata.range_error + '，' : '') + '以下數字僅供示意，和首頁推薦、分析頁不一定一致。') + '</p>' : '');
      const sourceDetails = [
        'PageRank：' + (metadata?.pagerank_source || '未知') + (metadata?.range?.range_id ? '（' + metadata.range.range_id + '）' : ''),
        '人流連結：' + (metadata?.connection_source || '未知'),
        '站點特色評分：station_tags，與時段和資料範圍無關。',
        metadata?.data_station_id && metadata.data_station_id !== station.id ? '旅運資料以同站的 ' + metadata.data_station_id + ' 查詢；轉乘站在旅運資料中只記錄一個代表站碼。' : '',
      ].filter(Boolean);
      const flowNote = source.sample
        ? '百分比來自研究初版的樣本矩陣，只用來示意連結強弱，不是實際旅客比例。'
        : '百分比依' + source.label + '計算。「本站 → 目的地」：從本站出發的旅客前往各站的比例（' + (recommendationContext ? '顯示本次查詢的' + PERIOD_LABELS[recommendationContext.timePeriod].split(' ')[0] + '時段' : '預設顯示下午') + '）。「來源站 → 本站」：進入本站的旅客來自各站的比例，每個來源站取比例最高的時段。';

      document.getElementById('detail-content').innerHTML = \`
        <header class="mp-detail-identity">
          <div class="mp-route-badges">\${routeBadges(station)}</div>
          <h1>\${escapeHtml(station.name_zh)}</h1>
          <p class="mp-detail-english">\${escapeHtml(station.name_en || '英文站名資料不足')}</p>
          <dl class="mp-identity-meta">
            <div><dt>站碼</dt><dd>\${escapeHtml(Array.isArray(station.same_station_ids) && station.same_station_ids.length ? station.same_station_ids.join('／') : station.id)}</dd></div>
            <div><dt>路線</dt><dd>\${escapeHtml(transferText(station))}</dd></div>
            <div><dt>行政區</dt><dd>\${escapeHtml(station.district || '資料不足')}</dd></div>
          </dl>
          \${temporalRangeNote}
        </header>
        \${relationHtml}
        <section class="mp-detail-section" aria-labelledby="features-heading">
          <h2 id="features-heading">站點特徵</h2>
          <p>\${recommendationContext ? '這一站在各類型的特色說明，本次選的偏好排在最前面。' : '這一站在各類型的特色說明。'}</p>
          <div id="tag-details" class="mp-feature-list"></div>
        </section>
        <section class="mp-detail-action" aria-labelledby="continue-heading">
          <div><h2 id="continue-heading">從這站繼續探索</h2><p>把出發站改成 \${escapeHtml(station.name_zh)}，\${recommendationContext ? '並保留原本的時段與偏好。' : '再設定時段與偏好。'}</p></div>
          <a href="\${escapeHtml(homeQueryUrl(station.id, false))}" class="mp-btn-secondary">改以此站出發</a>
        </section>
        <section class="mp-detail-evidence" aria-labelledby="evidence-heading">
          <div class="mp-detail-section-heading"><h2 id="evidence-heading" class="mp-heading-with-icon">${iconUse('info')}<span>資料依據</span></h2><p>以下數字來自\${escapeHtml(source.label)}。每張圖下方都有相同內容的表格。</p></div>
          <article class="mp-evidence-block" aria-labelledby="pr-heading">
            <h3 id="pr-heading">各時段熱門度（PageRank）</h3>
            \${bestPeriod}
            <div class="mp-detail-chart"><canvas id="pr-time-chart" role="img" aria-label="\${escapeHtml(station.name_zh)}六時段熱門度（PageRank 占比）折線圖"></canvas></div>
            <div class="mp-table-scroll"><table class="mp-data-table"><caption>\${escapeHtml(station.name_zh)}各時段熱門度資料</caption><thead><tr><th scope="col">時段</th><th scope="col">PageRank 占比</th><th scope="col">排名</th></tr></thead><tbody id="pr-data-rows"></tbody></table></div>
          </article>
          <article class="mp-evidence-block" aria-labelledby="preference-heading">
            <h3 id="preference-heading">偏好特徵</h3>
            <p>數值是站點特色評分（0–1），不是個人喜好的預測。沒有資料的類型標示「資料不足」，不代表 0 分。</p>
            <div class="mp-detail-chart mp-detail-chart-radar"><canvas id="preference-radar" role="img" aria-label="\${escapeHtml(station.name_zh)}五類偏好特徵雷達圖"></canvas></div>
            <div class="mp-table-scroll"><table class="mp-data-table"><caption>\${escapeHtml(station.name_zh)}偏好特徵資料</caption><thead><tr><th scope="col">類型</th><th scope="col">標籤值</th><th scope="col">說明</th></tr></thead><tbody id="preference-data-rows"></tbody></table></div>
          </article>
          <article class="mp-evidence-block" aria-labelledby="flow-heading">
            <h3 id="flow-heading">主要人流連結</h3>
            <p>\${escapeHtml(flowNote)}</p>
            <div class="mp-flow-columns">
              <section aria-labelledby="outbound-heading"><h4 id="outbound-heading">本站 → 目的地</h4><div id="outbound-list" class="mp-flow-list"></div></section>
              <section aria-labelledby="inbound-heading"><h4 id="inbound-heading">來源站 → 本站</h4><div id="inbound-list" class="mp-flow-list"></div></section>
            </div>
          </article>
          <details class="mp-source-details">
            <summary>資料來源細節</summary>
            <ul>\${sourceDetails.map(item => '<li>' + escapeHtml(item) + '</li>').join('')}</ul>
          </details>
        </section>
      \`;

      renderTagDetails(preference, preferredIndex);
      renderPRTable(pagerank.time_series);
      renderPreferenceTable(preference);
      renderConnections(connections);
      renderPRChart(pagerank.time_series);
      renderRadarChart(preference);
      document.title = station.name_zh + '｜站點詳情 — MetroPulse';
    }

    function chartTokens() {
      const styles = getComputedStyle(document.documentElement);
      return {
        ink: styles.getPropertyValue('--mp-accent').trim() || '#172B32',
        muted: styles.getPropertyValue('--mp-text-muted').trim() || '#52626A',
        border: styles.getPropertyValue('--mp-border').trim() || '#D8DEDA',
        surface: styles.getPropertyValue('--mp-surface').trim() || '#FFFFFF'
      };
    }

    function renderPRTable(timeSeries) {
      const order = ['morning_peak','morning','noon','afternoon','evening_peak','night'];
      document.getElementById('pr-data-rows').innerHTML = order.map(period => {
        const item = timeSeries.find(row => row.time_period === period);
        return '<tr><th scope="row">' + escapeHtml(PERIOD_LABELS[period]) + '</th><td>' + (typeof item?.pr_value === 'number' ? (item.pr_value * 100).toFixed(2) + '%' : '資料不足') + '</td><td>' + (item?.pr_rank == null ? '資料不足' : '第 ' + escapeHtml(item.pr_rank) + ' 名') + '</td></tr>';
      }).join('');
    }

    function renderPRChart(timeSeries) {
      const order = ['morning_peak','morning','noon','afternoon','evening_peak','night'];
      const sorted = order.map(period => timeSeries.find(item => item.time_period === period) || null);
      if (!sorted.some(Boolean) || typeof Chart === 'undefined') {
        document.getElementById('pr-time-chart').parentElement.hidden = true;
        return;
      }
      const colors = chartTokens();
      // 六個時段是離散、不等長的區間，用長條而不是折線；推薦脈絡的時段以深色標出
      const contextPeriod = recommendationContext ? recommendationContext.timePeriod : null;
      prChart = new Chart(document.getElementById('pr-time-chart'), {
        type: 'bar',
        data: {
          labels: order.map(period => PERIOD_LABELS[period].split(' ')[0]),
          datasets: [{
            label: 'PageRank 占比（%）',
            data: sorted.map(item => typeof item?.pr_value === 'number' ? Number((item.pr_value * 100).toFixed(2)) : null),
            backgroundColor: order.map(period => !contextPeriod || period === contextPeriod ? colors.ink : colors.muted + '80'),
            borderRadius: 2,
            maxBarThickness: 40,
          }]
        },
        options: {
          animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 160 },
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                afterLabel: (ctx) => {
                  const d = sorted[ctx.dataIndex];
                  return d ? '排名：' + (d.pr_rank == null ? '資料不足' : '#' + d.pr_rank) : '此時段資料不足';
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              title: { display: true, text: 'PageRank 占比（%）', color: colors.muted },
              ticks: { color: colors.muted },
              grid: { color: colors.border },
            },
            x: {
              title: { display: true, text: '時段', color: colors.muted },
              ticks: { color: colors.muted },
              grid: { display: false },
            },
          },
        },
      });
    }

    function renderPreferenceTable(pref) {
      const availability = Array.isArray(pref.availability) ? pref.availability : pref.scores.map(() => false);
      document.getElementById('preference-data-rows').innerHTML = pref.labels.map((label, index) => {
        const available = availability[index] === true;
        const reason = available ? (pref.reasons[label] || '有評分，但沒有文字說明。') : '還沒有資料（不代表 0 分）。';
        return '<tr><th scope="row">' + escapeHtml(label) + '</th><td>' + (available && typeof pref.scores[index] === 'number' ? pref.scores[index].toFixed(2) : '資料不足') + '</td><td>' + escapeHtml(reason) + '</td></tr>';
      }).join('');
    }

    function renderRadarChart(pref) {
      const availability = Array.isArray(pref.availability) ? pref.availability : pref.scores.map(() => false);
      if (!availability.some(Boolean) || typeof Chart === 'undefined') {
        document.getElementById('preference-radar').parentElement.hidden = true;
        return;
      }
      const colors = chartTokens();
      radarChart = new Chart(document.getElementById('preference-radar'), {
        type: 'radar',
        data: {
          labels: pref.labels,
          datasets: [{
            label: '偏好分數',
            data: pref.scores.map((score, index) => availability[index] ? score : null),
            backgroundColor: 'rgba(52, 85, 99, 0.12)',
            borderColor: colors.ink,
            borderWidth: 2,
            pointBackgroundColor: colors.surface,
            pointBorderColor: colors.ink,
            pointBorderWidth: 2,
            pointRadius: 4,
          }]
        },
        options: {
          animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 160 },
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            r: {
              min: 0,
              max: 1,
              angleLines: { color: colors.border },
              grid: { color: colors.border },
              ticks: {
                stepSize: 0.2,
                backdropColor: colors.surface,
                color: colors.muted,
                font: { size: 11 },
              },
              pointLabels: { font: { size: 12, weight: '600' }, color: colors.ink },
            },
          },
        },
      });
    }

    function renderTagDetails(pref, preferredIndex) {
      const availability = Array.isArray(pref.availability) ? pref.availability : pref.scores.map(() => false);
      const order = pref.labels.map((_, index) => index);
      if (preferredIndex >= 0) order.unshift(order.splice(order.indexOf(preferredIndex), 1)[0]);
      const container = document.getElementById('tag-details');
      container.innerHTML = order.map(index => {
        const label = pref.labels[index];
        const available = availability[index] === true;
        const score = available && typeof pref.scores[index] === 'number' ? pref.scores[index].toFixed(2) : '資料不足';
        const reason = available ? (pref.reasons[label] || '有評分，但沒有文字說明。') : '這個類型還沒有資料。';
        return '<div class="mp-feature-row"><div><h3>' + escapeHtml(label) + (index === preferredIndex ? '<span class="mp-inline-note">本次偏好</span>' : '') + '</h3><p>' + escapeHtml(reason) + '</p></div><span class="mp-feature-value">' + escapeHtml(score) + '</span></div>';
      }).join('');
    }

    function renderConnections(conn) {
      const outEl = document.getElementById('outbound-list');
      if (conn.outbound.length === 0) {
        outEl.innerHTML = '<p class="mp-empty-inline">目前沒有本站出發的連結資料。</p>';
      } else {
        const groups = {};
        conn.outbound.forEach(c => {
          if (!groups[c.time_period]) groups[c.time_period] = [];
          if (groups[c.time_period].length < 5) groups[c.time_period].push(c);
        });
        // 有推薦脈絡時顯示該時段，否則預設下午
        const display = (recommendationContext && groups[recommendationContext.timePeriod]) || groups['afternoon'] || groups[Object.keys(groups)[0]] || [];
        outEl.innerHTML = display.map(c => {
          const value = typeof c.transition_prob === 'number' ? (c.transition_prob * 100).toFixed(1) + '%' : '資料不足';
          return '<div class="mp-flow-row"><span class="mp-route-badge" data-route="' + escapeHtml(c.line) + '">' + escapeHtml(c.line) + '</span><div><a href="/station/' + encodeURIComponent(c.to_station_id) + '">' + escapeHtml(c.name_zh) + '</a><span>' + escapeHtml(c.to_station_id) + ' · ' + escapeHtml(PERIOD_LABELS[c.time_period] || c.time_period) + '</span></div><strong>' + value + '</strong></div>';
        }).join('');
      }

      const inEl = document.getElementById('inbound-list');
      if (conn.inbound.length === 0) {
        inEl.innerHTML = '<p class="mp-empty-inline">目前沒有流入本站的連結資料。</p>';
      } else {
        const unique = {};
        conn.inbound.forEach(c => {
          if (!unique[c.from_station_id] || c.transition_prob > unique[c.from_station_id].transition_prob)
            unique[c.from_station_id] = c;
        });
        const display = Object.values(unique).sort((a,b) => b.transition_prob - a.transition_prob).slice(0, 5);
        inEl.innerHTML = display.map(c => {
          const value = typeof c.transition_prob === 'number' ? (c.transition_prob * 100).toFixed(1) + '%' : '資料不足';
          return '<div class="mp-flow-row"><span class="mp-route-badge" data-route="' + escapeHtml(c.line) + '">' + escapeHtml(c.line) + '</span><div><a href="/station/' + encodeURIComponent(c.from_station_id) + '">' + escapeHtml(c.name_zh) + '</a><span>' + escapeHtml(c.from_station_id) + ' · ' + escapeHtml(PERIOD_LABELS[c.time_period] || c.time_period) + '</span></div><strong>' + value + '</strong></div>';
        }).join('');
      }
    }
  </script>
</body>
</html>`;
}

// ============================================================
// Analytics 頁面
// ============================================================

function renderAnalyticsPage(): string {
  return `${htmlHead('旅運量分析 — MetroPulse')}
<body class="mp-analytics mp-font mp-page antialiased">
<a class="mp-skip-link" href="#main-content">跳至分析內容</a>
${htmlNav('analytics', 'light')}
<main id="main-content" class="mp-analytics-shell mp-container">
  <header class="mp-analytics-intro">
    <h1>旅運量分析</h1>
    <p>選擇月份、時段與範圍，深入查看站點在旅運網路中的相對重要性。</p>
  </header>

  <!-- 說明橫幅 -->
  <div id="no-data-banner" class="mp-page-state mp-page-state-warning" hidden>
    ${iconUse('alert')}<strong id="month-state-title">正在確認月份資料。</strong>
    <span>目前無法顯示排名與月份資料；你的篩選條件會保留。</span>
    <button type="button" id="retry-init" class="mp-btn-secondary">${iconUse('refresh')}<span>重新載入資料</span></button>
  </div>

  <!-- 控制列 -->
  <section class="mp-analytics-controls" aria-labelledby="analysis-controls-heading">
    <h2 id="analysis-controls-heading">分析範圍</h2>
    <div class="mp-control-grid">
    <div>
      <label for="sel-range-mode">資料範圍</label>
      <select id="sel-range-mode" class="mp-control mp-range-mode-select">
        <option value="month">月份</option>
        <option value="year">年度</option>
        <option value="holiday">連假</option>
      </select>
      <label for="sel-month" class="mp-select-field-label">資料月份</label>
      <select id="sel-month" class="mp-control"></select>
      <label for="sel-year" class="mp-select-field-label" hidden>資料年度</label>
      <select id="sel-year" class="mp-control" hidden></select>
      <p id="sel-year-unavailable" class="mp-control-help" hidden>目前沒有完整年度資料可用，請改用月份。</p>
      <label for="sel-holiday-event" class="mp-select-field-label" hidden>連假</label>
      <select id="sel-holiday-event" class="mp-control" hidden></select>
      <label for="sel-holiday-year" class="mp-select-field-label" hidden>連假年份與日期</label>
      <select id="sel-holiday-year" class="mp-control" hidden></select>
      <p id="sel-holiday-unavailable" class="mp-control-help" hidden>目前沒有完整連假資料可用，請改用月份或年度。</p>
    </div>
    <div>
      <label for="sel-period">時段</label>
      <select id="sel-period" class="mp-control">
        <option value="morning_peak">晨峰 07:00–09:00</option>
        <option value="morning">上午 09:00–12:00</option>
        <option value="noon">午間 12:00–14:00</option>
        <option value="afternoon">下午 14:00–17:00</option>
        <option value="evening_peak">晚峰 17:00–19:00</option>
        <option value="night">夜間 19:00–23:00</option>
      </select>
    </div>
    <div>
      <label for="sel-topn">顯示範圍</label>
      <select id="sel-topn" class="mp-control">
        <option value="10">Top 10</option>
        <option value="20" selected>Top 20</option>
        <option value="30">Top 30</option>
      </select>
    </div>
    <button type="button" id="btn-load" class="mp-btn-primary">更新分析</button>
    </div>
  </section>

  <section id="analytics-current" class="mp-analytics-current" aria-labelledby="current-data-heading">
    <h2 id="current-data-heading">目前查看的資料</h2>
    <p id="current-data-summary" role="status" aria-live="polite">正在取得可用月份…</p>
  </section>

  <!-- Tab 切換 -->
  <div class="mp-tabs" role="tablist" aria-label="分析檢視">
    <button id="tab-btn-ranking" type="button" role="tab" aria-selected="true" aria-controls="tab-ranking" tabindex="0" class="tab-btn active" data-tab="ranking">${iconUse('ranking', 18, 'mp-tab-icon')}<span class="mp-tab-label">站點排名</span></button>
    <button id="tab-btn-chart" type="button" role="tab" aria-selected="false" aria-controls="tab-chart" tabindex="-1" class="tab-btn" data-tab="chart">${iconUse('chart', 18, 'mp-tab-icon')}<span class="mp-tab-label">圖表比較</span></button>
    <button id="tab-btn-trend" type="button" role="tab" aria-selected="false" aria-controls="tab-trend" tabindex="-1" class="tab-btn" data-tab="trend">${iconUse('calendar', 18, 'mp-tab-icon')}<span class="mp-tab-label">月份資料</span></button>
    <button id="tab-btn-holiday-compare" type="button" role="tab" aria-selected="false" aria-controls="tab-holiday-compare" tabindex="-1" class="tab-btn" data-tab="holiday-compare">${iconUse('chart', 18, 'mp-tab-icon')}<span class="mp-tab-label">連假比較</span></button>
  </div>

  <!-- 排名表 Tab -->
  <div id="tab-ranking" role="tabpanel" aria-labelledby="tab-btn-ranking" tabindex="0">
    <section class="mp-analytics-panel" aria-labelledby="ranking-heading">
      <div class="mp-panel-heading">
        <h2 id="ranking-heading">站點 PageRank 排名</h2>
        <span id="rank-subtitle"></span>
      </div>
      <div id="rank-loading" class="mp-page-state" role="status" aria-live="polite">載入中…</div>
      <button type="button" id="rank-retry" class="mp-btn-secondary" hidden>${iconUse('refresh')}<span>重試排名</span></button>
      <div id="rank-table" class="mp-ranking-list" role="table" aria-label="站點 PageRank 排名" hidden></div>
    </section>
  </div>

  <!-- 長條圖 Tab -->
  <div id="tab-chart" role="tabpanel" aria-labelledby="tab-btn-chart" tabindex="0" hidden>
    <section class="mp-analytics-panel" aria-labelledby="comparison-heading">
      <h2 id="comparison-heading">PageRank 圖表比較</h2>
      <p id="bar-takeaway">先完成一次排名查詢。圖表與排名使用相同的 Top N 範圍。</p>
      <div class="mp-analytics-chart" id="bar-chart-wrap" hidden>
        <canvas id="bar-chart" role="img" aria-label="所選月份與時段的站點 PageRank 水平長條圖"></canvas>
      </div>
      <p class="mp-data-limit">圖表使用單一中性色比較數值；路線色只出現在路線代碼牌。完整數值可在「站點排名」頁籤讀取。</p>
    </section>
  </div>

  <!-- 趨勢 Tab -->
  <div id="tab-trend" role="tabpanel" aria-labelledby="tab-btn-trend" tabindex="0" hidden>
    <section class="mp-analytics-panel" aria-labelledby="trend-heading">
      <h2 id="trend-heading">月份資料</h2>
      <p id="trend-intro">選擇站點與時段後查看各月份 PageRank；只有兩個以上月份時才可判讀趨勢。</p>
      <div class="mp-trend-controls">
        <div>
          <label for="trend-station">站點</label>
          <input id="trend-station" class="mp-control" type="text" list="trend-stations" placeholder="輸入站碼或選擇站點" autocomplete="off" aria-describedby="trend-station-help trend-msg">
          <datalist id="trend-stations"></datalist>
        </div>
        <div>
          <label for="trend-period">時段</label>
          <select id="trend-period" class="mp-control">
            <option value="morning_peak">晨峰 07:00–09:00</option>
            <option value="morning">上午 09:00–12:00</option>
            <option value="noon">午間 12:00–14:00</option>
            <option value="afternoon">下午 14:00–17:00</option>
            <option value="evening_peak">晚峰 17:00–19:00</option>
            <option value="night">夜間 19:00–23:00</option>
          </select>
        </div>
        <button type="button" id="btn-trend" class="mp-btn-primary">查看月份資料</button>
      </div>
      <p id="trend-station-help" class="mp-control-help">建議選擇明確站碼，避免同名轉乘站混淆。</p>
      <div id="trend-msg" class="mp-page-state" role="status" aria-live="polite">選擇站點後查看月份資料。</div>
      <button type="button" id="trend-retry" class="mp-btn-secondary" hidden>${iconUse('refresh')}<span>重試月份資料</span></button>
      <div class="mp-analytics-chart mp-trend-chart" id="trend-chart-wrap" hidden>
        <canvas id="trend-chart" role="img" aria-label="所選站點各月份 PageRank 折線圖"></canvas>
      </div>
      <div id="trend-table-wrap" class="mp-table-scroll" hidden><table class="mp-data-table"><caption id="trend-caption">站點月份 PageRank 資料</caption><thead><tr><th scope="col">月份</th><th scope="col">PageRank</th><th scope="col">排名</th></tr></thead><tbody id="trend-rows"></tbody></table></div>
    </section>
  </div>

  <!-- 連假比較 Tab -->
  <div id="tab-holiday-compare" role="tabpanel" aria-labelledby="tab-btn-holiday-compare" tabindex="0" hidden>
    <section class="mp-analytics-panel" aria-labelledby="holiday-compare-heading">
      <h2 id="holiday-compare-heading">歷年同連假比較</h2>
      <p id="holiday-compare-intro">比較同一個連假（例如春節）在不同年份的資料，以節日對齊，不是以固定國曆日期對齊。只比較資料完整的年份；不完整或尚未計算的年份會標示原因，不會顯示成 0。</p>
      <div class="mp-trend-controls">
        <div>
          <label for="compare-event">連假</label>
          <select id="compare-event" class="mp-control"></select>
        </div>
        <div>
          <label for="compare-station">站點</label>
          <input id="compare-station" class="mp-control" type="text" list="trend-stations" placeholder="輸入站碼或選擇站點" autocomplete="off" aria-describedby="compare-station-help compare-msg">
        </div>
        <div>
          <label for="compare-period">時段</label>
          <select id="compare-period" class="mp-control">
            <option value="morning_peak">晨峰 07:00–09:00</option>
            <option value="morning">上午 09:00–12:00</option>
            <option value="noon">午間 12:00–14:00</option>
            <option value="afternoon">下午 14:00–17:00</option>
            <option value="evening_peak">晚峰 17:00–19:00</option>
            <option value="night">夜間 19:00–23:00</option>
          </select>
        </div>
        <button type="button" id="btn-compare" class="mp-btn-primary">比較這個連假</button>
      </div>
      <p id="compare-station-help" class="mp-control-help">建議選擇明確站碼，避免同名轉乘站混淆。</p>
      <div id="compare-msg" class="mp-page-state" role="status" aria-live="polite">選擇連假與站點後查看歷年比較。</div>
      <button type="button" id="compare-retry" class="mp-btn-secondary" hidden>${iconUse('refresh')}<span>重試比較</span></button>
      <div id="compare-results" hidden>
        <p id="compare-unavailable-note" class="mp-data-limit" hidden></p>
        <div class="mp-analytics-chart" id="compare-pr-chart-wrap">
          <h3 class="mp-compare-chart-title">PageRank（依年份，非連續趨勢）</h3>
          <canvas id="compare-pr-chart" role="img" aria-label="所選站點各年份連假 PageRank 類別比較長條圖"></canvas>
        </div>
        <div class="mp-analytics-chart" id="compare-flow-chart-wrap">
          <h3 class="mp-compare-chart-title">平均每日人流（總量 ÷ 天數，依年份）</h3>
          <canvas id="compare-flow-chart" role="img" aria-label="所選站點各年份連假平均每日人流類別比較長條圖"></canvas>
        </div>
        <p class="mp-data-limit">兩張圖都是各年份獨立的類別比較（bar），不是連續時間趨勢線——連假實例之間本來就不等距。平均每日人流＝連假期間總流量 ÷ 天數，用來讓天數不同的年份可以公平比較；原始總量與天數仍列在下方表格，不隱藏期間差異。</p>
        <div class="mp-table-scroll">
          <table class="mp-data-table">
            <caption>歷年連假比較資料</caption>
            <thead><tr>
              <th scope="col">年份</th><th scope="col">連假日期</th><th scope="col">天數</th>
              <th scope="col">PageRank</th><th scope="col">排名</th>
              <th scope="col">出發總量</th><th scope="col">平均每日出發</th>
              <th scope="col">抵達總量</th><th scope="col">平均每日抵達</th>
              <th scope="col">狀態</th>
            </tr></thead>
            <tbody id="compare-rows"></tbody>
          </table>
        </div>
      </div>
    </section>
  </div>

  <section class="mp-analytics-definition" aria-labelledby="definition-heading">
    <h2 id="definition-heading">資料定義與限制</h2>
    <dl><div><dt>資料來源</dt><dd>已匯入的台北捷運月度 OD 資料與其 PageRank 計算結果。</dd></div><div><dt>PageRank</dt><dd>站點在指定月份與時段的路網相對重要性，不是即時人潮或擁擠度。</dd></div><div><dt>缺值</dt><dd>資料缺少不等於 0；本頁不推測沒有資料的欄位。</dd></div></dl>
  </section>
</main>
${htmlFooter()}

<script>
const ANALYTICS_PERIODS = {
  morning_peak:'晨峰 07:00–09:00', morning:'上午 09:00–12:00', noon:'午間 12:00–14:00',
  afternoon:'下午 14:00–17:00', evening_peak:'晚峰 17:00–19:00', night:'夜間 19:00–23:00'
};
let barChart = null;
let trendChart = null;
let comparePrChart = null;
let compareFlowChart = null;
let currentData = [];
let currentCompareYears = [];
let availableMonths = [];
let availableYears = [];
let availableHolidayEvents = [];
let stations = [];
let rankingRequest = null;
let trendRequest = null;
let compareRequest = null;
let initRequest = null;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
}

function chartTokens() {
  const styles = getComputedStyle(document.documentElement);
  return {
    ink: styles.getPropertyValue('--mp-accent').trim() || '#172B32',
    muted: styles.getPropertyValue('--mp-text-muted').trim() || '#52626A',
    border: styles.getPropertyValue('--mp-border').trim() || '#D8DEDA',
    surface: styles.getPropertyValue('--mp-surface').trim() || '#FFFFFF'
  };
}

async function fetchJson(url, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 20000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    let data = null;
    try { data = await response.json(); } catch (_) { /* handled below */ }
    if (!response.ok || !data?.success) throw new Error(data?.error || '資料服務暫時無法使用');
    return data;
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new Error('資料查詢逾時');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

function clearRanking(message) {
  const previous = rankingRequest;
  rankingRequest = null;
  previous?.abort();
  currentData = [];
  if (barChart) { barChart.destroy(); barChart = null; }
  document.getElementById('bar-chart-wrap').hidden = true;
  document.getElementById('rank-table').hidden = true;
  document.getElementById('rank-table').replaceChildren();
  document.getElementById('rank-subtitle').textContent = '';
  document.getElementById('rank-retry').hidden = true;
  document.getElementById('rank-loading').hidden = false;
  document.getElementById('rank-loading').textContent = message;
  document.getElementById('current-data-summary').textContent = message;
  document.getElementById('bar-takeaway').textContent = message;
  document.getElementById('btn-load').disabled = false;
}

function clearTrend(message) {
  const previous = trendRequest;
  trendRequest = null;
  previous?.abort();
  if (trendChart) { trendChart.destroy(); trendChart = null; }
  document.getElementById('trend-chart-wrap').hidden = true;
  document.getElementById('trend-table-wrap').hidden = true;
  document.getElementById('trend-rows').replaceChildren();
  document.getElementById('trend-retry').hidden = true;
  document.getElementById('trend-heading').textContent = '月份資料';
  document.querySelector('#tab-btn-trend .mp-tab-label').textContent = '月份資料';
  document.getElementById('trend-msg').textContent = message;
  document.getElementById('btn-trend').disabled = false;
  document.getElementById('trend-station').removeAttribute('aria-invalid');
}

function clearCompare(message) {
  const previous = compareRequest;
  compareRequest = null;
  previous?.abort();
  currentCompareYears = [];
  if (comparePrChart) { comparePrChart.destroy(); comparePrChart = null; }
  if (compareFlowChart) { compareFlowChart.destroy(); compareFlowChart = null; }
  document.getElementById('compare-results').hidden = true;
  document.getElementById('compare-unavailable-note').hidden = true;
  document.getElementById('compare-rows').replaceChildren();
  document.getElementById('compare-retry').hidden = true;
  document.getElementById('compare-msg').textContent = message;
  document.getElementById('btn-compare').disabled = false;
  document.getElementById('compare-station').removeAttribute('aria-invalid');
}

// ── 初始化 ──────────────────────────────────────────
async function init() {
  if (initRequest) return;
  const request = new AbortController();
  initRequest = request;
  const selectedMonth = document.getElementById('sel-month').value;
  const selectedYear = document.getElementById('sel-year').value;
  const selectedHolidayEvent = document.getElementById('sel-holiday-event').value;
  const selectedHolidayYear = document.getElementById('sel-holiday-year').value;
  const selectedRangeMode = document.getElementById('sel-range-mode').value;
  document.getElementById('retry-init').disabled = true;
  document.getElementById('no-data-banner').hidden = true;
  clearRanking('正在取得可用月份…');
  clearTrend('選擇站點後查看月份資料。');
  try {
    const [monthData, yearData, holidayData, stationData] = await Promise.all([
      fetchJson('/api/analytics/months', request.signal),
      fetchJson('/api/analytics/years', request.signal).catch(() => ({ years: [] })),
      fetchJson('/api/analytics/holidays', request.signal).catch(() => ({ events: [] })),
      fetchJson('/api/stations', request.signal).catch(() => ({ stations: [] }))
    ]);
    if (initRequest !== request) return;
    availableMonths = Array.isArray(monthData.months) ? monthData.months : [];
    availableYears = Array.isArray(yearData.years) ? yearData.years : [];
    availableHolidayEvents = Array.isArray(holidayData.events) ? holidayData.events : [];
    stations = Array.isArray(stationData.stations) ? stationData.stations : [];
    const monthSelect = document.getElementById('sel-month');
    monthSelect.replaceChildren();
    availableMonths.forEach(month => {
      const option = document.createElement('option');
      option.value = month.year + '-' + String(month.month).padStart(2,'0');
      option.textContent = month.label || (month.year + '年' + month.month + '月');
      monthSelect.appendChild(option);
    });
    if (Array.from(monthSelect.options).some(option => option.value === selectedMonth)) monthSelect.value = selectedMonth;

    const yearSelect = document.getElementById('sel-year');
    yearSelect.replaceChildren();
    availableYears.forEach(y => {
      const option = document.createElement('option');
      option.value = String(y.year);
      option.textContent = y.label || (y.year + '年（全年）');
      yearSelect.appendChild(option);
    });
    const hasYears = availableYears.length > 0;
    if (hasYears && Array.from(yearSelect.options).some(option => option.value === selectedYear)) yearSelect.value = selectedYear;
    document.getElementById('sel-year-unavailable').hidden = hasYears;
    yearSelect.hidden = !hasYears || document.getElementById('sel-range-mode').value !== 'year';

    const eventSelect = document.getElementById('sel-holiday-event');
    eventSelect.replaceChildren();
    availableHolidayEvents.forEach(ev => {
      const option = document.createElement('option');
      option.value = ev.event_key;
      option.textContent = ev.name_zh;
      eventSelect.appendChild(option);
    });
    const hasHolidayEvents = availableHolidayEvents.length > 0;
    if (hasHolidayEvents && Array.from(eventSelect.options).some(option => option.value === selectedHolidayEvent)) eventSelect.value = selectedHolidayEvent;
    populateHolidayYearSelect(selectedHolidayYear);
    document.getElementById('sel-holiday-unavailable').hidden = hasHolidayEvents;

    // 連假比較 tab 的 event 選單：只列出至少有一個完整年度的 event_key（沒有完整年度就沒有
    // 任何東西可比較），選項一律來自 API，不 hardcode。
    const compareEventSelect = document.getElementById('compare-event');
    const previousCompareEvent = compareEventSelect.value;
    compareEventSelect.replaceChildren();
    availableHolidayEvents.forEach(ev => {
      const option = document.createElement('option');
      option.value = ev.event_key;
      option.textContent = ev.name_zh;
      compareEventSelect.appendChild(option);
    });
    if (hasHolidayEvents && Array.from(compareEventSelect.options).some(o => o.value === previousCompareEvent)) {
      compareEventSelect.value = previousCompareEvent;
    }
    document.getElementById('btn-compare').disabled = !hasHolidayEvents;

    // 沒有完整年度／連假資料時，範圍模式維持在月份，不讓使用者卡在一個必然失敗的查詢。
    if (!hasYears && selectedRangeMode === 'year') document.getElementById('sel-range-mode').value = 'month';
    if (!hasHolidayEvents && selectedRangeMode === 'holiday') document.getElementById('sel-range-mode').value = 'month';
    applyRangeModeVisibility();

    document.getElementById('trend-stations').innerHTML = stations.map(station => '<option value="' + escapeHtml(station.id) + '" label="' + escapeHtml(station.name_zh) + '"></option>').join('');
    if (!availableMonths.length) {
      document.getElementById('month-state-title').textContent = '目前沒有可用的月份資料。';
      document.getElementById('no-data-banner').hidden = false;
      clearRanking('目前沒有可用月份。');
      return;
    }
    await loadRanking();
  } catch (error) {
    if (initRequest !== request) return;
    document.getElementById('month-state-title').textContent = '月份資料載入失敗，無法確認資料是否可用。';
    document.getElementById('no-data-banner').hidden = false;
    clearRanking('無法確認目前資料範圍，請重新載入資料。');
  } finally {
    if (initRequest === request) {
      initRequest = null;
      document.getElementById('retry-init').disabled = false;
    }
  }
}

function applyRangeModeVisibility() {
  const mode = document.getElementById('sel-range-mode').value;
  const hasYears = availableYears.length > 0;
  const hasHolidayEvents = availableHolidayEvents.length > 0;
  document.getElementById('sel-month').hidden = mode !== 'month';
  document.getElementById('sel-year').hidden = mode !== 'year' || !hasYears;
  document.getElementById('sel-year-unavailable').hidden = mode !== 'year' || hasYears;
  document.getElementById('sel-holiday-event').hidden = mode !== 'holiday' || !hasHolidayEvents;
  document.getElementById('sel-holiday-year').hidden = mode !== 'holiday' || !hasHolidayEvents;
  document.getElementById('sel-holiday-unavailable').hidden = mode !== 'holiday' || hasHolidayEvents;
}

// 年份選項依目前選中的 event 過濾；preferredYear 是想沿用的既有選擇（若仍存在於新 event 底下）。
function populateHolidayYearSelect(preferredYear) {
  const eventKey = document.getElementById('sel-holiday-event').value;
  const yearSelect = document.getElementById('sel-holiday-year');
  yearSelect.replaceChildren();
  const event = availableHolidayEvents.find(ev => ev.event_key === eventKey);
  const years = event ? event.years : [];
  years.forEach(y => {
    const option = document.createElement('option');
    option.value = String(y.year);
    option.textContent = y.label || (y.year + '年');
    if (y.start_date && y.end_date) {
      option.dataset.title = option.textContent;
      option.dataset.description = y.start_date + ' – ' + y.end_date;
      option.textContent += '（' + option.dataset.description + '）';
    }
    yearSelect.appendChild(option);
  });
  if (years.some(y => String(y.year) === preferredYear)) yearSelect.value = preferredYear;
}

// ── Tab 切換 ─────────────────────────────────────────
function switchTab(name, btn) {
  ['ranking','chart','trend','holiday-compare'].forEach(t => {
    document.getElementById('tab-'+t).hidden = t !== name;
  });
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.remove('active');
    b.setAttribute('aria-selected', 'false');
    b.tabIndex = -1;
  });
  btn.classList.add('active');
  btn.setAttribute('aria-selected', 'true');
  btn.tabIndex = 0;
  if (name === 'chart' && currentData.length > 0) renderBarChart(currentData);
  // Chart.js 在 hidden 的 tabpanel 裡建圖表會拿到 0 尺寸的 canvas；切回這個 tab 時用快取的
  // 資料重畫一次，不重新打 API。
  if (name === 'holiday-compare' && currentCompareYears.length > 0) renderCompareCharts(currentCompareYears);
}

function configureAnalyticsEvents() {
  ['sel-month', 'sel-year', 'sel-holiday-year', 'sel-period', 'sel-topn'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => clearRanking('條件已變更，請按「更新分析」查看資料。'));
  });
  document.getElementById('sel-holiday-event').addEventListener('change', () => {
    populateHolidayYearSelect('');
    clearRanking('條件已變更，請按「更新分析」查看資料。');
  });
  document.getElementById('sel-range-mode').addEventListener('change', () => {
    applyRangeModeVisibility();
    clearRanking('條件已變更，請按「更新分析」查看資料。');
  });
  document.getElementById('trend-station').addEventListener('input', () => clearTrend('站點已變更，請重新查看月份資料。'));
  document.getElementById('trend-period').addEventListener('change', () => clearTrend('時段已變更，請重新查看月份資料。'));
  document.getElementById('btn-load').addEventListener('click', loadRanking);
  document.getElementById('rank-retry').addEventListener('click', loadRanking);
  document.getElementById('btn-trend').addEventListener('click', loadTrend);
  document.getElementById('trend-retry').addEventListener('click', loadTrend);
  document.getElementById('compare-event').addEventListener('change', () => clearCompare('連假已變更，請重新查看歷年比較。'));
  document.getElementById('compare-station').addEventListener('input', () => clearCompare('站點已變更，請重新查看歷年比較。'));
  document.getElementById('compare-period').addEventListener('change', () => clearCompare('時段已變更，請重新查看歷年比較。'));
  document.getElementById('btn-compare').addEventListener('click', loadHolidayComparison);
  document.getElementById('compare-retry').addEventListener('click', loadHolidayComparison);
  document.getElementById('retry-init').addEventListener('click', init);
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab, tab));
    tab.addEventListener('keydown', event => {
      let next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = tabs[(index + 1) % tabs.length];
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = tabs[(index - 1 + tabs.length) % tabs.length];
      if (event.key === 'Home') next = tabs[0];
      if (event.key === 'End') next = tabs[tabs.length - 1];
      if (next) { event.preventDefault(); switchTab(next.dataset.tab, next); next.focus(); }
    });
  });
}

// ── 載入排名 ─────────────────────────────────────────
async function loadRanking() {
  const rangeMode = document.getElementById('sel-range-mode').value;
  const period = document.getElementById('sel-period').value;
  const topN = document.getElementById('sel-topn').value;

  let apiParams, scope, scopeLabel;
  if (rangeMode === 'holiday') {
    const eventKeyVal = document.getElementById('sel-holiday-event').value;
    const yearVal = document.getElementById('sel-holiday-year').value;
    if (!eventKeyVal || !yearVal) return;
    const event = availableHolidayEvents.find(ev => ev.event_key === eventKeyVal);
    const yearEntry = event && event.years.find(y => String(y.year) === yearVal);
    scopeLabel = yearVal + '年' + (event ? event.name_zh : eventKeyVal) + (yearEntry && yearEntry.start_date && yearEntry.end_date ? '（' + yearEntry.start_date + ' ～ ' + yearEntry.end_date + '）' : '');
    apiParams = new URLSearchParams({ range_type: 'holiday', event_key: eventKeyVal, year: yearVal, period, top_n: topN });
  } else if (rangeMode === 'year') {
    const yearVal = document.getElementById('sel-year').value;
    if (!yearVal) return;
    scopeLabel = yearVal + '年（全年）';
    apiParams = new URLSearchParams({ range_type: 'year', year: yearVal, period, top_n: topN });
  } else {
    const selVal = document.getElementById('sel-month').value;
    if (!selVal) return;
    const [y, m] = selVal.split('-');
    scopeLabel = y + '年' + Number(m) + '月';
    apiParams = new URLSearchParams({ year: y, month: m, period, top_n: topN });
  }
  scope = scopeLabel + ' · ' + (ANALYTICS_PERIODS[period] || period) + ' · Top ' + topN;
  clearRanking('正在載入 ' + scope + '…');
  const request = new AbortController();
  rankingRequest = request;
  document.getElementById('btn-load').disabled = true;
  try {
    const json = await fetchJson('/api/analytics/pagerank?' + apiParams.toString(), request.signal);
    if (rankingRequest !== request) return;
    currentData = Array.isArray(json.rankings) ? json.rankings : [];
    // 範圍描述一律用送出時已確認可用的值組出（API 成功回應才會走到這裡），
    // 與 rangeMode 一致，不會顯示與實際查詢不同的範圍。
    document.getElementById('rank-subtitle').textContent = scope;
    const sourceLabel = rangeMode === 'holiday' ? '真實連假資料' : rangeMode === 'year' ? '真實年度資料' : '真實月度資料';
    document.getElementById('current-data-summary').textContent = sourceLabel + ' · ' + scope + '。PageRank 表示指定範圍內的路網相對重要性。';
    if (!currentData.length) {
      document.getElementById('rank-loading').textContent = '這組範圍與時段目前沒有排名資料。請保留條件並改選其他範圍。';
      document.getElementById('bar-takeaway').textContent = '目前沒有可比較的站點資料。';
      return;
    }
    renderRankTable(currentData);
    if (!document.getElementById('tab-chart').hidden) renderBarChart(currentData);
  } catch (error) {
    if (rankingRequest !== request) return;
    const message = (error && error.message ? error.message : scope + ' 載入失敗') + '；條件已保留，請按「更新分析」重試。';
    document.getElementById('rank-loading').textContent = message;
    document.getElementById('current-data-summary').textContent = message;
    document.getElementById('bar-takeaway').textContent = message;
    document.getElementById('rank-retry').hidden = false;
  } finally {
    if (rankingRequest === request) {
      document.getElementById('btn-load').disabled = false;
      rankingRequest = null;
    }
  }
}

// ── 排名表 ───────────────────────────────────────────
function renderRankTable(items) {
  const maxPr = Math.max(0, ...items.filter(r => Number.isFinite(r.pr_value)).map(r => r.pr_value));
  const container = document.getElementById('rank-table');
  container.innerHTML = '<div class="sr-only" role="row"><span role="columnheader">排名</span><span role="columnheader">路線</span><span role="columnheader">站點</span><span role="columnheader">PageRank</span></div>' + items.map((r, i) => {
    const barW = Number.isFinite(r.pr_value) && maxPr > 0 ? Math.round((r.pr_value / maxPr) * 100) : 0;
    // 轉乘站與首頁、詳情頁一致：並列所有路線牌，不另加「轉乘站」標籤
    let transfers = [];
    try { transfers = JSON.parse(r.transfer_lines || '[]'); } catch (_) { /* unknown transfer data stays unknown */ }
    const lines = [...new Set([r.line, ...(Array.isArray(transfers) ? transfers : [])])].filter(Boolean);
    const badges = lines.map(code => '<span class="mp-route-badge" data-route="' + escapeHtml(code) + '">' + escapeHtml(code) + '</span>').join('');
    return '<div class="mp-ranking-row" role="row"><span class="mp-ranking-rank" role="cell">' + escapeHtml(r.pr_rank ?? '未知') + '</span><span class="mp-route-badges" role="cell">' + badges + '</span><div class="mp-ranking-station" role="cell"><a href="/station/' + encodeURIComponent(r.station_id) + '">' + escapeHtml(r.name_zh) + '</a>' + '<span>' + escapeHtml(r.station_id) + '</span><div class="mp-ranking-bar" aria-hidden="true"><span style="width:' + barW + '%"></span></div></div><strong role="cell">' + (Number.isFinite(r.pr_value) ? (r.pr_value * 100).toFixed(2) + '%' : '資料不足') + '</strong></div>';
  }).join('');
  document.getElementById('rank-loading').hidden = true;
  container.hidden = false;
}

// ── 長條圖 ───────────────────────────────────────────
function renderBarChart(items) {
  const ctx = document.getElementById('bar-chart');
  if (barChart) { barChart.destroy(); barChart = null; }
  if (!items.length) return;
  if (typeof Chart === 'undefined') {
    document.getElementById('bar-takeaway').textContent = '圖表元件未載入，請切換至「站點排名」查看相同資料。';
    return;
  }
  const colors = chartTokens();
  document.getElementById('bar-chart-wrap').hidden = false;
  document.getElementById('bar-chart-wrap').style.height = Math.max(360, items.length * 34) + 'px';
  const first = items[0];
  document.getElementById('bar-takeaway').textContent = '目前範圍共顯示 ' + items.length + ' 站；排名首筆為 ' + first.name_zh + '，PageRank ' + (Number.isFinite(first.pr_value) ? (first.pr_value * 100).toFixed(2) + '%' : '資料不足') + '。圖表與排名列使用相同範圍；缺值不畫成 0。';
  barChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: items.map(r => r.name_zh),
      datasets: [{
        label: 'PageRank 值',
        data: items.map(r => Number.isFinite(r.pr_value) ? +(r.pr_value * 100).toFixed(5) : null),
        backgroundColor: colors.ink,
        borderWidth: 0,
        borderRadius: 0,
      }]
    },
    options: {
      indexAxis: 'y',
      animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 160 },
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: {
        callbacks: { label: ctx => \`PR: \${ctx.raw.toFixed(2)}%\` }
      }},
      scales: {
        x: { ticks: { color: colors.muted }, grid: { color: colors.border }, title: { display: true, text: 'PageRank（%）', color: colors.muted } },
        y: { ticks: { color: colors.ink, font: { size: 12 } }, grid: { display: false } }
      }
    }
  });
}

// ── 趨勢圖 ───────────────────────────────────────────
async function loadTrend() {
  clearTrend('正在檢查站點與時段…');
  const rawStation = document.getElementById('trend-station').value.trim();
  const directId = rawStation.toUpperCase();
  const stationById = stations.find(station => station.id === directId);
  const nameMatches = stations.filter(station => station.name_zh === rawStation || (station.name_en || '').toLowerCase() === rawStation.toLowerCase());
  if (!stationById && nameMatches.length > 1) {
    document.getElementById('trend-msg').textContent = '這個站名對應多個站碼，請從建議中選擇明確站碼。';
    document.getElementById('trend-station').setAttribute('aria-invalid', 'true');
    document.getElementById('trend-station').focus();
    return;
  }
  const exactStation = stationById || nameMatches[0];
  const sid = exactStation?.id || directId;
  const period = document.getElementById('trend-period').value;
  if (!sid || !/^[A-Z]+\\d{1,2}[A-Z]?$/.test(sid)) {
    document.getElementById('trend-msg').textContent = '請從建議中選擇站點，或輸入完整站碼。';
    document.getElementById('trend-station').setAttribute('aria-invalid', 'true');
    document.getElementById('trend-station').focus();
    return;
  }
  document.getElementById('trend-station').value = sid;
  const request = new AbortController();
  trendRequest = request;
  document.getElementById('btn-trend').disabled = true;
  document.getElementById('trend-msg').textContent = '載入中…';
  try {
    const json = await fetchJson('/api/analytics/trends?' + new URLSearchParams({ station:sid, period }).toString(), request.signal);
    if (trendRequest !== request) return;
    const trends = Array.isArray(json.trends) ? json.trends : [];
    if (!trends.length) {
      document.getElementById('trend-heading').textContent = '月份資料';
      document.getElementById('trend-msg').textContent = '這個站點與時段目前沒有月份資料。請改選站點或時段。';
      return;
    }
    // calendar 是連續月曆序列（缺月 pr_value:null）；trends 是實際有資料的月份，僅用於判斷筆數與提示文字。
    const calendar = Array.isArray(json.calendar) && json.calendar.length ? json.calendar : trends.map(item => ({ ...item, has_data: true }));
    const missingCount = calendar.filter(item => !item.has_data).length;
    const stationName = exactStation?.name_zh ? exactStation.name_zh + ' ' + sid : sid;
    const hasTrend = trends.length > 1;
    document.getElementById('trend-heading').textContent = hasTrend ? '跨月份 PageRank 趨勢' : '月份資料';
    document.querySelector('#tab-btn-trend .mp-tab-label').textContent = hasTrend ? '跨月趨勢' : '月份資料';
    document.getElementById('trend-msg').textContent = hasTrend
      ? stationName + ' · ' + ANALYTICS_PERIODS[period] + ' · 共 ' + trends.length + ' 個月份，可比較變化。' + (missingCount ? '期間另有 ' + missingCount + ' 個月份缺資料，圖表與表格會明確標示，不插值、不補 0。' : '')
      : stationName + ' · ' + ANALYTICS_PERIODS[period] + ' · 目前僅一個月份，尚不足判讀趨勢。';
    document.getElementById('trend-caption').textContent = stationName + ' · ' + ANALYTICS_PERIODS[period] + ' PageRank 月份資料';
    document.getElementById('trend-rows').innerHTML = calendar.map(item => '<tr' + (item.has_data ? '' : ' class="mp-trend-missing"') + '><th scope="row">' + item.year + '年' + item.month + '月</th><td>' + (item.has_data && typeof item.pr_value === 'number' ? (item.pr_value * 100).toFixed(2) + '%' : '資料缺失') + '</td><td>' + (item.has_data && item.pr_rank != null ? '#' + escapeHtml(item.pr_rank) : '資料缺失') + '</td></tr>').join('');
    document.getElementById('trend-table-wrap').hidden = false;
    if (hasTrend && typeof Chart !== 'undefined') {
      const colors = chartTokens();
      document.getElementById('trend-chart-wrap').hidden = false;
      trendChart = new Chart(document.getElementById('trend-chart'), {
        type: 'line',
        data: {
          labels: calendar.map(item => item.year + '年' + item.month + '月'),
          datasets: [{
            label: stationName + ' PageRank',
            data: calendar.map(item => item.has_data && Number.isFinite(item.pr_value) ? +(item.pr_value * 100).toFixed(5) : null),
            borderColor: colors.ink,
            backgroundColor: colors.surface,
            pointBackgroundColor: colors.surface,
            pointBorderColor: colors.ink,
            pointBorderWidth: 2,
            pointRadius: 4,
            tension: 0,
            fill: false,
            spanGaps: false
          }]
        },
        options: {
          animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 160 },
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: colors.muted }, grid: { display: false } },
            y: { ticks: { color: colors.muted }, grid: { color: colors.border }, title: { display: true, text: 'PageRank（%）', color: colors.muted } }
          }
        }
      });
    }
  } catch (error) {
    if (trendRequest !== request) return;
    document.getElementById('trend-msg').textContent = '月份資料載入失敗；站點與時段已保留。';
    document.getElementById('trend-retry').hidden = false;
  } finally {
    if (trendRequest === request) {
      document.getElementById('btn-trend').disabled = false;
      trendRequest = null;
    }
  }
}

// ── 歷年連假比較（Phase 3B.1）──────────────────────────
const COMPARE_STATUS_LABELS = {
  complete: '完整',
  incomplete: '不完整',
  not_materialized: '尚未計算',
  unavailable: '此站無資料',
};

async function loadHolidayComparison() {
  clearCompare('正在檢查站點與時段…');
  const eventKey = document.getElementById('compare-event').value;
  if (!eventKey) {
    document.getElementById('compare-msg').textContent = '目前沒有可比較的連假；請先確認有已完整計算的連假資料。';
    return;
  }
  const rawStation = document.getElementById('compare-station').value.trim();
  const directId = rawStation.toUpperCase();
  const stationById = stations.find(station => station.id === directId);
  const nameMatches = stations.filter(station => station.name_zh === rawStation || (station.name_en || '').toLowerCase() === rawStation.toLowerCase());
  if (!stationById && nameMatches.length > 1) {
    document.getElementById('compare-msg').textContent = '這個站名對應多個站碼，請從建議中選擇明確站碼。';
    document.getElementById('compare-station').setAttribute('aria-invalid', 'true');
    document.getElementById('compare-station').focus();
    return;
  }
  const exactStation = stationById || nameMatches[0];
  const sid = exactStation?.id || directId;
  const period = document.getElementById('compare-period').value;
  if (!sid || !/^[A-Z]+\\d{1,2}[A-Z]?$/.test(sid)) {
    document.getElementById('compare-msg').textContent = '請從建議中選擇站點，或輸入完整站碼。';
    document.getElementById('compare-station').setAttribute('aria-invalid', 'true');
    document.getElementById('compare-station').focus();
    return;
  }
  document.getElementById('compare-station').value = sid;
  const stationName = exactStation?.name_zh ? exactStation.name_zh + ' ' + sid : sid;

  const request = new AbortController();
  compareRequest = request;
  document.getElementById('btn-compare').disabled = true;
  document.getElementById('compare-msg').textContent = '載入中…';
  try {
    const json = await fetchJson('/api/analytics/holiday-comparison?' + new URLSearchParams({ event_key: eventKey, period, station: sid }).toString(), request.signal);
    if (compareRequest !== request) return;
    const years = Array.isArray(json.years) ? json.years : [];
    if (!years.length) {
      document.getElementById('compare-msg').textContent = '這個連假目前沒有任何已登錄的年份。';
      return;
    }
    currentCompareYears = years;
    const completeYears = years.filter(y => y.status === 'complete');
    const omittedYears = years.filter(y => y.status !== 'complete');
    document.getElementById('compare-msg').textContent = stationName + ' · ' + (json.event?.name_zh || eventKey) + ' · ' + ANALYTICS_PERIODS[period] + ' · 共 ' + years.length + ' 個已登錄年份，' + completeYears.length + ' 個完整可比較。';
    document.getElementById('compare-results').hidden = false;
    if (omittedYears.length) {
      const note = document.getElementById('compare-unavailable-note');
      note.hidden = false;
      note.textContent = omittedYears.length + ' 個年份未列入圖表比較（' + omittedYears.map(y => y.year + '年：' + (COMPARE_STATUS_LABELS[y.status] || y.status) + (y.reason ? '，' + y.reason : '')).join('；') + '）。不以 0 呈現，下方表格仍列出這些年份的登錄狀態。';
    }
    renderCompareTable(years, stationName);
    renderCompareCharts(years);
  } catch (error) {
    if (compareRequest !== request) return;
    document.getElementById('compare-msg').textContent = '歷年比較載入失敗；條件已保留，請重試。';
    document.getElementById('compare-retry').hidden = false;
  } finally {
    if (compareRequest === request) {
      document.getElementById('btn-compare').disabled = false;
      compareRequest = null;
    }
  }
}

function renderCompareTable(years, stationName) {
  document.getElementById('compare-rows').innerHTML = years.map(y => {
    const dateRange = y.start_date && y.end_date ? y.start_date + ' ～ ' + y.end_date : '未知';
    const dayCount = y.day_count != null ? y.day_count + (y.expected_day_count != null ? '/' + y.expected_day_count : '') + ' 天' : '資料不足';
    const pr = y.pagerank && Number.isFinite(y.pagerank.pr_value) ? (y.pagerank.pr_value * 100).toFixed(2) + '%' : '資料不足';
    const rank = y.pagerank && y.pagerank.pr_rank != null ? '#' + escapeHtml(y.pagerank.pr_rank) : '資料不足';
    const outTotal = y.flow && Number.isFinite(y.flow.outbound_total) ? y.flow.outbound_total.toLocaleString('zh-TW') : '資料不足';
    const outAvg = y.flow && Number.isFinite(y.flow.outbound_avg_daily) ? y.flow.outbound_avg_daily.toFixed(1) : '資料不足';
    const inTotal = y.flow && Number.isFinite(y.flow.inbound_total) ? y.flow.inbound_total.toLocaleString('zh-TW') : '資料不足';
    const inAvg = y.flow && Number.isFinite(y.flow.inbound_avg_daily) ? y.flow.inbound_avg_daily.toFixed(1) : '資料不足';
    const statusLabel = COMPARE_STATUS_LABELS[y.status] || y.status;
    const statusCell = y.status === 'complete' ? statusLabel : statusLabel + (y.reason ? '：' + escapeHtml(y.reason) : '');
    return '<tr' + (y.status === 'complete' ? '' : ' class="mp-trend-missing"') + '>' +
      '<th scope="row">' + escapeHtml(y.year) + '年</th>' +
      '<td>' + escapeHtml(dateRange) + '</td>' +
      '<td>' + escapeHtml(dayCount) + '</td>' +
      '<td>' + pr + '</td>' +
      '<td>' + rank + '</td>' +
      '<td>' + outTotal + '</td>' +
      '<td>' + outAvg + '</td>' +
      '<td>' + inTotal + '</td>' +
      '<td>' + inAvg + '</td>' +
      '<td>' + statusCell + '</td>' +
      '</tr>';
  }).join('');
}

function renderCompareCharts(years) {
  if (typeof Chart === 'undefined') {
    document.getElementById('compare-pr-chart-wrap').hidden = true;
    document.getElementById('compare-flow-chart-wrap').hidden = true;
    return;
  }
  const completeYears = years.filter(y => y.status === 'complete').sort((a, b) => a.year - b.year);
  const colors = chartTokens();
  const labels = completeYears.map(y => y.year + '年');

  if (comparePrChart) { comparePrChart.destroy(); comparePrChart = null; }
  if (compareFlowChart) { compareFlowChart.destroy(); compareFlowChart = null; }
  if (!completeYears.length) return;

  // 類別比較（bar），不是連續趨勢線——每個年份是獨立觀察值，年份之間不代表等距時間推進。
  comparePrChart = new Chart(document.getElementById('compare-pr-chart'), {
    type: 'bar',
    data: { labels, datasets: [{
      label: 'PageRank',
      data: completeYears.map(y => y.pagerank && Number.isFinite(y.pagerank.pr_value) ? y.pagerank.pr_value : null),
      backgroundColor: colors.ink, borderRadius: 0, maxBarThickness: 56,
    }] },
    options: {
      animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 160 },
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        afterLabel: ctx => {
          const y = completeYears[ctx.dataIndex];
          return y?.pagerank?.pr_rank != null ? '排名 #' + y.pagerank.pr_rank : '';
        }
      } } },
      scales: {
        x: { ticks: { color: colors.muted }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: colors.muted }, grid: { color: colors.border }, title: { display: true, text: 'PageRank', color: colors.muted } }
      }
    }
  });

  const flowColors = { outbound: colors.ink, inbound: getComputedStyle(document.documentElement).getPropertyValue('--mp-score-flow').trim() || colors.muted };
  compareFlowChart = new Chart(document.getElementById('compare-flow-chart'), {
    type: 'bar',
    data: { labels, datasets: [
      { label: '平均每日出發', data: completeYears.map(y => y.flow && Number.isFinite(y.flow.outbound_avg_daily) ? y.flow.outbound_avg_daily : null), backgroundColor: flowColors.outbound, borderRadius: 0, maxBarThickness: 28 },
      { label: '平均每日抵達', data: completeYears.map(y => y.flow && Number.isFinite(y.flow.inbound_avg_daily) ? y.flow.inbound_avg_daily : null), backgroundColor: flowColors.inbound, borderRadius: 0, maxBarThickness: 28 },
    ] },
    options: {
      animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 160 },
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: colors.muted } }, tooltip: { callbacks: {
        afterLabel: ctx => {
          const y = completeYears[ctx.dataIndex];
          return y ? '天數：' + y.day_count + '（總量 ÷ 天數＝平均每日）' : '';
        }
      } } },
      scales: {
        x: { ticks: { color: colors.muted }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: colors.muted }, grid: { color: colors.border }, title: { display: true, text: '平均每日流量', color: colors.muted } }
      }
    }
  });
}

configureAnalyticsEvents();
init();
</script>
</body>
</html>`;
}

export default app;
