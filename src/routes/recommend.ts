/**
 * MetroPulse — 推薦 API 路由
 * 
 * 核心推薦端點：接收使用者查詢條件，返回 Top N 推薦站點
 * 
 * 推薦流程：
 * 1. 驗證輸入參數
 * 2. 從 D1 取得所有候選資料
 * 3. 調用推薦引擎計算分數
 * 4. 返回排序後的推薦結果
 */

import { Hono } from 'hono';
import {
  Env,
  TimePeriod,
  PreferenceCategory,
  DEFAULT_WEIGHTS,
  TIME_PERIOD_LABELS,
  PREFERENCE_LABELS,
  RecommendationResponse,
} from '../lib/types';
import { nearbyPlaces } from '../lib/nearby';
import { placeTags, preferenceWeights, profileVersion, selectAlternatives } from '../lib/personalization';
import { computeRecommendations } from '../lib/recommender';
import { TRIAL_WEIGHTS, isPartial, rankTrial } from '../lib/trial';
import {
  getRecommendationCandidates,
  getRecommendationStations,
  getLatestDataMonth,
  getDataMonth,
  getDataMonths,
  getRealPageRankMap,
  getPageRankProfiles,
  getRealTransitionMap,
  getDateRange,
  getRangePageRankMap,
  getRangeTransitionMap,
  getHolidayEvent,
} from '../db/queries';
import { jsonDbError } from '../lib/d1-response';

const recommend = new Hono<{ Bindings: Env }>();

// 有效的時段與偏好值
const VALID_PERIODS = Object.keys(TIME_PERIOD_LABELS);
const VALID_PREFERENCES = Object.keys(PREFERENCE_LABELS);

// 資料模式：auto（優先真實）/ real（強制真實）/ synthetic（強制合成）
type DataMode = 'auto' | 'real' | 'synthetic';

// 資料範圍模式：month（既有 Phase 1 行為，預設）/ year（Phase 3A）/ holiday（Phase 3B，generalized range）
type RangeType = 'month' | 'year' | 'holiday';
const VALID_RANGE_TYPES: RangeType[] = ['month', 'year', 'holiday'];

/**
 * 轉乘站在 stations 表每條線各一列（如 BL12／R10 都是台北車站），但 ETL 只用主線代表站碼寫入
 * real_*／range_* 表。從同一實體站的站碼中挑出真的出現在 PageRank 結果裡的那個；找不到就沿用原站碼。
 */
function pickDataStationId(
  sameStationIds: string[],
  prMap: Map<string, unknown>,
  fallback: string
): string {
  return sameStationIds.find(id => prMap.has(id)) ?? fallback;
}

/**
 * GET /api/recommend
 * 
 * 核心推薦 API
 * 
 * Query Parameters:
 *   from       - 出發站 ID (必填)
 *   time_period - 時段代碼 (必填)
 *   preference  - 偏好類別 (必填)
 *   top_n       - 返回數量 (選填，預設 5)
 * 
 * Example:
 *   /api/recommend?from=BL12&time_period=afternoon&preference=food&top_n=5
 */
