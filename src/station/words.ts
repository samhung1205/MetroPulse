/** 站點頁的中英文字。en 的型別就是 zh，少翻一句，型別檢查會報錯。 */
import { ON, capital, counted, number, words } from '../home/words';

const zh = {
  description: (station: string) => `${station}一天的熱門度、站點特色，以及大家從這裡去哪。`,
  ridge: (name: string) => `${name}一天的熱門度山稜圖，名次寫在下方`, ranks: '六個時段的全路網名次', rank: '名次', slim: false,
  failed: '人流資料沒有載入成功', failedNote: '你選的條件都還在。請檢查網路後再試。', loading: '讀取旅運資料…',
  todo: (name: string) => `來${name}做什麼`, next: '下一站適合你', where: (name: string) => `大家從${name}去哪`,
  byHand: '由人工整理，還沒逐筆查證。', fromWeb: '依 2026 年 12 月查到的網路資料整理，店家可能已經改變。',
  none: (kinds: string[]) => kinds.length ? `沒有查到代表性的地點：${kinds.join('、')}` : '五種特色都沒有查到代表性的地點',
  foot: (span: string, note: string) => `依 ${span}的歷史旅運紀錄計算，不是即時人潮。${note}站數和轉乘依固定路網估算，不含候車和步行。`,
  say: (days: string, day: string): string => words.zh.dayName(days) + day, lack: '資料不足',
  scale: '熱門度是和這一站自己的平均比，名次是和全路網比。',
  opened: (date: string) => `這一站在 ${date}通車，累積的天數比其他站少，所以不一起排名。研究頁有它每個月的名次。`,
  noArrivals: '原始檔沒有這一站的到站紀錄，所以不顯示熱門度和名次。這不代表沒有人搭。',
  go: (name: string) => `從${name}出發，找下一站`, data: (name: string) => `看${name}的數據`, back: (from: string) => `回到從${from}出發的推薦`,
  anything: '不限定想做什麼', wish: (name: string) => `想找${name}`,
  noTrips: (when: string, name: string) => `${when}沒有足夠的紀錄，看不出大家從${name}去哪。這不代表沒有人搭。`,
  noPicks: '沒有出發紀錄就不推薦，也不用其他數字代替。', noWhy: '沒有查到代表性的特色',
  few: (n: number, least: number) => `從這裡出發，符合的站只有 ${n} 個。只列特色分數達 ${least} 的站。`, widen: '改看「不限」',
  asked: (when: string, wish: string) => `${when}，${wish}`,
  perDay: (when: string, opened: number | null) => `${when}，平均每天人次${opened === null ? '' : `，通車後 ${opened} 天`}`,
};

const en: typeof zh = {
  description: station => `How popular ${station} is through the day, what to do there and where people go from it.`,
  ridge: name => `How popular ${name} is through the day. The ranks are written below`, ranks: 'Rank among all stations in six time slots', rank: ' rank', slim: true,
  failed: 'The ridership data did not load', failedNote: 'Your choices are still here. Check your connection and try again.', loading: 'Loading ridership data...',
  todo: name => `What to do around ${name}`, next: 'Next stops for you', where: name => `Where people go from ${name}`,
  byHand: 'Written by hand and not all checked.', fromWeb: 'Based on web pages found in December 2026. Shops may have changed since.',
  none: kinds => kinds.length ? `Nothing notable found for: ${kinds.join(', ')}` : 'Nothing notable found for any of the five',
  foot: (span, note) => `Based on past trips from ${span}. This is not live crowding. ${note} Stops and changes come from a fixed network model and leave out waiting and walking.`,
  say: (days, day) => `${capital(ON[days])}, ${day}`, lack: 'Not enough data',
  scale: 'Popularity is compared with this station\'s own average. The rank is among all stations.',
  opened: date => `This station opened on ${date}. It has fewer days of data than the others, so it is not ranked with them.`,
  noArrivals: 'The source file has no arrivals for this station, so no popularity or rank is shown. It does not mean nobody uses it.',
  go: name => `Find a stop from ${name}`, data: name => `Data for ${name}`, back: from => `Back to suggestions from ${from}`,
  anything: 'open to anything', wish: name => `looking for ${name === 'Shops' ? 'shopping' : name === 'Family' ? 'family outings' : name.toLowerCase()}`,
  noTrips: (when, name) => `There are not enough records ${when} to tell where people go from ${name}. It does not mean nobody travels.`,
  noPicks: 'With no recorded departures, nothing is suggested or filled in.', noWhy: 'Nothing notable found',
  few: (n, least) => `Only ${counted(n, 'stop')} from here ${n === 1 ? 'fits' : 'fit'}. Stops need a score of at least ${least}.`, widen: 'Show any kind',
  asked: (when, wish) => `${capital(when)}, ${wish}`,
  perDay: (when, opened) => `Average trips a day, ${when}${opened === null ? '' : `, over the ${opened} days since it opened`}`,
};

export const about = { zh, en };
