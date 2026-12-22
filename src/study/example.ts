/** 拿首頁的一次推薦當例子，列出每一項怎麼算。數字和首頁用同一支 engine.ts。 */
import { tripLabel, type HomeResult, type Pick } from '../home/engine';
import { HOME_PREFERENCES } from '../home/page';
import { esc, percent } from '../home/shared';
import { TRIAL_WEIGHTS } from '../lib/trial';

export interface Asked { origin: string; preference: string; periodLabel: string; month: string }

const NONE = '資料不足';
const signed = (v: number) => Math.abs(v) < .0005 ? '0' : (v < 0 ? '−' : '+') + Math.abs(v).toFixed(3);
const wish = (preference: string) => HOME_PREFERENCES.find(p => p[0] === preference)![1];

export function calculation(p: Pick, { origin, preference, periodLabel, month }: Asked): string {
  const b = p.score_breakdown, e = p.evidence, from = esc(origin), trip = p.trip!;
  const raw = (v: number | null, empty = NONE) => v === null ? empty : v.toFixed(2);
  const rows: { name: string; raw: string; how: string; norm: number; weight: number; score: number; none?: boolean; pr?: boolean }[] = [
    { name: '符合你想做的事', raw: raw(b.preference_match.raw, '沒有整理'), how: preference === 'all' ? '五種車站特色分數的平均' : `「${wish(preference)}」的車站特色分數`,
      norm: b.preference_match.normalized, weight: TRIAL_WEIGHTS.w3, score: b.preference_match.weighted },
    { name: '這時段比較熱', raw: raw(b.popularity.raw), how: e.pagerank === null ? '沒有到站紀錄，不加分' : `PageRank ${percent(e.pagerank)} ÷ 六個時段平均 ${percent(e.average!)}`,
      norm: b.popularity.normalized, weight: TRIAL_WEIGHTS.w1, score: b.popularity.weighted, none: b.popularity.raw === null, pr: true },
    { name: '從這站常去', raw: raw(b.connectivity.raw), how: b.connectivity.raw === null ? '沒有可比的紀錄，不加分' : `從${from}去的占比 ${percent(e.share!)} ÷ PageRank ${percent(e.pagerank!)}`,
      norm: b.connectivity.normalized, weight: TRIAL_WEIGHTS.w2, score: b.connectivity.weighted, none: b.connectivity.raw === null, pr: true },
    { name: '旅行成本', raw: b.travel_cost.raw!.toFixed(0), how: `${trip.station_count} 站 + 3 × 轉乘 ${trip.transfer_count} 次`,
      norm: b.travel_cost.normalized, weight: TRIAL_WEIGHTS.w4, score: -b.travel_cost.weighted },
  ];
  return `<div class="scroll" tabindex="0" role="region" aria-label="${esc(p.name)}的算式"><table><caption>從${from}到${esc(p.name)}，${tripLabel(trip)}，${month}${periodLabel}</caption>
    <thead><tr><th scope="col">項目</th><th scope="col">原始值</th><th scope="col">怎麼來</th><th scope="col">換算成 0–1</th><th scope="col">權重</th><th scope="col">加減分</th></tr></thead>
    <tbody>${rows.map(r => `<tr${r.pr ? ' class="pr"' : ''}><th scope="row">${r.name}</th><td>${r.raw}</td><td>${r.how}</td><td>${r.none ? '—' : r.norm.toFixed(2)}</td><td>${r.weight.toFixed(2)}</td><td>${r.none ? '—' : signed(r.score)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row" colspan="5">合計，用來排名次</th><td>${p.total_score.toFixed(3)}</td></tr></tfoot></table></div>
    <p class="note">紅字兩項由 PageRank 算出。換算時和起站以外的所有站比較，「這時段比較熱」最多算 1.8，「從這站常去」最多算 6 再取對數。車站特色分數由人工設定，和 PageRank 無關。</p>`;
}

/** picked 是目前看的站。不在這次推薦裡時改看第一站。 */
export function exampleHtml(result: HomeResult, asked: Asked, picked: string, back: string): string {
  const { origin, preference, periodLabel, month } = asked;
  const lead = `<p>${periodLabel}從${esc(origin)}出發，${preference === 'all' ? '沒有限定想做什麼' : `想找${wish(preference)}`}。`;
  const link = `<p class="links"><a href="${esc(back)}">回到這次推薦</a></p>`;
  if (!result.available) return `${lead}${month}的人流資料不足，沒有推薦，所以也沒有算式。</p>${link}`;
  const pick = result.picks.find(p => p.name === picked) ?? result.picks[0];
  return `${lead}順路推薦這三站，選一站看算式。推薦固定用 ${month}的資料，不跟著上面的資料期間改變。</p>
    <div class="prefs trio" role="group" aria-label="看哪一站的算式">${result.picks.map(p => `<button type="button" data-pick="${esc(p.name)}" aria-pressed="${p === pick}">${esc(p.name)}</button>`).join('')}</div>
    ${calculation(pick, asked)}${link}`;
}
