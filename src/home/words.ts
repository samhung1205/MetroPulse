/**
 * 四頁共用的中英文字：條件、站名、月份、選單和欄位。推薦頁的在 words-home.ts，站點頁的在 station/words.ts。
 * en 的型別就是 zh，少翻一句，型別檢查會報錯。站名和 41 站特色的英文在 /data/station-info-en.json。
 */
import data from '../data/month.json';
import type { NetworkTrip } from '../lib/network';
import type { DayKind } from './engine';

export type Lang = 'zh' | 'en';
/** 資料的第一個月和最新的月份。scripts/update_month.py 加入新月份時一起更新，test_home.mjs 會檢查。 */
export const FIRST_MONTH: string = data.first;
export const HOME_MONTH: string = data.month;
export const DATA_YEARS = `${FIRST_MONTH.slice(0, 4)}–${HOME_MONTH.slice(0, 4)}`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const number = (v: number) => Math.round(v).toLocaleString('en-US');
export const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
type Names = [string, string][];

const zh = {
  html: 'zh-Hant-TW',
  /** 英文頁的網址開頭。 */
  root: '',
  /** 切換到另一種語言的連結。 */
  other: { text: 'EN', label: 'Read this page in English', html: 'en' },
  site: '順路',
  brand: '台北捷運站點推薦',
  title: (page: string) => `${page}｜順路`,
  // ---------- 條件
  days: [['weekday', '平日'], ['weekend', '假日'], ['holiday', '連假']] as [DayKind, string][],
  periods: [['morning_peak', '早上', '07:00–09:00'], ['morning', '上午', '09:00–12:00'], ['noon', '中午', '12:00–14:00'],
    ['afternoon', '下午', '14:00–17:00'], ['evening_peak', '傍晚', '17:00–19:00'], ['night', '晚上', '19:00–23:00']] as [string, string, string][],
  preferences: [['all', '不限'], ['attraction', '景點'], ['food', '美食'], ['shopping', '購物'], ['nightlife', '夜生活'], ['family', '親子']] as Names,
  span: '',
  daysNote: '連假是春節、和平紀念日、清明、端午、中秋和國慶的連續假期，合在一起算。假日是其他的週末和放假日。',
  month: (m: string) => `${m.slice(0, 4)} 年 ${Number(m.slice(4))} 月`,
  /** 2026-08-30 */
  date: (d: string) => d.replace(/(\d+)-0?(\d+)-0?(\d+)/, '$1 年 $2 月 $3 日'),
  /** 句子中間的「平日下午」。 */
  when: (days: string, period: string): string => zh.days.find(d => d[0] === days)![1] + zh.periods.find(p => p[0] === period)![1],
  dayName: (days: string): string => zh.days.find(d => d[0] === days)![1],
  station: (name: string) => name.endsWith('站') ? name : name + '站',
  trip: (t: NetworkTrip) => {
    if (!t.station_count) return t.outside_transfer ? '站外步行銜接' : '同站';
    const transfer = t.transfer_count ? `轉乘 ${t.transfer_count} 次` : '直達';
    return `搭 ${t.station_count} 站 · ${transfer}${t.outside_transfer ? '（含站外步行）' : ''}`;
  },
  line: (name: string) => name,
  // ---------- 每一頁都有的
  method: '推薦方法', menu: '選單', closeMenu: '關閉選單', mainMenu: '主選單', skip: '跳到內容', close: '關閉',
  notFound: '找不到這一站。可以輸入中文、英文或站碼，例如淡水、Tamsui 或 R28。',
  find: '搜尋站名', findHint: '搜尋站名、英文或站碼', byMap: '用路線圖選站', retry: '再試一次',
  needScript: '這個頁面需要 JavaScript 才能讀取旅運資料。',
};
zh.span = `${zh.month(FIRST_MONTH)}到 ${zh.month(HOME_MONTH)}`;

/** 句子中間的時段。 */
export const IN: Record<string, string> = { morning_peak: 'in the early morning', morning: 'in the late morning', noon: 'at midday', afternoon: 'in the afternoon', evening_peak: 'in the early evening', night: 'at night' };
export const ON: Record<string, string> = { weekday: 'on weekdays', weekend: 'on weekends', holiday: 'on long holidays' };
/** 車廂廣播和站內指標的英文都用顏色稱呼路線。 */
const LINES: Record<string, string> = { 板南線: 'Blue Line', 文湖線: 'Brown Line', 環狀線: 'Yellow Line', 淡水信義線: 'Red Line', 新北投支線: 'Xinbeitou Branch', 松山新店線: 'Green Line', 小碧潭支線: 'Xiaobitan Branch', 中和新蘆線: 'Orange Line', 站外步行: 'Walk outside' };

const en: typeof zh = {
  html: 'en',
  root: '/en',
  other: { text: '中文', label: '用中文看這一頁', html: 'zh-Hant-TW' },
  site: '順路',
  brand: 'Shunlu<i> · Taipei Metro ideas</i>',
  title: page => `${page} | Shunlu`,
  days: [['weekday', 'Weekdays'], ['weekend', 'Weekends'], ['holiday', 'Long holidays']],
  periods: [['morning_peak', 'Early morning', '07:00–09:00'], ['morning', 'Late morning', '09:00–12:00'], ['noon', 'Midday', '12:00–14:00'],
    ['afternoon', 'Afternoon', '14:00–17:00'], ['evening_peak', 'Early evening', '17:00–19:00'], ['night', 'Night', '19:00–23:00']],
  preferences: [['all', 'Any'], ['attraction', 'Sights'], ['food', 'Food'], ['shopping', 'Shops'], ['nightlife', 'Nightlife'], ['family', 'Family']],
  span: '',
  daysNote: 'Long holidays are the Lunar New Year, Peace Memorial Day, Tomb Sweeping, Dragon Boat, Mid-Autumn and National Day breaks, taken together. Weekends also include other days off.',
  month: m => `${MONTHS[Number(m.slice(4)) - 1]} ${m.slice(0, 4)}`,
  date: d => { const [y, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]} ${y}`; },
  when: (days, period) => `${IN[period]} ${ON[days]}`,
  dayName: days => ON[days],
  station: name => name.endsWith('Station') ? name : name + ' Station',
  trip: t => {
    if (!t.station_count) return t.outside_transfer ? 'A short walk outside' : 'Same station';
    return `${counted(t.station_count, 'stop')} · ${t.transfer_count ? counted(t.transfer_count, 'change') : 'direct'}${t.outside_transfer ? ' (with a walk outside)' : ''}`;
  },
  line: name => LINES[name] ?? name,
  method: 'How it works', menu: 'Menu', closeMenu: 'Close menu', mainMenu: 'Main menu', skip: 'Skip to content', close: 'Close',
  notFound: 'No such station. Try an English or Chinese name or a station code, such as Tamsui, 淡水 or R28.',
  find: 'Search stations', findHint: 'Search by name or code', byMap: 'Choose on the map', retry: 'Try again',
  needScript: 'This page needs JavaScript to read the ridership data.',
};
en.span = `${en.month(FIRST_MONTH)} to ${en.month(HOME_MONTH)}`;

export const words = { zh, en };
/** 瀏覽器裡看 <html lang>；建置時沒有 document，用參數指定。 */
export const LANG: Lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'zh';
export const t = words[LANG];
