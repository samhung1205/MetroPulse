/** 首頁和研究頁共用：讀靜態檔、搜尋站名、可搜尋的車站欄位。 */
import type { DayKind, StationInfo } from './engine';
import type { PreferenceCategory } from '../lib/types';
import { lineColor } from './map';
import { HOME_DAYS, HOME_PERIODS, HOME_PREFERENCES, escapeHtml } from './page';

export const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector(selector) as unknown as T;
export const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
export const esc = escapeHtml;
export const percent = (v: number) => (v * 100).toFixed(2) + '%';

/** 沒有指定日子時，台灣今天是週末就看假日，其他看平日。連假要自己選。 */
export const today = (now = new Date()): DayKind => /^S/.test(now.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Asia/Taipei' })) ? 'weekend' : 'weekday';
/** 四頁共用的條件。網址沒有或寫錯時用首頁的預設值。 */
export function readContext(query: URLSearchParams) {
  const pick = (key: string, list: [string, ...string[]][], other: string) => list.some(x => x[0] === query.get(key)) ? query.get(key)! : other;
  return { days: pick('days', HOME_DAYS, today()) as DayKind, period: pick('time_period', HOME_PERIODS, 'afternoon'), preference: pick('preference', HOME_PREFERENCES, 'attraction') as PreferenceCategory };
}
/** 四頁之間的連結。station 是正在看的站，from 是推薦的起站；沒有起站時，回推薦頁就從正在看的站出發。 */
export function pageLinks(info: StationInfo, c: { station: string; from?: string; days: string; period: string; preference: string }) {
  const code = (name: string) => info.stations[name].codes[0];
  const shared = { days: c.days, time_period: c.period, preference: c.preference, ...(c.from ? { from: code(c.from) } : {}) };
  const home = (name: string) => '/?' + new URLSearchParams({ from: code(name), days: c.days, time_period: c.period, preference: c.preference });
  const about = (path: string) => path + '?' + new URLSearchParams({ station: code(c.station), ...shared });
  return {
    home: home(c.from ?? c.station), start: home(c.station), city: about('/city'), study: about('/study'),
    station: (name = c.station) => `/station/${code(name)}?${new URLSearchParams(shared)}`,
  };
}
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
  const option = (n: string) => `<span><b>${esc(n)}</b><small>${esc(info.stations[n].en)}</small></span><span class="codes">${info.stations[n].codes.map(badge).join('')}</span>`;
  return { search, option };
}

/** #from 和 #from-list：打字搜尋，上下鍵選，Enter 確定，Esc 還原。 */
export function wireStationField({ search, option }: ReturnType<typeof stationSearch>, current: () => string, choose: (name: string) => void) {
  const input = $<HTMLInputElement>('#from'), list = $('#from-list');
  let found: string[] = [], active = -1;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
  const mark = (i: number) => {
    active = i;
    [...list.children].forEach((li, k) => li.setAttribute('aria-selected', String(k === i)));
    if (i < 0) return;
    input.setAttribute('aria-activedescendant', 'from-' + i);
    list.children[i].scrollIntoView({ block: 'nearest' });
  };
  const open = (text: string) => {
    found = search(text);
    list.innerHTML = found.length ? found.map((n, i) => `<li id="from-${i}" role="option" aria-selected="false">${option(n)}</li>`).join('') : '<li class="none" role="option" aria-disabled="true">找不到這個站名，試試別的寫法。</li>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    mark(!found.length ? -1 : text ? 0 : found.indexOf(current()));
  };
  const pick = (n: string) => { close(); if (n === current()) input.value = n; else choose(n); };
  input.addEventListener('focus', () => input.select());
  input.addEventListener('click', () => { if (list.hidden) open(''); });
  input.addEventListener('input', () => open(input.value));
  input.addEventListener('blur', () => { close(); input.value = current(); });
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;                      // Enter that confirms Chinese input is not a choice
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) open(''); else if (found.length) mark((active + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
    } else if (e.key === 'Enter') { e.preventDefault(); if (!list.hidden && active >= 0) pick(found[active]); }
    else if (e.key === 'Escape' && !list.hidden) { close(); input.value = current(); input.select(); }
  });
  list.addEventListener('pointerdown', e => e.preventDefault());   // keep focus in the field
  list.addEventListener('click', e => { const li = (e.target as Element).closest('li[id]'); if (li) pick(found[[...list.children].indexOf(li)]); });
}

/**
 * 選單打開後用和車站欄位相同的清單，不用系統選單。觸控時維持系統選單，比較好按。
 * 原本的 select 留著：標籤、目前的值和讀螢幕軟體都照舊，所以清單只給眼睛看。
 * 上下鍵直接換選項，空白鍵或 Enter 打開，Esc 還原。
 */
export function wireSelect(select: HTMLSelectElement) {
  const list = document.createElement('ul');
  list.className = 'options';
  list.hidden = true;
  list.setAttribute('aria-hidden', 'true');
  select.after(list);
  let touch = false, before = select.value;
  const mark = () => list.querySelectorAll<HTMLElement>('[data-value]').forEach(li => {
    const on = li.dataset.value === select.value;
    li.setAttribute('aria-selected', String(on));
    if (on && !list.hidden) list.scrollTop = Math.max(li.offsetTop - (list.clientHeight - li.offsetHeight) / 2, 0);
  });
  const close = () => { list.hidden = true; };
  const open = () => {
    const item = (o: HTMLOptionElement) => `<li data-value="${esc(o.value)}">${esc(o.text)}</li>`;
    list.innerHTML = [...select.children].map(c => c instanceof HTMLOptGroupElement ? `<li class="group">${esc(c.label)}</li>${[...c.children].map(o => item(o as HTMLOptionElement)).join('')}` : item(c as HTMLOptionElement)).join('');
    before = select.value;
    list.style.minWidth = select.offsetWidth + 'px';
    list.hidden = false;
    mark();
  };
  const choose = (value: string) => { if (value !== select.value) { select.value = value; select.dispatchEvent(new Event('change')); } };
  select.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; });
  select.addEventListener('mousedown', e => {
    if (touch || e.button) return;
    e.preventDefault();
    select.focus();
    if (list.hidden) open(); else close();
  });
  select.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey) return;
    if (e.key === ' ' || e.key === 'Enter' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); if (list.hidden) open(); else close(); }
    else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); close(); choose(before); }
    else if (!e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      choose(select.options[Math.max(0, Math.min(select.options.length - 1, select.selectedIndex + (e.key === 'ArrowDown' ? 1 : -1)))].value);
    }
  });
  select.addEventListener('change', mark);
  select.addEventListener('blur', close);
  list.addEventListener('pointerdown', e => e.preventDefault());   // keep focus on the select
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => { const li = (e.target as Element).closest<HTMLElement>('[data-value]'); if (li) { close(); choose(li.dataset.value!); } });
}
