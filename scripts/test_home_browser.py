"""Homepage acceptance in a real browser, against the publication folder (no Pages Functions).

1. node scripts/build_home_js.mjs && node scripts/build_site.mjs
2. from an empty folder: wrangler pages dev <repo>/scripts/output/site.nosync --port 4191
3. python3 scripts/test_home_browser.py http://127.0.0.1:4191 <screenshot folder>
   (set CHROME=<path> to use a browser that is already installed; do not use port 4190, browsers block it)
"""
import io, json, os, re, sys
from pathlib import Path
from urllib.parse import unquote, urlsplit
from PIL import Image
from playwright.sync_api import sync_playwright
from page_checks import CONTRAST, SMALL

BASE, SHOTS = sys.argv[1].rstrip('/'), Path(sys.argv[2])
SHOTS.mkdir(parents=True, exist_ok=True)
ROOT = Path(__file__).resolve().parent.parent
HOME = json.loads((ROOT/'src/data/month.json').read_text())['month']; LABEL = f"{HOME[:4]} 年 {int(HOME[4:])} 月"
MONTH = json.loads((ROOT/f'public/data/{HOME}/stations.json').read_text())
SHUT = [n for n, s in zip(MONTH['stations'], MONTH['status']) if s and s != 'no_arrivals']   # no departures either, for example opened during the month
SIZES = {390: 844, 768: 1024, 1280: 900}
READY = "document.querySelector('#results').getAttribute('aria-busy')==='false'"
results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print('PASS' if ok else 'FAIL', name, detail)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'))
    requests, problems = [], []
    def page_at(width, touch=False):
        ctx = browser.new_context(viewport={'width': width, 'height': SIZES[width]}, has_touch=touch, device_scale_factor=2 if width == 390 else 1)
        page = ctx.new_page(); page.set_default_timeout(8000)
        page.on('request', lambda r: requests.append(r.url))
        page.on('response', lambda r: problems.append(f'{r.status} {r.url}') if r.url.startswith(BASE) and r.status >= 400 else None)
        page.on('pageerror', lambda e: problems.append(str(e)))
        return page
    def go(page, query=''):
        page.goto(BASE + '/' + query); page.wait_for_function(READY); page.evaluate('document.fonts.ready')
    names = lambda page: page.locator('#results .name').all_inner_texts()

    # --- Layout at three widths
    for width in SIZES:
        page = page_at(width); go(page, '?from=BL12&time_period=afternoon&preference=attraction')
        check(f'{width}: 沒有橫向捲動', page.evaluate('document.documentElement.scrollWidth') <= width, page.evaluate('document.documentElement.scrollWidth'))
        check(f'{width}: 按鈕和欄位至少 44px', not page.evaluate(SMALL), page.evaluate(SMALL))
        c = page.evaluate(CONTRAST); check(f'{width}: 文字對比至少 4.5', not c['bad'], f"最低 {c['lowest']:.2f} {c['bad']}")
        text = page.inner_text('body'); check(f'{width}: 沒有分鐘數', not re.search(r'分鐘|\d+ ?分(?!數)', text))
        check(f'{width}: 標示月份和不是即時人潮', LABEL in text and '不是即時人潮' in text)
        page.screenshot(path=SHOTS/f'home-{width}.png'); page.screenshot(path=SHOTS/f'home-{width}-full.png', full_page=True)
        page.click('[data-tab=all]'); check(f'{width}: 大家都去列五站', len(names(page)) == 5, names(page))
        page.context.close()

    # --- The first screen ends at the bottom of the window, and the whole map shows without scrolling
    size = """() => { const f = document.querySelector('.finder').getBoundingClientRect(), v = document.querySelector('#map-view'), r = document.querySelector('#results'), s = document.querySelector('#map').getBBox(), k = document.querySelector('#map').getScreenCTM(), b = v.getBoundingClientRect(), n = document.querySelector('.controls').getBoundingClientRect();
      return { end: f.bottom, wide: document.documentElement.scrollWidth, scrollX: v.scrollWidth - v.clientWidth, scrollY: v.scrollHeight - v.clientHeight, list: r.scrollHeight - r.clientHeight, controls: n.top,
               map: s.x * k.a + k.e >= b.left - 1 && (s.x + s.width) * k.a + k.e <= b.right + 1 && s.y * k.d + k.f >= b.top - 1 && (s.y + s.height) * k.d + k.f <= b.bottom + 1 } }"""
    page = page_at(1280); go(page); bad = []
    for w, h in [(1020, 700), (1024, 768), (1280, 600), (1280, 720), (1366, 650), (1440, 800), (1440, 900), (1920, 1080), (2560, 1300)]:
        page.set_viewport_size({'width': w, 'height': h}); page.click('[data-tab=fit]'); page.wait_for_timeout(120); a = page.evaluate(size)
        page.click('[data-tab=all]'); b = page.evaluate(size)
        for s in (a, b):
            if abs(s['end'] - h) > 1 or s['wide'] > w or s['scrollX'] or s['scrollY'] or not s['map'] or s['list'] > 0 or s['controls'] != a['controls']: bad.append((w, h, s))
    check('桌機 9 種視窗：第一屏貼齊底部，全圖和清單都不用捲', not bad, bad)
    page.click('#zoom'); s = page.evaluate(size); check('放大後可以上下左右捲', s['scrollX'] > 100 and s['scrollY'] > 100, (s['scrollX'], s['scrollY']))
    page.click('#zoom'); s = page.evaluate(size); check('看全圖回到不用捲', not s['scrollX'] and not s['scrollY'])
    bad = []
    for w, h in [(375, 760), (390, 844), (430, 932), (768, 1024), (1000, 900)]:
        page.set_viewport_size({'width': w, 'height': h}); page.click('[data-tab=fit]'); page.wait_for_timeout(120); a = page.evaluate(size)
        if abs(a['end'] - h) > 1 or a['wide'] > w: bad.append((w, h, a['end']))
    check('手機和平板 5 種視窗：第一屏貼齊底部', not bad, bad)

    # --- Title over the drawing: every pixel behind the text against the text colour
    lum = lambda c: sum(k * (v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4) for k, v in zip((.2126, .7152, .0722), (x / 255 for x in c)))
    low, where, weak = 99, None, set()
    for w, h in [(360, 640), (390, 664), (390, 844), (430, 932), (600, 900), (768, 1024), (1000, 700), (1019, 1300), (1280, 560), (1280, 640), (1280, 720), (1280, 764), (1280, 766), (1440, 800), (1440, 900), (1920, 1080)]:
        page.set_viewport_size({'width': w, 'height': h})
        for tone in ('day', 'dusk', 'night'):
            box = page.evaluate("""t => { document.body.dataset.tone = t; return ['.brand', '.hero h1'].map(q => { const r = document.createRange(); r.selectNodeContents(document.querySelector(q)); const b = r.getBoundingClientRect(); return [b.x, b.y, b.width, b.height] }).concat([getComputedStyle(document.querySelector('.menu-open')).color.match(/\\d+/g).map(Number)]) }""", tone)
            page.add_style_tag(content='.brand,.brand *,.hero h1{color:transparent!important}'); page.evaluate("t => new Promise(r => { const i = new Image(); i.onload = () => i.decode().then(r); i.src = '/static/hero/' + t + '.webp' })", tone); page.wait_for_timeout(60)
            for x, y, bw, bh in box[:2]:
                shot = Image.open(io.BytesIO(page.screenshot(clip={'x': x, 'y': y, 'width': bw, 'height': bh}))).convert('RGB')
                for _, c in shot.getcolors(1 << 24):
                    p, q = sorted((lum(c), lum(box[2]))); r = (q + .05) / (p + .05)
                    if r < 4.5: weak.add((w, h, tone))
                    if r < low: low, where = r, (w, h, tone, c)
    check('主圖上的標題對比至少 4.5', low >= 4.5, f'最低 {low:.2f} {where} {sorted(weak)}')
    page.context.close()

    # --- Keyboard only
    page = page_at(1280); go(page)
    for _ in range(12):
        page.keyboard.press('Tab')
        if page.evaluate('document.activeElement.id') == 'from': break
    page.keyboard.type('tamsui'); page.keyboard.press('Enter'); page.wait_for_function(READY)
    page.wait_for_function("document.querySelector('#from').value==='淡水'")
    page.keyboard.press('Tab')
    check('鍵盤移到時段', page.evaluate('document.activeElement.id') == 'period')
    page.keyboard.press('ArrowUp'); check('上鍵選前一個時段', page.input_value('#period') == 'noon')
    for _ in range(3): page.keyboard.press('ArrowDown')
    page.wait_for_function("location.search.includes('night')")
    menu = page.locator('#period+.options'); cursor = lambda s: page.eval_on_selector(s, 'e => getComputedStyle(e).cursor')
    page.keyboard.press('Space'); opened = menu.is_visible() and '晚上' in menu.locator('[aria-selected=true]').inner_text()
    page.keyboard.press('ArrowUp'); moved = page.input_value('#period') == 'evening_peak'; page.keyboard.press('Escape')
    check('時段選單：空白鍵打開網站自己的清單，Esc 還原', opened and moved and menu.is_hidden() and page.input_value('#period') == 'night')
    page.click('#period'); page.click('#period+.options li >> nth=0'); early = page.input_value('#period') == 'morning_peak' and menu.is_hidden()
    page.click('#period'); page.click('#period+.options li >> nth=5'); page.wait_for_function("location.search.includes('night')")
    check('時段選單：滑鼠選完就收起', early and page.input_value('#period') == 'night' and page.evaluate('document.activeElement.id') == 'period')
    check('選單和地圖站名不是打字的游標', [cursor('#from'), cursor('#period'), cursor('#map text')] == ['pointer', 'pointer', 'default'])
    for _ in range(3): page.keyboard.press('Tab')
    page.keyboard.press('Enter'); page.wait_for_function(READY)
    got = page.evaluate('location.search'); check('只用鍵盤完成查詢', 'from=R28' in got and 'preference=food' in got and len(names(page)) == 3, got)
    check('推薦頁沒有計算表，提到 PageRank', page.locator('main table').count() == 0 and page.locator('main > section').count() == 2 and '推薦用到 PageRank' in page.inner_text('#why'))
    before = names(page)
    while page.evaluate("document.activeElement.dataset.row") != '1': page.keyboard.press('Tab')
    page.keyboard.press('Enter'); check('鍵盤切換推薦站', before[1] in page.inner_text('#why-title'), page.inner_text('#why-title'))
    page.click('#from'); page.keyboard.type('zzz'); check('找不到站名有提示', '找不到' in page.inner_text('#from-list')); page.keyboard.press('Escape')
    check('Esc 還原起站', page.input_value('#from') == '淡水')

    # --- Map: click a station, zoom
    box = page.evaluate("""() => { const s = document.querySelector('#map'), p = new DOMPoint(645, 580).matrixTransform(s.getScreenCTM()); return [p.x, p.y] }""")
    page.mouse.click(*box); page.wait_for_function("document.querySelector('#from').value==='公館'"); check('點路線圖換起站', True, '公館')
    page.click('#zoom'); check('放大後顯示全部站名', page.locator('#map text:not(.num)').count() >= 110, page.locator('#map text:not(.num)').count())
    page.context.close()

    # --- Every one of the 119 stations as origin
    page = page_at(1280); go(page)
    info = page.evaluate("fetch('/data/station-info.json').then(r=>r.json())")['stations']
    empty = []
    for name, s in info.items():
        page.evaluate("""n => { const i = document.querySelector('#from'); i.focus(); i.value = n; i.dispatchEvent(new Event('input')) ; i.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter'})) }""", s['codes'][0])
        page.wait_for_function("n => document.querySelector('#from').value===n && location.search.includes('from=') && " + READY, arg=name)
        if len(names(page)) != 3: empty.append(name)
    check('119 站都能當起站，除了整月資料不足的站', len(info) == 119 and empty == [n for n in info if n in SHUT], empty)
    for name in SHUT:
        go(page, '?from=' + info[name]['codes'][0]); text = page.inner_text('#results')
        check(name + '顯示資料不足', '資料不足' in text and not re.search(r'人次|名次|搭 \d', text) and page.locator('#main').is_hidden(), text.replace('\n', ' '))
        page.screenshot(path=SHOTS/'home-1280-no-data.png')
    go(page, '?from=Y08&preference=all'); check('環狀線（十四張）照常推薦', len(names(page)) == 3, names(page))
    page.context.close()

    # --- States: loading, failure, fewer than three
    page = page_at(390); go(page); first = names(page)
    held = []
    page.route('**/od/*', lambda r: held.append(r)); page.click('#from'); page.keyboard.type('R28'); page.keyboard.press('Enter'); page.wait_for_timeout(400)
    check('載入中保留上一次的結果並調淡', names(page) == first and float(page.evaluate("getComputedStyle(document.querySelector('#results')).opacity")) < .6)
    page.screenshot(path=SHOTS/'home-390-loading.png')
    held[0].abort(); page.wait_for_selector('#retry')
    check('查詢失敗可重試並保留條件', '推薦沒有載入成功' in page.inner_text('#results') and page.input_value('#from') == '淡水')
    page.screenshot(path=SHOTS/'home-390-failed.png')
    page.unroute('**/od/*'); page.click('#retry'); page.wait_for_selector('#results .name'); check('再試一次成功', len(names(page)) == 3, names(page))
    page.route('**/station-info.json', lambda r: r.abort()); page.goto(BASE + '/'); page.wait_for_selector('#retry')
    page.unroute('**/station-info.json'); page.click('#retry'); page.wait_for_selector('#results .name'); check('一開始就失敗也能重試', len(names(page)) == 3)
    def two(route):   # keep only two food stations at 0.6 or more
        d = json.loads(route.fetch().text()); keep = 0
        for s in d['stations'].values():
            if 'features' in s and s['features']['food'][0] >= .6:
                keep += 1
                if keep > 2: s['features']['food'][0] = .5
        route.fulfill(json=d)
    page.route('**/station-info.json', two); go(page, '?from=R28&preference=food'); text = page.inner_text('#results')
    check('不足三站說明原因', len(names(page)) == 2 and '符合的站只有 2 個' in text and page.locator('#widen').is_visible())
    page.screenshot(path=SHOTS/'home-390-few.png')
    page.click('#widen'); page.wait_for_function("location.search.includes('preference=all')"); page.wait_for_function(READY); check('改看不限', len(names(page)) == 3)
    page.context.close()

    # --- Phone picker
    page = page_at(390, touch=True); go(page, '?from=R16&time_period=night&preference=attraction')
    page.tap('#pick-open'); page.wait_for_selector('#use'); page.screenshot(path=SHOTS/'picker-390.png')
    check('選站：按鈕至少 44px', not page.evaluate(SMALL), page.evaluate(SMALL))
    at = lambda x, y: page.evaluate("([x,y]) => { const p = new DOMPoint(x, y).matrixTransform(document.querySelector('#big').getScreenCTM()); return [p.x, p.y] }", [x, y])
    page.touchscreen.tap(*at(530, 280)); check('點一站先顯示站名，不直接套用', '圓山' in page.inner_text('#picker-foot') and page.input_value('#from') == '士林')
    page.tap('#picker [data-close]'); check('關閉後起站不變', page.input_value('#from') == '士林')
    page.tap('#pick-open'); check('重開時回到目前起站', '士林' in page.inner_text('#picker-foot'))
    page.locator('[data-zone="4"]').scroll_into_view_if_needed(); page.tap('[data-zone="4"]'); page.wait_for_timeout(900); x, y = at(590, 650); check('按區域跳轉', 0 < x < 390 and 200 < y < 700, (round(x), round(y)))
    for word, want in {'石牌': '石牌', 'taipei zoo': '動物園', 'O54': '蘆洲', '臺大': '台大醫院'}.items():
        page.fill('#find', word); got = page.locator('#found b').first.inner_text(); check('搜尋 ' + word, got == want, got)
    page.fill('#find', 'banqiao'); page.tap('#found button'); page.tap('#use'); page.wait_for_function("document.querySelector('#from').value==='板橋'"); page.wait_for_function(READY)
    check('按從這站出發才套用', len(names(page)) == 3, names(page))
    page.tap('#pick-open'); wide = lambda: page.evaluate("document.querySelector('#big').getBoundingClientRect().width"); old = wide()
    cdp = page.context.new_cdp_session(page)
    pts = lambda d: [{'x': 195 - d, 'y': 450, 'id': 0}, {'x': 195 + d, 'y': 450, 'id': 1}]
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pts(40)})
    for d in (50, 60, 70, 80): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pts(d)})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); page.wait_for_timeout(100)
    check('雙指縮放', wide() > old * 1.5, f'{old:.0f} → {wide():.0f}')
    page.tap('#picker [data-close]'); page.tap('#menu-open'); check('手機選單', page.locator('#menu a').count() == 3); page.context.close()
    browser.close()

    # --- What was requested, over everything above
    own = sorted({re.sub(r'od/.*', 'od/*', unquote(urlsplit(u).path)) for u in requests if u.startswith(BASE)})
    other = sorted({urlsplit(u).netloc for u in requests if not u.startswith(BASE)} - {''})
    check('首頁和查詢只讀靜態檔', own == ['/', f'/data/{HOME}/od/*', f'/data/{HOME}/stations.json', '/data/station-info.json', '/static/hero/day.webp', '/static/hero/dusk.webp', '/static/hero/night.webp', '/static/home.css', '/static/home.js'], own)
    check('沒有失敗的回應或程式錯誤', not problems, problems[:5])
    print('requests to this site:', sum(u.startswith(BASE) for u in requests), '| other hosts (fonts):', other)
print(sum(results), '/', len(results)); sys.exit(not all(results))