recommend.get('/', async (c) => {
  // Step 1: 解析與驗證參數
  const from = c.req.query('from');
  const timePeriod = c.req.query('time_period') as TimePeriod;
  const preference = (c.req.query('preference') || 'all') as PreferenceCategory;
  const topN = Math.min(Math.max(parseInt(c.req.query('top_n') || '5'), 1), 20);
  const model = c.req.query('model') ?? 'fixed';
  if (model !== 'fixed' && model !== 'diverse' && model !== 'trial') {
    return c.json({ success: false, error: 'model 請選 fixed、diverse 或 trial' }, 400);
  }
  const dataMode = (c.req.query('data_mode') || 'auto') as DataMode;
  const yearStr = c.req.query('year');
  const monthStr = c.req.query('month');
  const hasYear = yearStr !== undefined;
  const hasMonth = monthStr !== undefined;
  const rangeTypeStr = c.req.query('range_type') || 'month';

  // Phase 3A：range_type 驗證（'month' 是預設值，向下相容 Phase 1 完全不帶 range_type 的呼叫）
  if (!VALID_RANGE_TYPES.includes(rangeTypeStr as RangeType)) {
    return c.json({
      success: false,
      error: `無效的 range_type：${rangeTypeStr}`,
      valid_values: VALID_RANGE_TYPES,
    }, 400);
  }
  const rangeType = rangeTypeStr as RangeType;

  if ((rangeType === 'year' || rangeType === 'holiday') && dataMode === 'synthetic') {
    return c.json({
      success: false,
      error: `data_mode=synthetic 不支援 range_type=${rangeType}`,
      hint: `合成資料沒有${rangeType === 'year' ? '年度' : '連假'}概念；請移除 data_mode=synthetic，或改用 data_mode=real/auto`,
    }, 400);
  }

  let requestedYear: number | null = null;
  let requestedMonth: number | null = null;
  let requestedEventKey: string | null = null;

  if (rangeType === 'holiday') {
    if (hasMonth) {
      return c.json({
        success: false,
        error: 'range_type=holiday 不支援同時指定 month',
        hint: '連假推薦只需要 event_key 與 year（如 range_type=holiday&event_key=lunar-new-year&year=2026），請移除 month 參數',
      }, 400);
    }
    const eventKeyStr = c.req.query('event_key');
    if (!eventKeyStr) {
      return c.json({
        success: false,
        error: 'range_type=holiday 需要 event_key 參數',
        hint: '請提供 event_key（如 event_key=lunar-new-year）',
      }, 400);
    }
    if (!hasYear) {
      return c.json({
        success: false,
        error: 'range_type=holiday 需要 year 參數',
        hint: '請提供 year（如 range_type=holiday&event_key=lunar-new-year&year=2026）',
      }, 400);
    }
    requestedYear = parseInt(yearStr!, 10);
    if (!Number.isInteger(requestedYear)) {
      return c.json({
        success: false,
        error: 'year 格式錯誤',
        hint: 'year 需為西元年整數',
      }, 400);
    }
    requestedEventKey = eventKeyStr;
  } else if (rangeType === 'year') {
    if (hasMonth) {
      return c.json({
        success: false,
        error: 'range_type=year 不支援同時指定 month',
        hint: '年度推薦只需要 year（如 range_type=year&year=2025），請移除 month 參數',
      }, 400);
    }
    if (!hasYear) {
      return c.json({
        success: false,
        error: 'range_type=year 需要 year 參數',
        hint: '請提供 year（如 range_type=year&year=2025）',
      }, 400);
    }
    requestedYear = parseInt(yearStr!, 10);
    if (!Number.isInteger(requestedYear)) {
      return c.json({
        success: false,
        error: 'year 格式錯誤',
        hint: 'year 需為西元年整數',
      }, 400);
    }
  } else {
    // range_type=month（既有 Phase 1 行為，完全不變）
    if (hasYear !== hasMonth) {
      return c.json({
        success: false,
        error: 'year 與 month 必須成對提供',
        hint: '請同時提供 year 與 month（如 year=2026&month=1），或都不提供以使用最新月份',
      }, 400);
    }

    if (hasYear && hasMonth) {
      requestedYear = parseInt(yearStr!, 10);
      requestedMonth = parseInt(monthStr!, 10);
      if (!Number.isInteger(requestedYear) || !Number.isInteger(requestedMonth) || requestedMonth < 1 || requestedMonth > 12) {
        return c.json({
          success: false,
          error: 'year/month 格式錯誤',
          hint: 'year 需為西元年整數，month 需為 1-12 的整數',
        }, 400);
      }
      if (dataMode === 'synthetic') {
        return c.json({
          success: false,
          error: 'data_mode=synthetic 不支援指定 year/month',
          hint: '合成資料沒有月份概念；請移除 year/month，或改用 data_mode=real/auto',
        }, 400);
      }
    }
  }

  if (!from) {
    return c.json({
      success: false,
      error: '缺少必填參數：from（出發站 ID）',
      hint: '請提供出發站代碼，如 from=BL12',
    }, 400);
  }

  if (!timePeriod || !VALID_PERIODS.includes(timePeriod)) {
    return c.json({
      success: false,
      error: `無效的時段：${timePeriod}`,
      valid_values: VALID_PERIODS,
    }, 400);
  }

  if (!VALID_PREFERENCES.includes(preference)) {
    return c.json({
      success: false,
      error: `無效的偏好類別：${preference}`,
      valid_values: VALID_PREFERENCES,
    }, 400);
  }

  try {
    // Step 2: 確認出發站存在
    const stations = await getRecommendationStations(c.env.mrt_rank_db, from);
    const fromStation = stations.find(s => s.id === from);
    if (!fromStation) {
      return c.json({
        success: false,
        error: `找不到出發站：${from}`,
        hint: '請使用有效的站點代碼，如 BL12（台北車站）、R30（台北101/世貿）',
      }, 404);
    }

    // 同一實體站的所有站碼：用來找出有資料的代表站碼（dataFromId），並且不把出發站本身推薦回去
    const sameStationIds = stations.filter(s => s.name_zh === fromStation.name_zh).map(s => s.id);
    let dataFromId = from;

    // Step 3: 決定資料來源（真實 vs 合成；range_type=year/holiday 走完全獨立的 generalized range 路徑）
    let usedRealData = false;
    let realDataMonth: { year: number; month: number; label: string } | null = null;
    let realPrMap: Map<string, { pr_value: number; normalized_score: number }> | null = null;
    let realTransMap: Map<string, { flow_count: number; transition_prob: number }> | null = null;
    let yearRangeLabel: string | null = null;
    let yearRangeMeta: { range_id: string; day_count: number; expected_day_count: number; start_date: string; end_date: string } | null = null;
    let holidayRangeLabel: string | null = null;
    let holidayEventName: string | null = null;
    let holidayRangeMeta: { range_id: string; day_count: number; expected_day_count: number; start_date: string; end_date: string } | null = null;

    if (rangeType === 'holiday' && dataMode !== 'synthetic') {
      const rangeId = `holiday:${requestedEventKey}:${requestedYear}`;

      // 三種狀態必須區分清楚：event 不存在／event 存在但 daily coverage 不完整／event 已完整 materialize。
      const holidayEvent = await getHolidayEvent(c.env.mrt_rank_db, requestedEventKey!, requestedYear!);
      if (!holidayEvent) {
        return c.json({
          success: false,
          error: `找不到連假事件：${requestedEventKey} ${requestedYear} 年`,
          hint: '這個 event_key/year 尚未登錄在 holiday_events；請確認 event_key 拼字或改用其他年份',
        }, 404);
      }

      const dateRange = await getDateRange(c.env.mrt_rank_db, rangeId);
      if (!dateRange) {
        return c.json({
          success: false,
          error: `${holidayEvent.name_zh}（${requestedYear} 年）已登錄，但尚未計算逐日資料覆蓋狀態`,
          hint: '這個連假事件的 daily_od_flow 覆蓋尚未被計算過，暫時無法提供連假推薦',
        }, 404);
      }
      if (!dateRange.is_complete) {
        return c.json({
          success: false,
          error: `${holidayEvent.name_zh}（${requestedYear} 年）的旅運資料不完整，目前無法提供連假推薦`,
          hint: '連假推薦需要整段連假期間每一天、每個既有時段都有逐日資料才會計算；不完整連假不會假裝成完整，也不會用缺天數/缺時段補 0',
          coverage: {
            actual_day_count: dateRange.day_count,
            expected_day_count: dateRange.expected_day_count,
            start_date: dateRange.start_date,
            end_date: dateRange.end_date,
            note: dateRange.coverage_note,
          },
        }, 404);
      }

      if (dataMode === 'real' || dataMode === 'auto') {
        const prMap = await getRangePageRankMap(c.env.mrt_rank_db, rangeId, timePeriod);
        const transFromId = pickDataStationId(sameStationIds, prMap, from);
        const transMap = await getRangeTransitionMap(c.env.mrt_rank_db, transFromId, rangeId, timePeriod);
        if (prMap.size > 0) {
          usedRealData = true;
          dataFromId = transFromId;
          realPrMap = prMap;
          realTransMap = transMap;
          holidayRangeLabel = dateRange.label || `${requestedYear}年${holidayEvent.name_zh}`;
          holidayEventName = holidayEvent.name_zh;
          holidayRangeMeta = {
            range_id: rangeId,
            day_count: dateRange.day_count ?? 0,
            expected_day_count: dateRange.expected_day_count ?? 0,
            start_date: dateRange.start_date,
            end_date: dateRange.end_date,
          };
        }
      }
    } else if (rangeType === 'year' && dataMode !== 'synthetic') {
      const rangeId = `year:${requestedYear}`;
      const dateRange = await getDateRange(c.env.mrt_rank_db, rangeId);

      if (!dateRange) {
        return c.json({
          success: false,
          error: `找不到 ${requestedYear} 年的旅運資料`,
          hint: `${requestedYear} 年尚未匯入任何逐日資料，無法提供年度推薦`,
        }, 404);
      }
      if (!dateRange.is_complete) {
        return c.json({
          success: false,
          error: `${requestedYear} 年的旅運資料不完整，目前無法提供年度推薦`,
          hint: '年度推薦需要全年 365（閏年 366）天的逐日資料才會計算；不完整年度不會假裝成全年，也不會用缺月份補 0',
          coverage: {
            actual_day_count: dateRange.day_count,
            expected_day_count: dateRange.expected_day_count,
            start_date: dateRange.start_date,
            end_date: dateRange.end_date,
            note: dateRange.coverage_note,
          },
        }, 404);
      }

      if (dataMode === 'real' || dataMode === 'auto') {
        const prMap = await getRangePageRankMap(c.env.mrt_rank_db, rangeId, timePeriod);
        const transFromId = pickDataStationId(sameStationIds, prMap, from);
        const transMap = await getRangeTransitionMap(c.env.mrt_rank_db, transFromId, rangeId, timePeriod);
        if (prMap.size > 0) {
          usedRealData = true;
          dataFromId = transFromId;
          realPrMap = prMap;
          realTransMap = transMap;
          yearRangeLabel = dateRange.label || `${requestedYear}年（全年）`;
          yearRangeMeta = {
            range_id: rangeId,
            day_count: dateRange.day_count ?? 0,
            expected_day_count: dateRange.expected_day_count ?? 0,
            start_date: dateRange.start_date,
            end_date: dateRange.end_date,
          };
        }
      }
    } else if (rangeType === 'month' && dataMode !== 'synthetic') {
      let targetMonth: { year: number; month: number; label: string } | null;
      if (requestedYear !== null && requestedMonth !== null) {
        targetMonth = await getDataMonth(c.env.mrt_rank_db, requestedYear, requestedMonth);
        if (!targetMonth) {
          const available = await getDataMonths(c.env.mrt_rank_db);
          const availableLabel = available.length
            ? available.map(m => `${m.year}-${String(m.month).padStart(2, '0')}`).join('、')
            : '（目前無任何已匯入月份）';
          return c.json({
            success: false,
            error: `找不到 ${requestedYear} 年 ${requestedMonth} 月的旅運資料`,
            hint: `目前可用月份：${availableLabel}`,
          }, 404);
        }
      } else {
        targetMonth = await getLatestDataMonth(c.env.mrt_rank_db);
      }

      if (targetMonth && (dataMode === 'real' || dataMode === 'auto')) {
        const prMap = await getRealPageRankMap(c.env.mrt_rank_db, targetMonth.year, targetMonth.month, timePeriod);
        const transFromId = pickDataStationId(sameStationIds, prMap, from);
        const transMap = await getRealTransitionMap(c.env.mrt_rank_db, transFromId, targetMonth.year, targetMonth.month, timePeriod);
        if (prMap.size > 0) {
          usedRealData = true;
          dataFromId = transFromId;
          realDataMonth = targetMonth;
          realPrMap = prMap;
          realTransMap = transMap;
        }
      }
    }

    // Step 4: 取得候選資料（以有資料的代表站碼查詢，R10 出發與 BL12 出發得到相同結果）
    if (!usedRealData && (dataMode === 'real' || requestedYear !== null || rangeType !== 'month')) {
      return c.json({ success: false, error: '指定範圍缺少旅運排名資料，請改選其他範圍。' }, 404);
    }
    const personalized = model === 'diverse' && usedRealData;
    const trial = model === 'trial' && usedRealData;
    const weights = personalized ? preferenceWeights(preference) : trial ? TRIAL_WEIGHTS : DEFAULT_WEIGHTS;
    let candidates = await getRecommendationCandidates(
      c.env.mrt_rank_db,
      stations,
      dataFromId,
      timePeriod,
      !usedRealData,
      !personalized
    );

    // 若有真實資料，覆蓋候選資料中的 PR 值和轉移機率
    if (usedRealData && realPrMap && realTransMap) {
      // Only rank research representatives. Never fill gaps from demo tables.
      const representatives = realPrMap;
      candidates = candidates.filter(c => representatives.has(c.station.id));
      for (const candidate of candidates) {
        if (personalized) candidate.tags = placeTags(candidate.station.id, timePeriod);
        const realPr = realPrMap.get(candidate.station.id);
        if (realPr) {
          candidate.prScore = {
            station_id: candidate.station.id,
            time_period: timePeriod,
            pr_value: realPr.pr_value,
            pr_rank: null,
            normalized_score: realPr.normalized_score,
          };
        }
        const realTrans = realTransMap.get(candidate.station.id);
        if (realTrans && realTrans.flow_count > 0) {
          candidate.transitionProb = {
            from_station_id: dataFromId,
            to_station_id: candidate.station.id,
            time_period: timePeriod,
            raw_flow: realTrans.flow_count,
            transition_prob: realTrans.transition_prob,
            normalized_prob: realTrans.transition_prob,
          };
        }
      }
    }

    // Step 5: 計算推薦
    const range = holidayRangeMeta ?? yearRangeMeta;
    const startDate = range?.start_date
      ?? (realDataMonth ? `${realDataMonth.year}-${String(realDataMonth.month).padStart(2, '0')}-01` : '');
    const chosen = trial ? rankTrial({
      origin: dataFromId, period: timePeriod, preference, candidates, startDate,
      flow: realTransMap && !isPartial(dataFromId, startDate) ? realTransMap : new Map(),
      pagerank: await getPageRankProfiles(c.env.mrt_rank_db,
        range ? { rangeId: range.range_id } : { year: realDataMonth!.year, month: realDataMonth!.month }),
    }, topN) : null;
    const ranked = chosen ? chosen.recommendations : computeRecommendations(
      dataFromId,
      timePeriod,
      preference,
      candidates,
      weights,
      personalized && preference !== 'all' ? Math.max(15, topN) : topN,
      sameStationIds
    );

    const recommendations = personalized ? selectAlternatives(ranked, preference, topN) : ranked;
    const hasOrigin = realTransMap && !(trial && isPartial(dataFromId, startDate)) && [...realTransMap.values()].some(row => row.flow_count > 0);
    const includePlaces = personalized && c.req.query('places') === '1';
    for (const rec of recommendations) {
      if (includePlaces) rec.nearby = nearbyPlaces(rec.station.id, timePeriod, preference, profileVersion);
      rec.flow_status = !usedRealData ? 'synthetic' : !hasOrigin ? 'no_origin'
        : (realTransMap?.get(rec.station.id)?.flow_count ?? 0) > 0 ? 'observed' : 'no_pair';
    }

    // Step 6: 組裝回應
    const response: RecommendationResponse = {
      success: true,
      query: {
        from_station: { id: fromStation.id, name: fromStation.name_zh },
        time_period: timePeriod,
        time_period_label: TIME_PERIOD_LABELS[timePeriod],
        preference,
        preference_label: PREFERENCE_LABELS[preference],
        top_n: topN,
      },
      recommendations,
      metadata: {
        algorithm: 'PageRank-based Weighted Recommendation',
        weights,
        model: personalized ? 'diverse' : trial ? 'trial' : 'fixed',
        ...(chosen ? { eligible_stations: chosen.eligible } : {}),   // 其他公式的回應維持原樣
        profile_version: personalized ? profileVersion : null,
        gamma: 0.85,
        total_stations_evaluated: candidates.length,
        origin_flow_available: usedRealData ? Boolean(hasOrigin) : null,
        data_source: usedRealData ? 'real' : 'synthetic',
        data_month: realDataMonth ? `${realDataMonth.year}年${realDataMonth.month}月` : null,
        data_year: realDataMonth ? realDataMonth.year : null,
        data_month_num: realDataMonth ? realDataMonth.month : null,
        // Phase 3A/3B 新增：generalized range 的確認後 metadata（前端必須用這裡的值顯示實際資料範圍，
        // 不可用送出前的草稿選擇冒充——range_type/range_label 只在真的用了該 range 的資料時才非 null）
        range_type: holidayRangeMeta ? 'holiday' : (yearRangeMeta ? 'year' : (realDataMonth ? 'month' : null)),
        range_label: holidayRangeMeta ? holidayRangeLabel : (yearRangeMeta ? yearRangeLabel : (realDataMonth ? `${realDataMonth.year}年${realDataMonth.month}月` : null)),
        range: holidayRangeMeta ? {
          range_id: holidayRangeMeta.range_id,
          range_type: 'holiday',
          event_key: requestedEventKey,
          event_name: holidayEventName,
          year: requestedYear,
          start_date: holidayRangeMeta.start_date,
          end_date: holidayRangeMeta.end_date,
          day_count: holidayRangeMeta.day_count,
          expected_day_count: holidayRangeMeta.expected_day_count,
          is_complete: true,
        } : yearRangeMeta ? {
          range_id: yearRangeMeta.range_id,
          range_type: 'year',
          year: requestedYear,
          start_date: yearRangeMeta.start_date,
          end_date: yearRangeMeta.end_date,
          day_count: yearRangeMeta.day_count,
          expected_day_count: yearRangeMeta.expected_day_count,
          is_complete: true,
        } : null,
      } as any,
    };

    return c.json(response);
  } catch (error) {
    console.error('Recommendation error:', error);
    return jsonDbError(c, error);
  }
});

/**
 * GET /api/recommend/options
 * 取得推薦表單可選的選項（前端下拉選單用）
 */
recommend.get('/options', async (c) => {
  try {
    // 取得所有站點作為出發站選項
    const result = await c.env.mrt_rank_db.prepare(
      `SELECT id, name_zh, line, line_color, is_transfer_station 
       FROM stations ORDER BY line, station_number`
    ).all();

    return c.json({
      success: true,
      stations: result.results ?? [],
      time_periods: Object.entries(TIME_PERIOD_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
      preferences: Object.entries(PREFERENCE_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
      weights: DEFAULT_WEIGHTS,
    });
  } catch (error) {
    return jsonDbError(c, error);
  }
});

export default recommend;
