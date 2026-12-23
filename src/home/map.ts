/** 路線圖繪製。座標、路線和站名位置來自網站原有的路線圖（data/map-layout.json）。 */
import layout from '../data/map-layout.json';
import type { RouteStep } from '../lib/network';

export const VIEW = { x: -24, y: 28, w: 1170, h: 760 };
export type Anchor = 'start' | 'middle' | 'end';
export type Box = [number, number, number, number];
export interface MapStation { name: string; x: number; y: number; dx: number; dy: number; anchor: Anchor }
export interface MapState {
  origin: string;
  hot: string[];          // 依名次排列
  selected: string | null;
  color: string;
  route: RouteStep[];
}

const coords = layout.coords as unknown as Record<string, [number, number]>;
const offsets = layout.labels as unknown as Record<string, [number, number, Anchor]>;
const colors = layout.colors as Record<string, string>;
const paths = Object.entries(layout.paths as Record<string, string[]>);
export const lineColor = (code: string) => colors[code.replace(/\d.*/, '')];
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** 全圖平常顯示的站名：轉乘站、端點和有特色資料的站。放大後顯示全部。 */
export const ENDS = new Set('頂埔 南港展覽館 淡水 新北投 廣慈/奉天宮 新店 松山 南勢角 蘆洲 迴龍 動物園 新北產業園區'.split(' '));
/** 全圖字比較大，這些站換個位置才不會壓到線或別的站名。 */
const TWEAK: Record<string, [number, number, Anchor]> = {
  '台北101/世貿': [0, 20, 'middle'], '忠孝新生': [12, 17, 'start'], '民權西路': [10, -16, 'start'], '松江南京': [8, 17, 'start'],
  '南京復興': [8, -16, 'start'], '忠孝復興': [8, 17, 'start'], '大安': [8, 18, 'start'], '國父紀念館': [0, 20, 'middle'], '市政府': [0, -17, 'middle'],
  '北投': [-9, 18, 'end'], '新店': [13, 0, 'start'],
};

