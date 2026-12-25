/** 研究頁可以選的月份、全年和連假。清單由 study-index.json 產生。 */
import index from '../data/study-index.json';
import { words, type Lang } from '../home/words';

export const RANGES = index.ranges as { id: string; type: 'year' | 'holiday'; label: string; start: string; end: string; days: number }[];
export const MONTHS = index.months;
export const EVENTS = index.events;
export const LEADERS = index.leaders as Record<string, string[]>;
export const monthLabel = words.zh.month;

const EVENTS_EN: Record<string, string> = {
  'lunar-new-year': 'Lunar New Year', 'peace-memorial-day': 'Peace Memorial Day', 'qingming-childrens-day': 'Children\'s Day and Tomb Sweeping Day',
  'dragon-boat': 'Dragon Boat Festival', 'mid-autumn': 'Mid-Autumn Festival', 'national-day': 'National Day',
};
export const eventName = (key: string, lang: Lang) => {
  const name = lang === 'en' ? EVENTS_EN[key] : EVENTS.find(e => e.key === key)?.name;
  if (!name) throw new Error('no name for ' + key);   // 新的連假要先補上英文
  return name;
};
export function rangeLabel(id: string, lang: Lang = 'zh'): string {
  if (/^\d{6}$/.test(id)) return words[lang].month(id);
  if (lang === 'en') return id.startsWith('year-') ? 'All of ' + id.slice(5) : `${eventName(id.slice(0, -5), lang)} ${id.slice(-4)}`;
  return RANGES.find(r => r.id === id)!.label.replace(/^(\d{4})年/, '$1 年');
}
