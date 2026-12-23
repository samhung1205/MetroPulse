/** 圖表用百分比定位，字的大小不會跟著圖縮放。每張圖旁邊都有同樣數字的表格。 */

/** 包住 lo 到 hi 的整數刻度，最多 6 條線。 */
export function ticks(lo: number, hi: number, most = 5): number[] {
  if (hi <= lo) hi = lo + Math.max(Math.abs(lo) * .1, 1e-6);
  for (let size = 10 ** Math.floor(Math.log10((hi - lo) / most)); ; size *= 10) for (const k of [1, 2, 5]) {
    const step = size * k, a = Math.floor(lo / step + 1e-9), b = Math.ceil(hi / step - 1e-9);
    if (b - a <= most) return Array.from({ length: b - a + 1 }, (_, i) => Number(((a + i) * step).toPrecision(12)));
  }
}
export const scale = (list: number[]) => (v: number) => (v - list[0]) / (list.at(-1)! - list[0]) * 100;
export const whole = (v: number) => Math.round(v).toLocaleString('en-US');
export const rows = (list: number[], text: (v: number) => string) => { const y = scale(list); return list.map(v => `<div class="gy" style="top:${(100 - y(v)).toFixed(2)}%"><span>${text(v)}</span></div>`).join(''); };
/** 刻度的小數位數要夠分辨相鄰兩條線。 */
export const percentTick = (list: number[]) => { const d = Math.max(0, Math.min(3, Math.ceil(-Math.log10((list[1] - list[0]) * 100) - 1e-9))); return (v: number) => (v * 100).toFixed(d) + '%'; };
