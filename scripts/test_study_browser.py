"""Research page acceptance in a real browser, against a site whose Pages Functions all fail.
Build and serve as in test_home_browser.py, then: python3 scripts/test_study_browser.py http://127.0.0.1:4191 <screenshot folder>
"""
import json, os, re, sys
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright
from page_checks import CONTRAST, SMALL

BASE, SHOTS = sys.argv[1].rstrip('/'), Path(sys.argv[2])
SHOTS.mkdir(parents=True, exist_ok=True)
ROOT = Path(__file__).resolve().parent.parent
data = lambda f: json.loads((ROOT/'public/data'/f).read_text())
INDEX = json.loads((ROOT/'src/data/study-index.json').read_text())
HOME = INDEX['months'][-1]; label = lambda m: f'{m[:4]} 年 {int(m[4:])} 月'; LABEL = label(HOME)
NEWEST = data(f'{HOME}/stations.json'); COUNT = sum(s is None for s in NEWEST['status'])
SHUT = [n for n, s in zip(NEWEST['stations'], NEWEST['status']) if s and s != 'no_arrivals']   # no departures either
FIT = {(r['kind'], r['period']): r for r in json.loads((ROOT/'src/data/pagerank-arrivals.json').read_text())['rows']}
def fits(text, kind, period):   # correlation, the largest gap and its station, as computed by numpy
    r = FIT[kind, period]; name, gap = max(r['low'], r['high'], key=lambda x: abs(x[1])); return all(x in text for x in (f"{r['pearson']:.4f}", name, f'{abs(gap):.1f}%'))