export function createMap(names: Record<string, { codes: string[]; features?: unknown }>) {
  const stations: MapStation[] = Object.entries(names).map(([name, s]) => {
    const [x, y] = coords[s.codes.find(c => coords[c])!];
    const [dx, dy, anchor] = offsets[s.codes.find(c => offsets[c])!];
    return { name, x, y, dx, dy, anchor };
  });
  const at = new Map(stations.map(s => [s.name, s]));
  const nameOf = new Map(Object.entries(names).flatMap(([name, s]) => s.codes.map(c => [c, name] as const)));
  const change = (name: string) => new Set(names[name].codes.map(c => c.replace(/\d.*/, ''))).size > 1;
  const weight = (name: string) => ENDS.has(name) ? 2 : change(name) ? 1 : 0;
  const major = new Set(stations.filter(s => weight(s.name) || names[s.name].features).map(s => s.name));
  const point = (code: string) => { const s = at.get(nameOf.get(code)!)!; return s.x + ',' + s.y; };

  // --- Labels: numbered stations first, each at its first free side. Ordinary names only where they fit.
  const box = (x: number, y: number, a: Anchor, text: string, size: number): Box => {
    const w = [...text].reduce((n, c) => n + (/[\x00-\x7f]/.test(c) ? .55 : 1), 0) * size;
    const left = a === 'start' ? x : a === 'end' ? x - w : x - w / 2;
    return [left, y - size * .56, left + w, y + size * .56];
  };
  const overlap = (p: Box, q: Box) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1];
  const SIDES: [number, number, Anchor][] = [[24, 0, 'start'], [0, -31, 'middle'], [0, 31, 'middle'], [-24, 0, 'end'],
    [15, -27, 'start'], [15, 27, 'start'], [-15, -27, 'end'], [-15, 27, 'end'],
    [0, -56, 'middle'], [0, 56, 'middle']];   // 幾站擠在一起時，再往外一排
  /** grow：全圖縮得很小時，把站名放大到看得清楚，再先放端點和轉乘站，放不下的就不寫。 */
  function labels(state: MapState, unit: number, size: number, others: 'none' | 'major' | 'all', frame: Box, grow = 1) {
    const hot = [state.origin, ...state.hot].map(n => at.get(n)!), out: string[] = [];
    const taken: Box[] = hot.map(s => [s.x - 17 * unit, s.y - 17 * unit, s.x + 17 * unit, s.y + 17 * unit]);
    const text = (s: MapStation, x: number, y: number, a: Anchor, f: number, bold: boolean) =>
      `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${f.toFixed(1)}" text-anchor="${a}" dominant-baseline="middle" class="${bold ? 'hot' : ''}" stroke-width="${(5 * unit).toFixed(1)}"${bold ? ` fill="${s.name === state.origin ? '#17282c' : state.color}"` : ''}>${esc(s.name)}</text>`;
    // 照名次排；放不下的那一站改成先放，再排一次。
    const place = (order: MapStation[], tries: number) => {
      for (const s of order) {
        const own = Math.abs(s.dy) > 9 && s.anchor === 'middle' ? SIDES[s.dy > 0 ? 2 : 1] : SIDES[s.anchor === 'end' ? 3 : s.anchor === 'start' ? 0 : 1];
        let best: { bad: number; b: Box; x: number; y: number; a: Anchor } | null = null;
        for (const [dx, dy, a] of [own, ...SIDES]) {
          const away = Math.sign(dy) * Math.max(Math.abs(dy), 17.5 + size * (Math.abs(dy) > 50 ? 1.75 : .56));   // 字越大離圓點越遠，才不會壓到自己
          const y = s.y + away * unit;
          let x = s.x + dx * unit, b = box(x, y, a, s.name, size * unit);
          const over = a === 'middle' ? Math.max(0, b[2] - frame[2]) + Math.min(0, b[0] - frame[0]) : 0;   // 靠邊的站往內移
          if (over) { x -= over; b = box(x, y, a, s.name, size * unit); }
          const outside = (b[0] < frame[0] || b[1] < frame[1] || b[2] > frame[2] || b[3] > frame[3]);
          const bad = taken.filter(t => overlap(b, t)).length + (outside ? 2 : 0);
          if (!best || bad < best.bad) best = { bad, b, x, y, a };
          if (!bad) break;
        }
        if (best!.bad && tries) { taken.length = hot.length; out.length = 0; place([s, ...order.filter(o => o !== s)], tries - 1); return; }
        taken.push(best!.b);
        out.push(text(s, best!.x, best!.y, best!.a, size * unit, true));
      }
    };
    place(hot, 3);
    if (others !== 'none') {
      const rest = stations.filter(s => !hot.includes(s) && (others === 'all' || major.has(s.name)))
        .sort((a, b) => grow > 1 ? weight(b.name) - weight(a.name) : Number(major.has(b.name)) - Number(major.has(a.name)));
      for (const s of rest) {
        const [dx, dy, a] = others === 'major' && TWEAK[s.name] || [s.dx, s.dy, s.anchor];
        const f = others === 'major' ? 16 * grow : major.has(s.name) ? 13 : 12, y = Math.min(frame[3] - f * .86, Math.max(frame[1] + f * .86, s.y + dy * (Math.abs(dy) > 9 ? grow : 1)));
        let x = s.x + dx, b = box(x, y, a, s.name, f);
        const over = Math.max(0, b[2] - frame[2]) + Math.min(0, b[0] - frame[0]);
        if (over) { x -= over; b = box(x, y, a, s.name, f); }
        if (taken.some(t => overlap(b, t))) continue;
        if (grow > 1 && weight(s.name) < 2 && stations.some(o => o !== s && overlap(b, [o.x - 6, o.y - 6, o.x + 6, o.y + 6]))) continue;
        taken.push(b);
        out.unshift(text(s, x, y, a, f, false));
      }
    }
    return out.join('');
  }

  const lines = (width: number, opacity: number) => paths.map(([key, ids]) =>
    `<polyline points="${ids.map(point).join(' ')}" stroke="${colors[key.split('_')[0]]}" stroke-width="${width}" opacity="${opacity}"/>`).join('')
    + `<line x1="${coords.BL08[0]}" y1="${coords.BL08[1]}" x2="${coords.Y17[0]}" y2="${coords.Y17[1]}" stroke="#8a989b" stroke-width="${width / 2}" stroke-dasharray="${width * .7} ${width * .5}"/>`;

  /** 小地圖底部留給「用路線圖選站」按鈕的高度（px），站名不會被蓋住。 */
  const BUTTON = 56;
  /** 首頁的圖。crop 給手機：只框住起站和推薦的站。 */
  function draw(svg: SVGSVGElement, state: MapState, crop: { width: number; height: number } | null, zoomed: boolean) {
    const hot = [state.origin, ...state.hot].map(n => at.get(n)!);
    let view = { ...VIEW }, unit = 1;
    if (crop) {
      const xs = hot.map(s => s.x), ys = hot.map(s => s.y), ratio = crop.width / (crop.height - BUTTON);
      let w = Math.max(...xs) - Math.min(...xs) + 190, h = Math.max(...ys) - Math.min(...ys) + 135;
      w = Math.max(w, 300);
      if (w / h < ratio) w = h * ratio; else h = w / ratio;
      view = { x: (Math.max(...xs) + Math.min(...xs) - w) / 2, y: (Math.max(...ys) + Math.min(...ys) - h) / 2, w, h };
      unit = w / crop.width;
      view.h += BUTTON * unit;
    }
    // 全圖縮到放得下時，站名至少 12px、起站和推薦的站至少 15px。
    const k = crop || zoomed ? 1 : Math.min(svg.clientWidth / VIEW.w, svg.clientHeight / VIEW.h) || 1;
    const w = crop ? 5 * unit : 6, thick = crop ? 7 * unit : 10, r = crop ? 13 * unit : 15;
    const frame: Box = [view.x, view.y, view.x + view.w, view.y + view.h];
    const steps = state.route.map(s => ({ d: point(s.from) + ' ' + point(s.to), c: s.walk ? '#fff' : colors[s.line] })).filter(s => s.d.split(' ')[0] !== s.d.split(' ')[1]);
    const dots = crop ? '' : stations.filter(s => !hot.includes(s)).map(s => `<circle cx="${s.x}" cy="${s.y}" r="5" fill="#fff" stroke="#51656a" stroke-width="2"/>`).join('');
    const marks = hot.map((s, i) => {
      const size = i && s.name === state.selected ? r * 1.2 : r;
      return `<circle cx="${s.x}" cy="${s.y}" r="${size.toFixed(1)}" fill="${i ? state.color : '#17282c'}" stroke="#fff" stroke-width="${(2.6 * unit).toFixed(1)}"/>`
        + (i ? `<text class="num" x="${s.x}" y="${(s.y + r * .5).toFixed(1)}" font-size="${(r * 1.6).toFixed(1)}" text-anchor="middle">${i}</text>` : '');
    }).join('');
    svg.setAttribute('viewBox', [view.x, view.y, view.w, view.h].map(v => v.toFixed(1)).join(' '));
    svg.innerHTML = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines(w, .42)}`
      + steps.map(s => `<polyline points="${s.d}" stroke="#17282c" stroke-width="${thick * 1.5}"/>`).join('')
      + steps.map(s => `<polyline points="${s.d}" stroke="${s.c}" stroke-width="${thick}"/>`).join('')
      + `</g>${dots}${labels(state, unit, crop ? 17 : Math.max(22, 15 / k), crop ? 'none' : zoomed ? 'all' : 'major', frame, Math.max(1, .75 / k))}${marks}<g class="hover"></g>`;
  }

  /** 選站用的大圖，每站都有名字。 */
  function drawPicker(svg: SVGSVGElement, picked: string) {
    svg.innerHTML = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines(6, .7)}</g>`
      + stations.map(s => `<circle cx="${s.x}" cy="${s.y}" r="${s.name === picked ? 11 : 5.5}" fill="${s.name === picked ? '#17282c' : '#fff'}" stroke="${s.name === picked ? '#fff' : '#51656a'}" stroke-width="2"/>`).join('')
      + stations.map(s => `<text x="${s.x + s.dx}" y="${s.y + s.dy}" font-size="${s.name === picked ? 15 : 12}" text-anchor="${s.anchor}" dominant-baseline="middle" class="${s.name === picked ? 'hot' : ''}" fill="#17282c" stroke-width="4">${esc(s.name)}</text>`).join('');
  }

  /** 離指定位置最近的站。太遠就回傳 null。 */
  function nearest(x: number, y: number, reach: number): MapStation | null {
    let best: MapStation | null = null, d = reach;
    for (const s of stations) { const e = Math.hypot(s.x - x, s.y - y); if (e < d) { d = e; best = s; } }
    return best;
  }
  return { draw, drawPicker, nearest, at, nameOf: (code: string) => nameOf.get(code)!, stations, lines, box, overlap };
}
