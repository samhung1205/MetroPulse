/** 首頁和研究頁共用：讀靜態檔、搜尋站名、可搜尋的車站欄位。 */
import type { DayKind, StationInfo } from './engine';
import type { PreferenceCategory } from '../lib/types';
import { lineColor } from './map';
import { HOME_DAYS, HOME_PERIODS, HOME_PREFERENCES, escapeHtml } from './page';
import { LANG, t } from './words';

export const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector(selector) as unknown as T;
export const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
export const esc = escapeHtml;
export const percent = (v: number) => (v * 100).toFixed(2) + '%';

/**
 * 沒有指定時，看台灣現在的日子和時段。週末看假日，其他看平日，連假要自己選。
 * 23 點到早上 7 點沒有統計，改看接下來的早上，所以 23 點就算隔天：台灣時間再多加一小時。
 */
export function rightNow(now = new Date()): { days: DayKind; period: string } {
  const t = new Date(now.getTime() + 9 * 36e5), started = HOME_PERIODS.filter(p => Number(p[2].slice(0, 2)) < t.getUTCHours());
  return { days: t.getUTCDay() % 6 ? 'weekday' : 'weekend', period: (started.at(-1) ?? HOME_PERIODS[0])[0] };
}
/** 四頁共用的條件。網址沒有或寫錯時用首頁的預設值。 */
export function readContext(query: URLSearchParams) {
  const pick = (key: string, list: [string, ...string[]][], other: string) => list.some(x => x[0] === query.get(key)) ? query.get(key)! : other;
  const now = rightNow();
  return { days: pick('days', HOME_DAYS, now.days) as DayKind, period: pick('time_period', HOME_PERIODS, now.period), preference: pick('preference', HOME_PREFERENCES, 'attraction') as PreferenceCategory };
}
/** 四頁之間的連結。station 是正在看的站，from 是推薦的起站；沒有起站時，回推薦頁就從正在看的站出發。 */
export function pageLinks(info: StationInfo, c: { station: string; from?: string; days: string; period: string; preference: string }) {
  const code = (name: string) => info.stations[name].codes[0];
  const shared = { days: c.days, time_period: c.period, preference: c.preference, ...(c.from ? { from: code(c.from) } : {}) };
  const home = (name: string) => t.root + '/?' + new URLSearchParams({ from: code(name), days: c.days, time_period: c.period, preference: c.preference });
  const about = (path: string) => path + '?' + new URLSearchParams({ station: code(c.station), ...shared });
  return {
    home: home(c.from ?? c.station), start: home(c.station), city: about(t.root + '/city'), study: about(t.root + '/study'),
    station: (name = c.station) => `${t.root}/station/${code(name)}?${new URLSearchParams(shared)}`,
  };
}
/** 站名、英文站名和特色。英文頁讀翻好的那一份，中文站名在每一份都是索引。 */
export const INFO = `/data/station-info${LANG === 'en' ? '-en' : ''}.json`;
/** 畫面上寫的站名。 */
export const labelOf = (info: StationInfo) => (name: string) => LANG === 'en' && name ? info.stations[name].en : name;
/** 切換語言時帶著同樣的條件。 */
export const wireLang = () => all('a.lang').forEach(a => { (a as HTMLAnchorElement).search = location.search; });
export const wireNav = (links: { home: string; city: string; study: string }) => all('a[data-page]').forEach(a => a.setAttribute('href', links[a.dataset.page as 'home']));

// Each file is fetched once. A failed request is forgotten so 再試一次 really retries.
const files = new Map<string, Promise<unknown>>();
export function load<T>(url: string): Promise<T> {
  let file = files.get(url);
  if (!file) {
    file = fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file as Promise<T>;
}

const badge = (code: string) => `<span class="code" style="background:${lineColor(code)}" data-line="${code.replace(/\d.*/, '')}">${code}</span>`;

export function stationSearch(info: StationInfo) {
  const names = Object.keys(info.stations);
  const search = (text: string) => {
    const key = text.trim().toLowerCase().replaceAll('臺', '台');
    if (!key) return names;
    const score = (n: string) => {
      const s = info.stations[n], en = [s.en, s.also ?? ''].map(x => x.toLowerCase());
      if (n === key || s.codes.some(c => c.toLowerCase() === key) || en.includes(key)) return 0;
      if (n.startsWith(key) || en.some(x => x.startsWith(key))) return 1;
      return n.includes(key) || en.some(x => x.includes(key)) || s.codes.some(c => c.toLowerCase().startsWith(key)) ? 2 : 9;
    };
    return names.map(n => [n, score(n)] as const).filter(x => x[1] < 9).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  };
  const label = labelOf(info), under = (n: string) => LANG === 'en' ? `<small lang="zh-Hant-TW">${esc(n)}</small>` : `<small>${esc(info.stations[n].en)}</small>`;
  const option = (n: string) => `<span><b>${esc(label(n))}</b>${under(n)}</span><span class="codes">${info.stations[n].codes.map(badge).join('')}</span>`;
  return { search, option, label };
}
