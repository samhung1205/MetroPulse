/** 「城市的一天」的中英文字。en 的型別就是 zh，少翻一句，型別檢查會報錯。 */
import { capital, counted, words } from '../home/words';

const zh = {
  name: '城市的一天',
  description: '從出發站到推薦的三站，看每一站在早上到晚上什麼時候最熱鬧。',
  h1: '這趟去的地方，<br>什麼時候最熱鬧？', lead: '只畫你的出發站和推薦的三站。',
  how: '山越高，代表那個時段比它自己的平均更熱門。越上面的站越早熱鬧，越下面越晚。',
  failed: '資料沒有載入成功', failedNote: '你選的條件都還在。請檢查網路後再試。',
  chart: '各站一天的熱門度', choose: '選一站', ridges: '出發站和推薦站六個時段的熱門度山稜圖，數字在下面的表格',
  add: '加一站來比', stations: '車站', help: '輸入中文、英文或站碼，用上下鍵選，按 Enter 確定。', drop: '拿掉',
  tops: '全路網最熱門', topsNote: (days: string) => `${words.zh.dayName(days)}，每個時段 PageRank 最高的五站。`,
  foot: (span: string, note: string) => `依 ${span}的歷史旅運紀錄計算的 PageRank 熱門度和名次。${note}這不是即時人潮，也不代表車廂擁擠程度。`,
  start: '出發站', pick: (n: number) => `推薦 ${n}`, added: '加的站', peak: (period: string) => `${period}最熱鬧`,
  trip: (when: string, from: string, wish: string) => `${when}從${from}出發，${wish}。`,
  notDrawn: (name: string) => `${name}的資料不足，沒有畫。`, change: '改條件',
  late: '資料不足。這一站通車後累積的天數比其他站少，所以不畫山稜，也沒有名次。',
  noArrivals: '資料不足。原始檔沒有這一站的到站紀錄，所以不畫山稜，也沒有名次。',
  about: (name: string) => `看${name}的介紹`, from: (name: string) => `從${name}出發`,
  hours: ([, name, hours]: [string, string, string]) => `${name} ${hours.split('–').map(h => Number(h.slice(0, 2))).join(' 到 ')} 點`,
  /** 五站清單上面的時段。英文的時間自己一行。 */
  slot: (hours: string) => hours,
  numbers: (n: number) => `看 ${n} 站的數字`, table: '各站的熱門度和名次', station: '車站',
  caption: (days: string) => `${words.zh.dayName(days)}，熱門度是自己六個時段平均的幾倍，括號是全路網名次`,
  cell: (heat: string, rank: number) => `${heat}（${rank}）`, lack: '資料不足',
};

const en: typeof zh = {
  name: 'A day in the city',
  description: 'When your starting point and three suggested stops are most popular, from early morning to night.',
  h1: 'When is each stop<br>most popular?', lead: 'Your starting point and the three suggested stops.',
  how: 'A higher ridge means the station is more popular at that hour than its own average. Stations near the top peak earlier in the day, those near the bottom later.',
  failed: 'The data did not load', failedNote: 'Your choices are still here. Check your connection and try again.',
  chart: 'How popular each station is through the day', choose: 'Choose a station', ridges: 'Ridges showing how popular the starting point and suggested stops are in six time slots. The numbers are in the table below',
  add: 'Add a station to compare', stations: 'Stations', help: 'Type an English or Chinese name or a station code, choose with the arrow keys and press Enter.', drop: 'Remove',
  tops: 'Most popular in the whole network', topsNote: days => `The five stations with the highest PageRank in each time slot, ${words.en.dayName(days)}.`,
  foot: (span, note) => `PageRank popularity and ranks based on past trips from ${span}. ${note} This is not live crowding and does not show how full the trains are.`,
  start: 'Start', pick: n => `Suggestion ${n}`, added: 'Added', peak: period => `Peak: ${period.toLowerCase()}`,
  trip: (when, from, wish) => `From ${from} ${when}, ${wish}. `,
  notDrawn: name => `There is not enough data to draw ${name}. `, change: 'Change',
  late: 'Not enough data. This station opened later and has fewer days of data than the others, so it has no ridge or rank.',
  noArrivals: 'Not enough data. The source file has no arrivals for this station, so it has no ridge or rank.',
  about: name => `About ${name}`, from: name => `Start from ${name}`,
  hours: ([, name, hours]) => `${name} ${hours.replace(/(^|–)0/g, '$1')}`, slot: hours => hours.replace(/ (?=\d)/, '<br>'),
  numbers: n => `See the numbers for ${counted(n, 'station')}`, table: 'Popularity and rank of each station', station: 'Station',
  caption: days => `${capital(words.en.dayName(days))}. Popularity is a multiple of the station's own average over six time slots. The rank among all stations is in brackets`,
  cell: (heat, rank) => `${heat} (${rank})`, lack: 'Not enough data',
};

export const city = { zh, en };
