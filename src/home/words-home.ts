/** 推薦頁的中英文字。en 的型別就是 zh，少翻一句，型別檢查會報錯。 */
import { counted, number } from './words';

const zh = {
  title: '順路｜台北捷運站點推薦',
  description: '選出發站、時段和想做的事，用北捷歷史人流的 PageRank 找出適合去的三站。',
  share: '選出發站、時段和想做的事，找出適合去的三站。',
  skip: '跳到推薦結果', h1: '搭捷運，<br>下一站去哪？', form: '找下一站',
  from: '出發站', fromHelp: '輸入中文、英文或站碼，用上下鍵選，按 Enter 確定。',
  period: '時段', hint: '歷史紀錄，非即時', daysLabel: '哪種日子',
  map: '捷運路線圖', mapHint: '在路線圖上點一站，就從那裡出發', zoomIn: '放大，顯示所有站名', zoomOut: '看全圖',
  mapNote: '路線示意，不是實際比例。粗線是到選定站點的走法。',
  tabs: '看哪一種名單', fit: '適合你', all: '大家都去', prefs: '想做什麼', results: '結果', loading: '讀取旅運資料…',
  chainTitle: '串成一趟', chainNote: '這樣走站數和轉乘最少，所以順序和推薦名次不同。',
  chainTotal: (stations: number, transfers: number) => `共搭 ${stations} 站 · 轉乘 ${transfers} 次`,
  foot: (span: string, note: string) => `依 ${span}的歷史旅運紀錄計算，不是即時人潮。${note}站數和轉乘依固定路網估算，不含候車和步行。車站特色由人工整理，還沒逐筆查證。`,
  pickTitle: '從哪一站出發？', zones: '移到區域', dragMap: '可拖曳的路線圖', pickMap: '捷運路線圖，點一站選為出發站', plus: '放大', minus: '縮小',
  zoneNames: ['市中心', '北投淡水', '內湖南港', '板橋土城', '新店中和', '三重新莊'],
  failed: '推薦沒有載入成功', failedNote: '你選的條件都還在。請檢查網路後再試。',
  lack: '資料不足', lackNote: (when: string, from: string) => `${when}沒有從${from}出發的紀錄，所以不推薦，也不用其他數字代替。請先改選別的出發站。`,
  noWhy: '這一站的特色還沒有整理', alsoFit: '也適合你', trips: (perDay: number) => number(perDay) + ' 人次',
  listTitle: (n: number) => n ? `推薦你去這${'零一兩三四五'[n]}站` : '沒有符合的站', allTitle: (from: string) => `從${from}出發，最多人去`,
  wrong: (code: string, from: string) => `網址裡的站碼「${code}」不存在，改用${from}。`,
  allNote: (when: string) => `${when}平均每天的人次，不分想做什麼。`,
  opened: (name: string, date: string, n: number, days: string) => `${name}在 ${date}通車，只用通車後的 ${n} 天${days}計算。`,
  few: (n: number, least: number) => `從這裡出發，符合的站只有 ${n} 個。只列特色分數達 ${least} 的站，不拿其他站湊數。`, widen: '改看「不限」',
  walkOut: '出站轉乘', change: '轉乘', stops: (n: number) => `${n} 站`, way: (from: string, to: string) => `從${from}到${to}的走法`,
  about: '車站介紹', aboutOf: (name: string) => `：${name}`, whyLink: '為什麼推薦', seeMap: '看路線圖',
  heat: (when: string, raw: number | null) => {
    if (raw === null) return `${when}的熱度資料不足。`;
    const d = Math.round((raw - 1) * 100);
    return d >= 5 ? `${when}的熱度比這站六個時段的平均高 ${d}%。` : d <= -5 ? `${when}比這站六個時段的平均清靜 ${-d}%。` : `${when}的熱度和這站六個時段的平均差不多。`;
  },
  sentence: (s: string) => s + '。',
  allWhy: (from: string, name: string) => `大家從${from}去<em>${name}</em>`, allLead: (when: string, perDay: number) => `${when}平均每天 ${number(perDay)} 人次。`,
  allText: '這是實際搭乘的人次，不看你想做什麼，也不影響推薦。', allAlso: '這一站也在「適合你」的名單裡。',
  basis: (span: string, n: number, days: string) => `用 ${span}、共 ${n} 天${days}的紀錄計算。`,
  pagerank: '推薦用到 PageRank（從人流算出每一站有多重要），搭得越遠分數越低。',
  intro: (station: string) => `${station}的介紹`, whyTitle: (name: string) => `為什麼推薦<em>${name}</em>`, numbers: '看這些數字怎麼來',
  mapLabel: (from: string, list: string[]) => `捷運路線圖，從${from}出發${list.length ? '，' + list.map((n, i) => `${i + 1} ${n}`).join('，') : ''}`,
  startFrom: (name: string) => `從${name}出發`, fromTo: (from: string, to: string) => `${from}到${to}`, tapStation: '點一站，就改從那裡出發。',
};

