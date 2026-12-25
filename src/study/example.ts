/** 拿首頁的一次推薦當例子，列出每一項怎麼算。數字和首頁用同一支 engine.ts。 */
import type { HomeResult, Pick } from '../home/engine';
import { esc, percent } from '../home/shared';
import { words, type Lang } from '../home/words';
import { TRIAL_WEIGHTS } from '../lib/trial';
import { study } from './words';

/** when 例如「平日下午」，span 是累積資料的期間。label 是畫面上的站名，中文不用給。 */
export interface Asked { origin: string; preference: string; when: string; span: string; lang?: Lang; label?: (name: string) => string }

const signed = (v: number) => Math.abs(v) < .0005 ? '0' : (v < 0 ? '−' : '+') + Math.abs(v).toFixed(3);
const wish = (preference: string, lang: Lang) => words[lang].preferences.find(p => p[0] === preference)![1];

export function calculation(p: Pick, { origin, preference, when, span, lang = 'zh', label = n => n }: Asked): string {
  const x = study[lang], b = p.score_breakdown, e = p.evidence, from = esc(label(origin)), to = esc(label(p.name)), trip = p.trip!;
  const raw = (v: number | null, empty = x.none) => v === null ? empty : v.toFixed(2);
  const rows: { name: string; raw: string; how: string; norm: number; weight: number; score: number; none?: boolean; pr?: boolean }[] = [
    { name: x.weights[0][0], raw: raw(b.preference_match.raw, x.unlisted), how: preference === 'all' ? x.meanOfFive : x.featureOf(wish(preference, lang)),
      norm: b.preference_match.normalized, weight: TRIAL_WEIGHTS.w3, score: b.preference_match.weighted },
    { name: x.weights[1][0], raw: raw(b.popularity.raw), how: e.pagerank === null ? x.noArrivals : x.heatHow(percent(e.pagerank), percent(e.average!)),
      norm: b.popularity.normalized, weight: TRIAL_WEIGHTS.w1, score: b.popularity.weighted, none: b.popularity.raw === null, pr: true },
    { name: x.weights[2][0], raw: raw(b.connectivity.raw), how: b.connectivity.raw === null ? x.noShare : x.shareHow(from, percent(e.share!), percent(e.pagerank!)),
      norm: b.connectivity.normalized, weight: TRIAL_WEIGHTS.w2, score: b.connectivity.weighted, none: b.connectivity.raw === null, pr: true },
    { name: x.weights[3][0], raw: b.travel_cost.raw!.toFixed(0), how: x.costHow(trip.station_count, trip.transfer_count),
      norm: b.travel_cost.normalized, weight: TRIAL_WEIGHTS.w4, score: -b.travel_cost.weighted },
  ];
  return `<div class="scroll" tabindex="0" role="region" aria-label="${x.sums(to)}"><table><caption>${x.sumCaption(from, to, words[lang].trip(trip), when, span)}</caption>
    <thead><tr>${x.sumHead.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr${r.pr ? ' class="pr"' : ''}><th scope="row">${r.name}</th><td>${r.raw}</td><td>${r.how}</td><td>${r.none ? '—' : r.norm.toFixed(2)}</td><td>${r.weight.toFixed(2)}</td><td>${r.none ? '—' : signed(r.score)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row" colspan="5">${x.total}</th><td>${p.total_score.toFixed(3)}</td></tr></tfoot></table></div>
    <p class="note">${x.sumNote}</p>`;
}

/** picked 是目前看的站。不在這次推薦裡時改看第一站。 */
export function exampleHtml(result: HomeResult, asked: Asked, picked: string, back: string): string {
  const { origin, preference, when, span, lang = 'zh', label = n => n } = asked, x = study[lang];
  const lead = `<p>${x.asked(when, esc(label(origin)), preference === 'all' ? null : wish(preference, lang))}`;
  const link = `<p class="links"><a href="${esc(back)}">${x.back}</a></p>`;
  if (!result.available) return `${lead}${x.nothing}</p>${link}`;
  const pick = result.picks.find(p => p.name === picked) ?? result.picks[0];
  return `${lead}${x.three(span)}</p>
    <div class="prefs trio" role="group" aria-label="${x.which}">${result.picks.map(p => `<button type="button" data-pick="${esc(p.name)}" aria-pressed="${p === pick}">${esc(label(p.name))}</button>`).join('')}</div>
    ${calculation(pick, asked)}${link}`;
}
