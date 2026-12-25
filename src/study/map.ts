/** 研究頁的路線圖：每站一個圓，面積代表 PageRank。底圖和站點位置沿用首頁的 map.ts。 */
import { ENDS, VIEW, written, type Anchor, type Box, type MapStation, type createMap } from '../home/map';
import { esc } from '../home/shared';

/** 兩行的英文站名，上下要多留半行。 */
export const extra = (s: MapStation, f: number) => s.text.includes('\n') ? f * .525 : 0;

/** 面積和 PageRank 成正比。沒有資料的站用固定大小的虛線圈，不代表數值。 */
export const radius = (v: number | null) => v === null ? 5 : Math.sqrt(v * 1e5) * .28;

export function drawNetwork(svg: SVGSVGElement, map: ReturnType<typeof createMap>, value: (name: string) => number | null, top: string[], selected: string) {
  const { stations, lines, box, overlap } = map, r = (s: MapStation) => radius(value(s.name));
  // Labels: the chosen station, the ten largest, then line ends for orientation. Each at the side that hides the least.
  const named = [...new Set([selected, ...top])], taken: Box[] = [], text: string[] = [];
  const covers = (b: Box) => stations.reduce((n, s) => {
    const q = r(s), x = Math.max(b[0], Math.min(s.x, b[2])) - s.x, y = Math.max(b[1], Math.min(s.y, b[3])) - s.y;
    return n + (x * x + y * y < q * q ? q > 10 ? 8 : 2 : 0);
  }, 0);
  for (const name of [...named, ...[...ENDS].filter(n => !named.includes(n))]) {
    const s = map.at.get(name)!, big = named.includes(name), f = big ? 22 : 18, d = r(s) + 5, h = extra(s, f);
    const sides: [number, number, Anchor][] = [[d, 0, 'start'], [-d, 0, 'end'], [0, -d - f * .55 - h, 'middle'], [0, d + f * .55 + h, 'middle'],
      [d * .7, -d * .7 - 6 - h, 'start'], [d * .7, d * .7 + 7 + h, 'start'], [-d * .7, -d * .7 - 6 - h, 'end'], [-d * .7, d * .7 + 7 + h, 'end'], [d * .8, -d * .8 - 13 - h, 'start'], [d * .8, d * .8 + 14 + h, 'start']];
    // 兩行的名字比較高，再多試四個離線遠一點的位置
    if (h) for (const a of ['start', 'end'] as const) for (const up of [-1, 1]) sides.push([a === 'start' ? d * .4 : -d * .4, up * (d + f * .55 + h + 2), a]);
    let best: { bad: number; b: Box; x: number; y: number; a: Anchor } | null = null;
    for (const [dx, dy, a] of sides) {
      const x = s.x + dx, y = s.y + dy, b = box(x, y, a, s.text, f);
      const bad = taken.filter(t => overlap(b, t)).length * 20 + covers(b) + (b[0] < VIEW.x || b[2] > VIEW.x + VIEW.w ? 30 : 0);
      if (!best || bad < best.bad) best = { bad, b, x, y, a };
      if (!bad) break;
    }
    if (name !== selected && best!.bad > (named.indexOf(name) >= 0 && named.indexOf(name) < 6 ? 4 : 0)) continue;
    taken.push(best!.b);
    text.push(`<text x="${best!.x.toFixed(1)}" y="${best!.y.toFixed(1)}" font-size="${f}" text-anchor="${best!.a}" dominant-baseline="middle" class="${name === selected ? 'on' : big ? 'big' : ''}">${written(s.text, best!.x)}</text>`);
  }
  svg.setAttribute('viewBox', [VIEW.x, VIEW.y, VIEW.w, VIEW.h].join(' '));
  svg.innerHTML = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines(4, .36)}</g>`
    + [...stations].sort((a, b) => r(b) - r(a)).map(s => `<circle cx="${s.x}" cy="${s.y}" r="${r(s).toFixed(1)}" data-name="${esc(s.name)}" class="${value(s.name) === null ? 'none' : ''}${s.name === selected ? ' on' : ''}"/>`).join('')
    + text.join('') + '<g class="hover"></g>';
}