const en: typeof zh = {
  title: 'Shunlu | Where to go next on the Taipei Metro',
  description: 'Pick a starting station, a time and what you feel like doing. Shunlu suggests three stops, using PageRank on past Taipei Metro trips.',
  share: 'Pick a starting station, a time and what you feel like doing, and get three stops to try.',
  skip: 'Skip to the suggestions', h1: '<span>Taking the metro? </span><br>Where to next?', form: 'Find your next stop',
  from: 'Starting from', fromHelp: 'Type an English or Chinese name or a station code, choose with the arrow keys and press Enter.',
  period: 'Time', hint: 'Not live', daysLabel: 'Kind of day',
  map: 'Metro map', mapHint: 'Click a station on the map to start from there', zoomIn: 'Zoom in to see every name', zoomOut: 'See the whole map',
  mapNote: 'Not to scale. The thick line is the way to the stop you chose.',
  tabs: 'Which list', fit: 'For you', all: 'Most visited', prefs: 'What you feel like doing', results: 'Results', loading: 'Loading ridership data...',
  chainTitle: 'Make it one trip', chainNote: 'This order has the fewest stops and changes, so it differs from the ranking.',
  chainTotal: (stations, transfers) => `${counted(stations, 'stop')} in all, ${transfers ? counted(transfers, 'change') : 'no changes'}`,
  foot: (span, note) => `Based on past trips from ${span}. This is not live crowding. ${note} Stops and changes come from a fixed network model and leave out waiting and walking. Station notes were written by hand and have not all been checked.`,
  pickTitle: 'Where are you starting?', zones: 'Jump to an area', dragMap: 'Map you can drag', pickMap: 'Metro map. Tap a station to start there', plus: 'Zoom in', minus: 'Zoom out',
  zoneNames: ['Central', 'Beitou, Tamsui', 'Neihu, Nangang', 'Banqiao, Tucheng', 'Xindian, Zhonghe', 'Sanchong, Xinzhuang'],
  failed: 'The suggestions did not load', failedNote: 'Your choices are still here. Check your connection and try again.',
  lack: 'Not enough data', lackNote: (when, from) => `There are no recorded trips from ${from} ${when}, so nothing is suggested or filled in. Please start from another station.`,
  noWhy: 'No notes for this station yet', alsoFit: 'Also in For you', trips: perDay => number(perDay) + ' trips',
  listTitle: n => n ? `${['', 'One stop', 'Two stops', 'Three stops', 'Four stops', 'Five stops'][n]} for you` : 'No matching stops', allTitle: from => `Where most people go from ${from}`,
  wrong: (code, from) => `There is no station code "${code}", so this starts from ${from}.`,
  allNote: when => `Average trips a day ${when}, whatever people went there to do.`,
  opened: (name, date, n, days) => `${name} opened on ${date}. Only the ${n} days ${days} since then are used.`,
  few: (n, least) => `Only ${counted(n, 'stop')} from here ${n === 1 ? 'fits' : 'fit'}. Stops need a score of at least ${least}, and nothing else is added to fill the list.`, widen: 'Show any kind',
  walkOut: 'Change outside', change: 'Change', stops: n => counted(n, 'stop'), way: (from, to) => `The way from ${from} to ${to}`,
  about: 'Station info', aboutOf: name => `: ${name}`, whyLink: 'Why this stop', seeMap: 'Map',
  heat: (when, raw) => {
    if (raw === null) return `There is not enough data on how popular it is ${when}.`;
    const d = Math.round((raw - 1) * 100);
    return d >= 5 ? `It is ${d}% more popular ${when} than its own average over the six time slots.` : d <= -5 ? `It is ${-d}% quieter ${when} than its own average over the six time slots.` : `It is about as popular ${when} as its own average over the six time slots.`;
  },
  sentence: s => s + '. ',
  allWhy: (from, name) => `People go from ${from} to <em>${name}</em>`, allLead: (when, perDay) => `On average ${number(perDay)} trips a day ${when}.`,
  allText: 'These are actual trips. They ignore what you feel like doing and do not change the suggestions. ', allAlso: 'This stop is also in For you.',
  basis: (span, n, days) => `Based on ${n} days ${days}, ${span}. `,
  pagerank: 'The suggestions use PageRank, which works out how important each station is from where people travel. Stops further away score lower.',
  intro: station => `About ${station}`, whyTitle: name => `Why <em>${name}</em>`, numbers: 'Where these numbers come from (in Chinese)',
  mapLabel: (from, list) => `Metro map, starting from ${from}${list.length ? ': ' + list.map((n, i) => `${i + 1} ${n}`).join(', ') : ''}`,
  startFrom: name => `Start from ${name}`, fromTo: (from, to) => `${from} to ${to}`, tapStation: 'Tap a station to start from there instead.',
};

export const home = { zh, en };