SIZES = {390: 844, 768: 1024, 1280: 900}
READY = "document.querySelector('#top li') && [...document.querySelectorAll('[aria-busy]')].every(e => e.getAttribute('aria-busy') === 'false')"
PCT = "list => list.map(v => v === null ? null : (v * 100).toFixed(2) + '%')"   # JavaScript's own rounding
results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print('PASS' if ok else 'FAIL', name, detail)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'))
    requests, problems = [], []
    def page_at(width, touch=False):
        ctx = browser.new_context(viewport={'width': width, 'height': SIZES[width]}, has_touch=touch)
        page = ctx.new_page(); page.set_default_timeout(8000)
        page.on('request', lambda r: requests.append(r.url))
        page.on('response', lambda r: problems.append(f'{r.status} {r.url}') if r.url.startswith(BASE) and r.status >= 400 else None)
        page.on('pageerror', lambda e: problems.append(str(e)))
        return page
    def go(page, query='', path='/study'):
        a, _, b = query.partition('#')
        for key, value in (('days', 'weekday'), ('time_period', 'afternoon')):   # without them the page follows the clock
            if key + '=' not in a: a += ('&' if a else '?') + f'{key}={value}'
        query = a + _ + b
        page.goto(BASE + path + query); page.wait_for_function(READY); page.evaluate('document.fonts.ready')
    text = lambda page, q: page.inner_text(q).replace('\n', ' ')

    # --- Three widths, tables closed and open
    for width in SIZES:
        page = page_at(width); go(page, '?station=R28')
        page.screenshot(path=SHOTS/f'study-{width}.png'); page.screenshot(path=SHOTS/f'study-{width}-full.png', full_page=True)
        page.click('#more'); page.evaluate("document.querySelectorAll('details').forEach(d => { d.open = true })"); page.wait_for_selector('.calc table'); page.wait_for_function(READY)
        page.locator('#example').screenshot(path=SHOTS/f'study-{width}-example-open.png')
        wide = page.evaluate('document.documentElement.scrollWidth'); check(f'{width}: 沒有橫向捲動', wide <= width, wide)
        check(f'{width}: 按鈕和欄位至少 44px', not page.evaluate(SMALL), page.evaluate(SMALL))
        c = page.evaluate(CONTRAST); check(f'{width}: 文字對比至少 4.5', not c['bad'], f"最低 {c['lowest']:.2f} {c['bad']}")
        cut = page.evaluate("""() => { const names = [...document.querySelectorAll('.plot span, .plot .names span')].filter(e => e.checkVisibility() && e.textContent), w = document.documentElement.clientWidth;
          return names.map(e => [e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.left < 0 || r.right > w).map(x => x[0]) }"""); check(f'{width}: 圖上的字沒有超出畫面', not cut, cut)
        plain = page.evaluate("[...document.querySelectorAll('.weights i, .legend span')].filter(e => { const s = e.matches('i') ? getComputedStyle(e) : getComputedStyle(e, '::before'); return s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.borderTopWidth === '0px' || !(parseFloat(s.width) > 5) }).map(e => e.className)"); check(f'{width}: 權重長條和年份圖例都有顏色', not plain and page.locator('.legend span').count() == 2, plain)
        body = page.inner_text('body'); check(f'{width}: 沒有分鐘數', not re.search(r'分鐘|\d+ ?分(?!數)', body))
        check(f'{width}: 標示月份和不是即時人潮', LABEL in body and '不是即時人潮' in body)
        page.evaluate("document.querySelector('#compare').scrollIntoView()"); page.wait_for_timeout(80)
        check(f'{width}: 往下捲時段仍在畫面上方', page.evaluate("Math.abs(document.querySelector('.periods').getBoundingClientRect().top) < 2"))
        page.context.close()

    # --- Widths in between: controls stay on one line and inside the page
    page = page_at(1280); go(page, '?station=R28&range=qingming-childrens-day-2025&from=R03#example'); page.wait_for_selector('.calc table'); bad = []
    for width in (320, 360, 430, 600, 767, 768, 820, 900, 1019, 1020, 1100, 1440):
        page.set_viewport_size({'width': width, 'height': 900}); page.evaluate('scrollTo(0, 0)'); page.wait_for_timeout(60)
        bad += page.evaluate("""w => { const out = [], one = e => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size === 1 }
          for (const e of document.querySelectorAll('.periods b, .periods span, .range label, .head nav a, .intro .note')) if (e.checkVisibility() && !one(e)) out.push([w, '折行', e.textContent]);
          for (const e of document.querySelectorAll('.periods button, .range .value, .trio button, .calc table')) { const r = e.getBoundingClientRect(); if (r.left < 0 || r.right > w || e.scrollWidth > e.clientWidth + 1) out.push([w, '超出', e.id || e.textContent]) }
          const a = document.querySelector('.periods').getBoundingClientRect(), b = document.querySelector('.range').getBoundingClientRect(); if (a.right > b.left && a.bottom > b.top + 1) out.push([w, '重疊'])
          const t = document.querySelector('.calc table').getBoundingClientRect(), f = document.querySelector('.calc tfoot td').getBoundingClientRect(); if (Math.abs(t.right - f.right) > 1) out.push([w, '合計沒有靠右'])
          if (document.documentElement.scrollWidth > w) out.push([w, '橫向捲動']); return out }""", width)
    check('320 到 1440 寬：時段和期間不折行、不重疊、不超出', not bad, bad[:6]); page.context.close()

    # --- Every month, year and holiday, against the files
    page = page_at(1280); go(page, '?station=R28'); bad = []
    options = page.eval_on_selector_all('#range option', 'o => o.map(x => x.value)')
    check('月份、全年、連假都在選單裡', sorted(options) == sorted(INDEX['months'] + [r['id'] for r in INDEX['ranges']]), len(options))
    for k, id in enumerate(options):
        period = ('morning_peak', 'morning', 'noon', 'afternoon', 'evening_peak', 'night')[k % 6]; month = id in INDEX['months']
        page.select_option('#range', id); page.click(f'[data-period={period}]'); page.wait_for_function(READY)
        d = data(f'{id}/stations.json' if month else f'ranges/{id}.json'); pr, rank = (d[f]['all'][period] if month else d[f][period] for f in ('pagerank', 'rank'))
        shown = page.evaluate(PCT, pr); want = sorted((r, n, v) for r, n, v in zip(rank, d['stations'], shown) if v)
        top = [tuple(x) for x in page.evaluate("[...document.querySelectorAll('#top li')].map(l => [Number(l.querySelector('.no').textContent), l.querySelector('b').textContent, l.querySelector('.num').textContent])")]
        rest = page.evaluate("[...document.querySelectorAll('#rest li')].map(l => l.children[1].textContent)")
        i = d['stations'].index('淡水'); picked = text(page, '#picked')
        if top != want[:10] or rest != [n for _, n, _ in want[10:100]] or f'第 {rank[i]} 名' not in picked or shown[i] not in picked or page.locator('#kinds').is_visible() != month or page.locator('#net circle.none[data-name]').count() != pr.count(None) or page.locator('#scatter .pt').count() != 119 - pr.count(None): bad.append((id, period, top[:2], picked))
    check(f'{len(options)} 個期間的前 100 名、選定站和散布圖都和資料檔一致', not bad, bad[:2])
    check('連假標示日期和天數', re.search(r'\d+ 年 \d+ 月 \d+ 日到 .*共 \d+ 天', text(page, '#days')), text(page, '#days'))

    # --- Text of the comparison changes with the period and the kind of day
    go(page, '?station=R28'); a = text(page, '#compare-text'); check('平日下午寫相關係數、最大差距和站名', re.search(LABEL + rf'平日下午，{COUNT} 站的相關係數是 0\.\d{{4}}。差距最大的是\S+，PageRank 比人次推算的[高低] [\d.]+%', a) and fits(a, 'weekday', 'afternoon') and '幾乎一樣' not in page.inner_text('body'), a)
    page.click('[data-period=morning_peak]'); b = text(page, '#compare-text'); check('平日早上寫最大差距是哪一站', '平日早上' in b and fits(b, 'weekday', 'morning_peak'), b)
    page.click('[data-kind=weekend]'); c = text(page, '#compare-text'); check('切到假日，說明一起換', '假日早上' in c and fits(c, 'weekend', 'morning_peak'), c)
    check('沒有寫 PageRank 比較準', '有差距不代表 PageRank 比較準' in page.inner_text('#compare') and page.inner_text('body').count('比較準') == 1)

    # --- Reading a chart with the mouse, choosing a station on the map and in the list
    page.click('[data-period=afternoon]'); page.locator('#trend .plot').scroll_into_view_if_needed(); plot = page.locator('#trend .plot').bounding_box(); h = data('station/淡水.json')
    page.mouse.move(plot['x'] + plot['width'] * 10.5 / len(INDEX['months']), plot['y'] + 90); got = text(page, '#trend .read'); check('折線圖讀數', got == f"{page.evaluate(PCT, h['pagerank']['afternoon'])[10]} 2025 年 11 月", got)
    page.mouse.move(5, 5); check('滑鼠離開回到所選月份', LABEL in text(page, '#trend .read'))
    page.evaluate('scrollTo(0, 0)'); at = page.evaluate("() => { const p = new DOMPoint(645, 580).matrixTransform(document.querySelector('#net').getScreenCTM()); return [p.x, p.y] }")
    page.mouse.click(*at); page.wait_for_function(READY); check('點路線圖換站，全頁一起換', '公館' in text(page, '#picked') and '公館' in text(page, '#trend h3') and '公館' in text(page, '#holiday-title') and '公館' in text(page, '#scatter-read') and page.input_value('#from') == '公館')
    page.click('#top li:nth-child(2) button'); page.wait_for_function(READY); check('點前十名換站', '西門' in text(page, '#trend h3') and page.evaluate("document.activeElement.dataset.name") == '西門')

    # --- Holidays: two years, one year only
    for id, count in (('#range', len(INDEX['months']) + len(INDEX['ranges'])), ('#event', len(INDEX['events']))):
        was = page.input_value(id); page.click(id + '-button'); menu = page.locator(id + '-list'); page.wait_for_timeout(350); box, field, view = menu.bounding_box(), page.locator(id + '-button').bounding_box(), page.viewport_size
        items = menu.locator('[data-value]').count(); page.keyboard.press('ArrowDown'); moved = page.input_value(id) == was; page.keyboard.press('Escape'); menu.wait_for(state='hidden')
        check(id + ' 清單和欄位同寬、相連，沒有超出畫面', items == count and moved and page.input_value(id) == was and abs(box['width'] - field['width']) < 1 and abs(box['x'] - field['x']) < 1 and abs(box['y'] - field['y'] - field['height']) < 3 and box['y'] + box['height'] <= view['height'] + 1, (items, box, field))
    for e in INDEX['events']:
        page.select_option('#event', e['key']); bars = page.locator('#holiday .cols i').count(); say = text(page, '#holiday .say')
        check(f"{e['name']}：{len(e['ranges'])} 年", bars == 6 * len(e['ranges']) and (f"目前只有 {e['ranges'][0][-4:]} 年" in say) == (len(e['ranges']) == 1), say)

    # --- No data is never 0 or a rank
    for code, name in {'Y08': '十四張', **{data('station-info.json')['stations'][n]['codes'][0]: n for n in SHUT}}.items():
        go(page, f'?station={code}'); page.evaluate("document.querySelectorAll('details').forEach(d => { d.open = true })")
        parts = {q: text(page, q) for q in ('#picked', '#trend', '#holiday', '#scatter-read')}
        table = page.evaluate("[...document.querySelectorAll('#trend td, #holiday td')].map(e => e.textContent)")
        check(f'{name}：四處都寫資料不足，沒有 0 或名次', all('資料不足' in t for t in parts.values()) and not re.search(r'第 \d+ 名', ' '.join(parts.values())) and '0' not in table and page.locator('#trend .plot, #holiday .plot').count() == 0, parts['#picked'])
        page.screenshot(path=SHOTS/f'study-1280-no-data-{code}.png', full_page=True)
    page.context.close()

    # --- Every station opens
    page = page_at(1280); go(page); info = data('station-info.json')['stations']; bad = []
    for name, s in info.items():
        page.evaluate("c => { const i = document.querySelector('#from'); i.focus(); i.value = c; i.dispatchEvent(new Event('input')); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })) }", s['codes'][0])
        page.wait_for_function("n => document.querySelector('#trend h3')?.textContent.startsWith(n + '，') && " + READY, arg=name)
        if name not in text(page, '#picked') or name not in text(page, '#holiday-title'): bad.append(name)
    check('119 站都能選', len(info) == 119 and not bad, bad); page.context.close()

    # --- Keyboard only
    page = page_at(1280); go(page); focus = lambda: page.evaluate("document.activeElement.id || document.activeElement.dataset.period || document.activeElement.tagName")
    def tab(to):
        for _ in range(60):
            page.keyboard.press('Tab')
            if focus() == to: return True
        return False
    page.keyboard.press('Tab'); check('第一個 Tab 是跳到內容', page.evaluate("document.activeElement.className") == 'skip')
    done = tab('night'); page.keyboard.press('Enter'); done &= tab('range-button'); [page.keyboard.press(k) for k in ('ArrowDown', 'ArrowDown', 'Enter')]; page.wait_for_function(READY)
    done &= tab('from'); page.keyboard.type('gongguan'); page.keyboard.press('Enter'); page.wait_for_function("document.querySelector('#trend h3')?.textContent.startsWith('公館')")
    done &= tab('event-button'); [page.keyboard.press(k) for k in ('Enter', 'ArrowDown', 'Enter')]; q = page.evaluate('location.search')
    check('只用鍵盤換時段、月份、車站和連假', done and all(x in q for x in ('night', 'range=' + INDEX['months'][-2], 'station=G07', 'holiday=peace-memorial-day')), q)
    done = tab('SUMMARY'); page.keyboard.press('Enter'); check('鍵盤展開數字表', done and page.locator('#holidays[open], #months[open]').count() == 1)

    go(page, '?station=R28&from=R28&days=holiday&time_period=night&preference=food#example'); page.wait_for_selector('.calc table')
    check('連假的推薦帶到算式，人次比較改看假日', '連假晚上從淡水出發，想找美食' in text(page, '.calc') and page.get_attribute('[data-kind=weekend]', 'aria-pressed') == 'true' and '假日晚上' in text(page, '#compare-text'))
    page.click('[data-kind=weekday]'); check('換人次比較的日子，算式還是同一次推薦', '連假晚上' in text(page, '.calc') and 'days=holiday' in page.url and 'compare=weekday' in page.url, page.url)

    # --- The address restores everything; the old address and the homepage lead here
    go(page, q); check('網址可還原', '公館' in text(page, '#picked') and '晚上' in text(page, '#picked') and page.input_value('#range') == INDEX['months'][-2] and page.input_value('#event') == 'peace-memorial-day')
    go(page, '?station=BL11', '/analytics'); check('/analytics 轉到研究頁，保留條件', urlsplit(page.url).path == '/study' and '西門' in text(page, '#picked'), page.url)
    page.goto(BASE + '/?from=R28&time_period=night&preference=food'); page.wait_for_selector('#why a'); first = page.inner_text('#results .name >> nth=0')
    page.click('.top-nav a[href^="/study"]'); page.wait_for_function(READY); check('從首頁選單進來，選好起站和時段', '淡水 晚上' in text(page, '#picked'), text(page, '#picked'))
    page.go_back(); page.wait_for_selector('#why a'); three = page.eval_on_selector_all('#results .name', 'e => e.map(x => x.textContent)'); page.click('#results [data-row="1"]')
    page.click('#why a[href*="/study"]'); page.wait_for_function(READY); page.wait_for_selector('.calc table'); page.wait_for_timeout(300)
    shown = lambda: page.eval_on_selector_all('[data-pick]', "e => e.map(x => [x.dataset.pick, x.getAttribute('aria-pressed')])")
    y = page.evaluate("[document.querySelector('#example').getBoundingClientRect().top, document.querySelector('.periods').getBoundingClientRect().bottom, innerHeight]")
    check('看這些數字怎麼來：展開算式，選好剛才那一站，沒有被上方蓋住', shown() == [[n, str(k == 1).lower()] for k, n in enumerate(three)] and three[1] in text(page, '#picked') and '晚上從淡水出發，想找美食' in text(page, '.calc') and y[1] - 1 <= y[0] < y[2] / 2, (shown(), y))
    page.screenshot(path=SHOTS/'study-1280-example.png')
    page.click('[data-pick] >> nth=2'); check('換一站看算式', shown()[2][1] == 'true' and three[2] in page.inner_text('.calc caption') and page.evaluate('document.activeElement.dataset.pick') == three[2])
    page.click('[data-period=noon]'); page.wait_for_function(READY); check('換時段，例子一起換', '中午從淡水出發' in text(page, '.calc') and '中午' in page.inner_text('.calc caption'))
    page.select_option('#range', '202501'); page.wait_for_function(READY); check('例子固定用推薦的月份', LABEL in page.inner_text('.calc caption'))
    page.reload(); page.wait_for_function(READY); page.wait_for_selector('.calc table'); check('重新整理還是同一次推薦', '中午從淡水出發，想找美食' in text(page, '.calc'))
    three = [n for n, _ in shown()]; page.click('.calc .links a'); page.wait_for_selector('#why a'); check('回到這次推薦，三站相同', page.eval_on_selector_all('#results .name', 'e => e.map(x => x.textContent)') == three and page.input_value('#period') == 'noon')
    seen = len(requests); go(page); check('預設收合，沒有讀起站檔', not page.evaluate("document.querySelector('#example').open") and not any('/od/' in u for u in requests[seen:]) and 'from=' not in page.url)
    page.focus('#example summary'); page.keyboard.press('Enter'); page.wait_for_selector('.calc table'); check('鍵盤展開，預設從台北車站找景點', '下午從台北車站出發，想找景點' in text(page, '.calc'))
    for n in SHUT: go(page, '?from=' + data('station-info.json')['stations'][n]['codes'][0] + '#example'); check(n + '當起站：沒有算式，寫資料不足', '資料不足' in text(page, '#example-body') and page.locator('.calc table').count() == 0, text(page, '#example-body'))
    page.route('**/od/*', lambda r: r.abort()); page.goto(BASE + '/'); page.goto(BASE + '/study?from=R28#example'); page.wait_for_selector('#example-fail button'); page.wait_for_selector('#net'); page.wait_for_selector('#trend .plot'); check('算式載入失敗：其他內容還在', page.locator('#net').is_visible() and page.locator('#trend .plot').is_visible())
    page.unroute('**/od/*'); page.click('#example-fail button'); page.wait_for_selector('.calc table'); check('算式重試成功', page.locator('#example-fail').is_hidden())
    page.evaluate('scrollTo(0, 0)'); page.click('.keys a'); page.wait_for_timeout(200); check('PageRank 是什麼：跳到算法', page.evaluate("Math.abs(document.querySelector('#method').getBoundingClientRect().top - 70) < 40"))

    # --- Loading and failure
    go(page, '?station=R28'); before = text(page, '#top'); held = []
    page.route('**/data/202501/*', lambda r: held.append(r)); page.select_option('#range', '202501'); page.wait_for_timeout(450)
    check('載入中保留上一次的結果並調淡', text(page, '#top') == before and float(page.evaluate("getComputedStyle(document.querySelector('#network')).opacity")) < .6)
    held[0].abort(); page.wait_for_selector('#range-fail button'); check('期間載入失敗：可重試，保留條件，車站資料還在', page.input_value('#range') == '202501' and page.locator('#network').is_hidden() and page.locator('#trend .plot').is_visible())
    page.screenshot(path=SHOTS/'study-1280-failed.png'); page.unroute('**/data/202501/*'); page.click('#range-fail button'); page.wait_for_function(READY); page.wait_for_selector('#network:not([hidden])'); check('期間重試成功', '2025 年 1 月' in text(page, '#days'))
    page.route('**/data/station/*', lambda r: r.abort()); page.click('#top li:nth-child(3) button'); page.wait_for_selector('#station-fail button'); check('車站載入失敗：地圖還在', page.locator('#net').is_visible() and page.locator('#station').is_hidden())
    page.unroute('**/data/station/*'); page.click('#station-fail button'); page.wait_for_selector('#station:not([hidden])'); page.wait_for_function(READY); check('車站重試成功', page.locator('#trend .plot').is_visible())
    page.context.close()

    # --- Phone: touch the map and the charts
    page = page_at(390, touch=True); go(page, '?station=BL12')
    seen = "n => { const c = document.querySelector(`#net circle[data-name=\"${n}\"]`).getBoundingClientRect(); return c.left > 0 && c.right < innerWidth }"
    check('手機地圖自動移到所選的站', page.evaluate(seen, '台北車站')); page.locator('#net').scroll_into_view_if_needed()
    x, y = page.evaluate("() => { const c = document.querySelector('#net circle[data-name=\"中山\"]').getBoundingClientRect(); return [c.x + c.width / 2, c.y + c.height / 2] }"); page.touchscreen.tap(x, y); page.wait_for_function(READY)
    check('手機點地圖換站', '中山' in text(page, '#picked'), text(page, '#picked'))
    page.locator('#trend .plot').scroll_into_view_if_needed(); b = page.locator('#trend .plot').bounding_box(); page.touchscreen.tap(b['x'] + b['width'] * .025, b['y'] + 80); check('手機點折線圖看數字', '2025 年 1 月' in text(page, '#trend .read'), text(page, '#trend .read'))
    page.locator('#holiday .plot').scroll_into_view_if_needed(); b = page.locator('#holiday .plot').bounding_box(); page.touchscreen.tap(b['x'] + 10, b['y'] + 80); check('手機點長條圖看數字', text(page, '#holiday-read').startswith('早上'), text(page, '#holiday-read'))
    page.context.close(); browser.close()

    own = {re.sub(r'/(\d{6}|od|ranges|station)/.*', r'/\1/*', unquote(urlsplit(u).path)) for u in requests if u.startswith(BASE) and '/static/icons/' not in u}   # Chrome itself asks for the site icon
    own = sorted({re.sub(r'hero/\w+', 'hero/*', re.sub(r'/\d{6}/', '/<月份>/', p)) for p in own})   # which sky depends on the period
    check('只讀靜態檔', own == ['/', '/analytics', '/data/<月份>/*', '/data/ranges/*', '/data/station-info.json', '/data/station/*', '/data/total/od/*', '/data/total/stations.json', '/static/hero/*.webp', '/static/home.css', '/static/home.js', '/static/pages.css', '/static/study.css', '/static/study.js', '/study'], own)
    check('沒有失敗的回應或程式錯誤', not problems, problems[:5])
print(sum(results), '/', len(results)); sys.exit(not all(results))
