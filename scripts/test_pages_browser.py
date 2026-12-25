"""Station page, 「城市的一天」 and 「推薦方法」 and the links between the pages, against the publication folder.
Build and serve as in test_home_browser.py, then: python3 scripts/test_pages_browser.py http://127.0.0.1:4191 <screenshot folder> [layout|stations|links|city|method|menus|english|enstudy]
Without the last word every part runs. The parts do not depend on each other, so they can run at the same time.
"""
import json, os, re, sys
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from playwright.sync_api import sync_playwright
from page_checks import CONTRAST, SMALL

BASE, SHOTS = sys.argv[1].rstrip('/'), Path(sys.argv[2])
PART = sys.argv[3] if len(sys.argv) > 3 else ''
SHOTS.mkdir(parents=True, exist_ok=True)
ROOT = Path(__file__).resolve().parent.parent
data = lambda f: json.loads((ROOT/'public/data'/f).read_text())
TOTAL, INFO = data('total/stations.json'), data('station-info.json')['stations']
HOME = TOTAL['months'][-1]; SPAN = '到 '.join(f"{m[:4]} 年 {int(m[4:])} 月" for m in (TOTAL['months'][0], HOME))
P = ['morning_peak', 'morning', 'noon', 'afternoon', 'evening_peak', 'night']
WIDTHS = {320: 640, 360: 740, 390: 844, 768: 1024, 1280: 900}
READY = "document.querySelectorAll('[aria-busy]').length && [...document.querySelectorAll('[aria-busy]')].every(e => e.getAttribute('aria-busy') === 'false')"
ranks = lambda name, kind='weekday': [TOTAL['rank'][kind][p][TOTAL['stations'].index(name)] for p in P]
LACK = [n for n, r in zip(TOTAL['stations'], TOTAL['rank']['weekday']['afternoon']) if r is None]
# Text over the sky: the colours are known, so compare with the darkest and lightest part of the gradient behind each piece of text.
SKY = r"""() => { const stops = [[0,[243,220,200]],[.24,[233,236,226]],[.44,[223,231,224]],[.66,[227,180,156]],[.82,[138,109,134]],[1,[27,44,70]]], sky = document.querySelector('.sky').getBoundingClientRect();
  const lum = c => { const v = c.map(x => { x /= 255; return x <= .03928 ? x/12.92 : ((x+.055)/1.055)**2.4 }); return .2126*v[0]+.7152*v[1]+.0722*v[2] };
  const at = x => { x = Math.min(1, Math.max(0, (x - sky.left) / sky.width)); const i = stops.findIndex(s => s[0] >= x), b = stops[i], a = stops[Math.max(0, i-1)], t = b[0] === a[0] ? 0 : (x-a[0])/(b[0]-a[0]); return a[1].map((v, k) => v + (b[1][k]-v)*t) };
  return Math.min(...[...document.querySelectorAll('.title h1, .title .en')].flatMap(e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(), c = lum(getComputedStyle(e).color.match(/\d+/g).map(Number)); return [b.left, (b.left+b.right)/2, b.right].map(x => { const s = lum(at(x)); return (Math.max(c,s)+.05)/(Math.min(c,s)+.05) }) })) }"""
OVER = """() => { const t = document.querySelector('#title').getBoundingClientRect(), svg = document.querySelector('#ridge'), box = svg.getBoundingClientRect(), p = svg.querySelector('path:last-child');
  if (!p) return 'none'; const n = p.getTotalLength(), h = svg.viewBox.baseVal.height; let top = 1e9, all = 1e9;
  for (let i = 0; i <= 200; i++) { const q = p.getPointAtLength(n*i/200), x = box.left + q.x/1000*box.width, y = box.top + q.y/h*box.height; all = Math.min(all, y - box.top); if (x <= t.right) top = Math.min(top, y) }
  return top >= t.bottom - 1 && all >= 0 ? '' : [top, t.bottom, all].join() }"""
results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print('PASS' if ok else 'FAIL', name, detail if not ok or detail else '', flush=True)
q = lambda url: {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'))
    requests, problems = [], []
    def page_at(width, **more):
        page = browser.new_context(viewport={'width': width, 'height': WIDTHS[width]}, **more).new_page(); page.set_default_timeout(8000)
        page.on('request', lambda r: requests.append(r.url))
        page.on('pageerror', lambda e: problems.append(str(e)))
        page.on('response', lambda r: problems.append(f'{r.status} {r.url}') if r.url.startswith(BASE) and r.status >= 400 else None)
        return page
    def ready(page): page.wait_for_function(READY); page.evaluate('document.fonts.ready'); page.wait_for_timeout(40)
    def go(page, path):
        for key, value in (('days', 'weekday'), ('time_period', 'afternoon')):   # without them the page follows the clock
            if key + '=' not in path: path += ('&' if '?' in path else '?') + f'{key}={value}'
        page.goto(BASE + path); ready(page)
    text = lambda page, s: page.inner_text(s).replace('\n', ' ')

    if PART in ('', 'layout'):
        # --- Five widths. The longest name, a station without arrivals, one without departures, and the city page with its table open
        for width in WIDTHS:
            page = page_at(width)
            for label, path in {'station': '/station/R28', 'station-long': '/station/R03', 'station-interchange': '/station/BL12', 'station-no-data': '/station/Y08', 'station-late': '/station/R01', 'city': '/city', 'city-five': '/city?from=BL12&station=R28&days=weekend', 'city-long-names': '/city?from=R03&station=BL16&days=holiday&preference=all', 'city-no-data': '/city?station=Y08'}.items():
                go(page, path); note = f'{width} {label}'
                if width >= 390: page.screenshot(path=SHOTS/f'{label}-{width}.png', full_page=True)
                page.evaluate("document.querySelectorAll('details').forEach(d => { d.open = true })")
                wide = page.evaluate('document.documentElement.scrollWidth'); small = page.evaluate(SMALL); c = page.evaluate(CONTRAST); body = page.inner_text('body')
                links = page.evaluate("[...document.querySelectorAll('.head a, .actions a, .columns li a, .links a, .tops a')].filter(e => e.checkVisibility() && e.getBoundingClientRect().height < 43.9).map(e => e.textContent)")
                out = page.evaluate("w => [...document.querySelectorAll('.ranks li, .title h1, .title .en, .names button, #tags span, .ticks span, .tops a, .columns a, .station :not(.sr)')].filter(e => { const r = e.getBoundingClientRect(); return e.checkVisibility() && (r.left < -1 || r.right > w + 1 || e.scrollWidth > e.clientWidth + 1) }).map(e => e.textContent)", width)
                bad = {'橫向捲動': wide > width, '太小': small + links, '對比': c['bad'], '超出畫面': out, '分鐘': bool(re.search(r'分鐘|\d+ ?分(?!數)', body)), '期間': SPAN not in body, '即時': '不是即時人潮' not in body}
                if path.startswith('/city'): bad['站名重疊'] = page.evaluate("(() => { const b = [...document.querySelectorAll('#names button')].map(e => e.getBoundingClientRect()).sort((a, c) => a.top - c.top), s = document.querySelector('.sky').getBoundingClientRect(); return b.some((r, i) => i && r.top < b[i-1].bottom - 1) || [...document.querySelectorAll('#tags span')].some(e => { const r = e.getBoundingClientRect(); return r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 }) })()")
                if path.startswith('/station'): bad['壓到標題'] = page.evaluate(OVER).replace('none', '')
                if path.startswith('/station'): bad['標題對比'] = page.evaluate(SKY) < 4.5
                check(note, not any(bad.values()), {k: v for k, v in bad.items() if v} or f"對比最低 {c['lowest']:.2f}")
            page.context.close()

    if PART in ('', 'stations'):
        page = page_at(1280)
        # --- Every station page: title clear of the ridge, ranks from the month file, missing data said out loud
        wrong = []
        for i, (name, s) in enumerate(INFO.items()):
            width = 1280 if i % 2 else 390
            page.set_viewport_size({'width': width, 'height': 900}); go(page, f"/station/{s['codes'][-1]}")
            shown, body = page.evaluate("[...document.querySelectorAll('.ranks:not([hidden]) b')].map(e => +e.textContent)"), page.inner_text('main')
            want = [] if name in LACK else ranks(name)
            if shown != want or page.evaluate('document.documentElement.scrollWidth') > width or page.evaluate(OVER) not in ('', 'none'): wrong.append([name, shown, page.evaluate(OVER)])
            if name in LACK and ('資料不足' not in body or page.locator('#ridge path').count() or re.search(r'第 ?\d+ ?名', body)): wrong.append([name, '資料不足'])
            if ('沒有查到' in text(page, 'section:has(#todo)')) != any(not f[1] for f in s['features'].values()): wrong.append([name, '特色'])
            if page.locator('#picks li').count() != 3: wrong.append([name, '推薦'])
        check('119 站逐頁：名次、山稜不壓標題、資料不足、特色', not wrong, wrong[:6])
        check('資料不足的站', LACK == [n for n, s in zip(TOTAL['stations'], TOTAL['status']) if s], LACK)
        for kind, word in (('weekend', '假日'), ('holiday', '連假')):
            go(page, f'/station/BL11?days={kind}&time_period=night'); check(f'站點頁跟著{word}', page.evaluate("[...document.querySelectorAll('.ranks b')].map(e => +e.textContent)") == ranks('西門', kind) and page.inner_text('#say').startswith(word) and word + '晚上' in page.inner_text('#picks') and word + '晚上' in page.inner_text('#popular'))

    if PART in ('', 'links'):
        page = page_at(1280)
        # --- Without arrivals, or opened later: no rank, still a starting point
        page.set_viewport_size({'width': 1280, 'height': 900})
        go(page, '/station/Y08'); check('十四張：可以當起站', q(page.get_attribute('.actions .go', 'href'))['from'] == 'Y08' and page.locator('#popular li').count() == 5 and '看十四張的數據' not in page.inner_text('main'))
        go(page, '/station/R01'); t = page.inner_text('main'); check('晚通車的站：沒有名次，說明原因，照樣推薦', '2026 年 8 月 30 日通車' in t and f"通車後 {TOTAL['opened']['R01']['days']['weekday']} 天" in t and page.locator('#picks li').count() == 3 and page.locator('.ranks').is_hidden())

        # --- Links carry the station and the conditions through all four pages
        go(page, '/?from=BL11&days=holiday&time_period=night&preference=food'); picks = page.locator('#results .name').all_inner_texts()
        page.locator('#results [data-row]').nth(1).click(); page.wait_for_selector('#why a[href^="/station/"]'); chosen = page.locator('#results .name').nth(1).inner_text()
        page.click('#why a[href^="/station/"]'); ready(page); u = q(page.url)
        check('推薦 → 站點頁', page.inner_text('h1') == chosen and u == {'days': 'holiday', 'time_period': 'night', 'preference': 'food', 'from': 'BL11'}, page.url)
        broken = page.evaluate("[...document.querySelectorAll('#picks li')].filter(li => { const [rank, text, trip] = [...li.children].map(e => e.getBoundingClientRect()); return !(rank.right < text.left && text.right < trip.left && text.width > 100); }).length")
        check('推薦的三站：名次、站名、走法由左到右排', broken == 0, broken)
        check('站點頁說明條件', '連假晚上，想找美食' in page.inner_text('#picks') and '連假晚上' in page.inner_text('#popular'))
        page.click('.head [data-page=city]'); ready(page); u = q(page.url)
        check('站點頁 → 城市的一天', page.inner_text('#sel') == chosen and (u['from'], u['days'], u['time_period'], u['preference']) == ('BL11', 'holiday', 'night', 'food'), page.url)
        drawn = page.locator('#names button span').all_inner_texts(); check('畫的就是起站和推薦的三站', sorted(drawn) == sorted(['西門', *picks]), drawn)
        page.click('.head [data-page=study]'); page.wait_for_function("document.querySelector('#top li')"); page.wait_for_function(READY)
        check('城市的一天 → 研究', chosen in text(page, '#picked') and '晚上' in text(page, '#picked'), text(page, '#picked'))
        page.click('.head [data-page=city]'); ready(page); check('研究 → 城市的一天', page.inner_text('#sel') == chosen and q(page.url)['from'] == 'BL11', page.url)
        page.click('#go a[href^="/station/"]'); ready(page); check('城市的一天 → 站點頁', page.inner_text('h1') == chosen)
        page.click('.actions a[href^="/study"]'); page.wait_for_function("document.querySelector('#top li')"); page.wait_for_function(READY); check('站點頁 → 研究', chosen in text(page, '#picked'))
        page.click('#picked a[href^="/station/"]'); ready(page); check('研究 → 站點頁', page.inner_text('h1') == chosen and q(page.url)['time_period'] == 'night', page.url)
        go(page, f"/station/{INFO[chosen]['codes'][0]}?from=BL11&days=holiday&time_period=night&preference=food")
        page.click('.actions .back'); page.wait_for_function("document.querySelectorAll('#results [data-row]').length === 3"); page.wait_for_timeout(150)
        check('回到推薦，結果一樣', page.locator('#results .name').all_inner_texts() == picks and q(page.url).get('from') == 'BL11', page.url)
        go(page, '/station/R28?time_period=night&preference=food'); page.click('.actions .go'); page.wait_for_function("document.querySelectorAll('#results [data-row]').length === 3"); page.wait_for_timeout(150)
        check('從這站出發', page.input_value('#from') == '淡水' and q(page.url) == {'from': 'R28', 'days': 'weekday', 'time_period': 'night', 'preference': 'food'}, page.url)
        page.click('.top-nav [data-page=city]'); ready(page); check('推薦 → 城市的一天', page.inner_text('#sel') == '淡水' and q(page.url)['time_period'] == 'night', page.url)
        go(page, '/station/R28?from=ZZ&time_period=oops&preference=%3Cb%3E'); check('網址條件寫錯：用預設值', re.search('平日(早上|上午|中午|下午|傍晚|晚上)，想找景點', page.inner_text('#picks')) and page.locator('.actions .back').count() == 0)
        phone = page_at(390); go(phone, '/?from=R28&time_period=night&preference=food'); phone.click('.menu-open >> nth=0'); phone.click('#menu [data-page=city]'); ready(phone); check('手機選單 → 城市的一天', q(phone.url)['time_period'] == 'night', phone.url)

    if PART in ('', 'city'):
        page = page_at(1280)
        # --- 「城市的一天」: the starting point and the three recommended stations, earliest first, and one more to compare
        rows = lambda: page.evaluate("[...document.querySelectorAll('#names button')].map(b => [b.querySelector('small').textContent, b.querySelector('span').textContent])")
        tags = lambda: [t.replace('最熱鬧', '') for t in page.locator('#tags span').all_inner_texts()]
        def expected(kind):   # order and peak, from the data file
            heat = {n: [TOTAL['pagerank'][kind][p][TOTAL['stations'].index(n)] for p in P] for _, n in rows()}; mid = [1, 3.5, 6, 8.5, 11, 14]
            order = sorted(heat, key=lambda n: sum(a * b for a, b in zip(heat[n], mid)) / sum(heat[n]))
            return order, [['早上', '上午', '中午', '下午', '傍晚', '晚上'][heat[n].index(max(heat[n]))] for n in order]
        for kind, word in (('weekday', '平日'), ('weekend', '假日'), ('holiday', '連假')):
            page.goto(BASE + f'/?from=BL12&days={kind}&time_period=afternoon'); page.wait_for_function("document.querySelectorAll('#results [data-row]').length === 3"); three = page.locator('#results .name').all_inner_texts()
            go(page, f'/city?from=BL12&days={kind}'); order, peaks = expected(kind)
            check(f'{word}：和推薦頁同樣三站，由早到晚，標出最熱鬧的時段', dict(rows()) == {'出發站': '台北車站', **{f'推薦 {i+1}': n for i, n in enumerate(three)}} and [n for _, n in rows()] == order and tags() == peaks and f'{word}下午從台北車站出發，想找景點' in text(page, '#trip'), (rows(), tags()))
        go(page, '/city'); check('沒有條件時從台北車站出發', page.inner_text('#sel') == '台北車站' and len(rows()) == 4 and page.locator('#drop').is_hidden())
        name = rows()[-1][1]; page.locator('#names button').last.click(); check('點站名看說明', page.inner_text('#sel') == name and page.evaluate("document.activeElement.dataset.name") == name and f"第 {min(ranks(name))} 名" in page.inner_text('#say'), page.inner_text('#say'))
        page.locator('#names button').first.focus(); page.keyboard.press('Enter'); check('鍵盤選站名', page.inner_text('#sel') == rows()[0][1])
        tall = page.locator('#section').bounding_box()['height']; page.fill('#from', 'r28'); page.keyboard.press('Enter'); page.wait_for_timeout(50); order, peaks = expected('weekday')
        check('加一站來比', ['加的站', '淡水'] in rows() and [n for _, n in rows()] == order and tags() == peaks and page.inner_text('#sel') == '淡水' and page.locator('#section').bounding_box()['height'] > tall and q(page.url)['station'] == 'R28', rows())
        page.fill('#from', '新店'); page.keyboard.press('Enter'); page.wait_for_timeout(50); check('再加一站會換掉前一站', len(rows()) == 5 and '淡水' not in [n for _, n in rows()] and page.input_value('#from') == page.inner_text('#sel'), rows())
        page.click('#drop'); check('拿掉加的站', len(rows()) == 4 and page.input_value('#from') == '' and page.inner_text('#sel') == '台北車站' and page.locator('#drop').is_hidden())
        page.click('#trip a'); page.wait_for_function("document.querySelectorAll('#results [data-row]').length === 3"); check('改條件：回到推薦頁', q(page.url)['from'] == 'BL12', page.url)
        go(page, '/city?from=BL12&station=Y08'); check('加的站資料不足：不畫，說明原因', len(rows()) == 4 and '資料不足' in page.inner_text('#say') and page.input_value('#from') == '十四張')
        go(page, '/city?station=R01'); check('起站資料不足：說明沒有畫', len(rows()) == 3 and '廣慈/奉天宮的資料不足' in text(page, '#trip') and '通車後累積的天數比其他站少' in page.inner_text('#say'), rows())
        top = page.evaluate("[...document.querySelectorAll('#tops ol')].map(o => [...o.querySelectorAll('a')].map(a => a.textContent))")
        want = [[TOTAL['stations'][TOTAL['rank']['weekday'][p].index(k)] for k in range(1, 6)] for p in P]; check('全路網最熱門：每個時段前五', top == want and page.inner_text('#tops-title') == '全路網最熱門')
        page.click('summary'); check('表格有 119 站', page.locator('#numbers tbody tr').count() == 119 and page.locator('#numbers .none').count() == len(LACK))

        # --- Loading and failure keep the choice
        page.route('**/data/total/*', lambda r: (page.wait_for_timeout(300), r.continue_())); page.goto(BASE + '/station/R28?time_period=night'); check('載入中先看得到站名和特色', '淡水老街' in page.inner_text('main') and page.inner_text('h1') == '淡水'); ready(page); page.unroute('**/data/total/*')
        for path, stay in (('/station/R28?from=BL11&time_period=night&preference=food', '淡水老街'), ('/city?station=BL11&time_period=night', '什麼時候最熱鬧')):
            page.route('**/data/total/**', lambda r: r.abort()); page.goto(BASE + path); page.wait_for_selector('#fail button'); before = page.url
            check('載入失敗：說清楚，其他內容還在 ' + path[:9], '沒有載入成功' in page.inner_text('#fail') and stay in page.inner_text('body') and not page.evaluate(SMALL)); page.screenshot(path=SHOTS/(path.split('/')[1].split('?')[0] + '-fail.png'))
            page.unroute('**/data/total/**'); page.click('#fail button'); ready(page); check('再試一次成功，條件沒變', not page.is_visible('#fail') and q(before)['time_period'] == q(page.url)['time_period'], page.url)
        problems[:] = [p for p in problems if 'Failed to fetch' not in p]
        r = page.goto(BASE + '/station/X99'); check('沒有這個站：404，有品牌、選單和出口', r.status == 404 and page.inner_text('h1') == '找不到這個頁面' and page.locator('.head .brand').is_visible() and page.locator('.head nav a:visible').count() == 3 and page.locator('main .go[href="/"]').is_visible() and page.evaluate("document.querySelector('h1').getBoundingClientRect().left") >= 20); problems[:] = [p for p in problems if '/station/X99' not in p]

    if PART in ('', 'method'):
        # --- 「推薦方法」: a plain page in the same look
        for w in WIDTHS:
            page = page_at(w); page.goto(BASE + '/method'); page.evaluate('document.fonts.ready'); bad = page.evaluate(CONTRAST)['bad']; edge = page.evaluate("document.querySelector('h1').getBoundingClientRect().left")
            check(f'{w}: 推薦方法沒有左右捲動、對比和按鈕大小', page.evaluate('document.documentElement.scrollWidth') <= w and not bad and edge >= 20 and not page.evaluate(SMALL), [bad, edge, page.evaluate(SMALL)])
            page.screenshot(path=SHOTS/f'method-{w}.png', full_page=True); page.context.close()
        page = page_at(1280); page.goto(BASE + '/method'); t = page.inner_text('main')
        check('推薦方法內容', page.locator('main h2').all_inner_texts()[:3] == ['第一步：從人流算出 PageRank', '第二步：從 PageRank 取出兩個訊號', '第三步：合成推薦分數'] and page.locator('table tbody tr').count() == 12 and '幾乎一樣' not in t and '不代表 PageRank 比較準' in t and page.locator('script[src]').count() == 0)
        page.locator('summary').first.click(); page.wait_for_timeout(400); check('展開說明', '若所有值相同，norm 回傳 0.5' in page.inner_text('main'))
        page.click('header [data-page=study]'); page.wait_for_function("document.querySelector('#top li')"); check('推薦方法 → 研究', page.url.split('?')[0].endswith('/study'))
        page.locator('#ppr').scroll_into_view_if_needed(); page.locator('#ppr').screenshot(path=SHOTS/'study-ppr.png'); page.locator('#compare').screenshot(path=SHOTS/'study-compare.png')
        # --- Attribution and links on every page; nothing leads to the old API
        for path in ('/', '/city', '/study', '/method', '/station/R28'):
            page.goto(BASE + path); foot = page.inner_text('footer')
            check('頁尾標示 ' + path, '臺北大眾捷運股份有限公司 2025–' + HOME[:4] + ' 年「臺北捷運每日分時各站OD流量統計資料」' in foot and '得利用之' in foot and page.locator('footer a[href="https://data.gov.tw/license"]').count() == 1 and page.locator('a[href^="/api"]').count() == 0)
            icons = page.eval_on_selector_all('link[rel~=icon], link[rel=apple-touch-icon], meta[property="og:image"]', 'e => e.map(x => new URL(x.href || x.content).pathname)')
            check('分頁標題、圖示和分享預覽圖 ' + path, page.title().replace('｜', '').count('順路') == 1 and page.get_attribute('meta[property="og:title"]', 'content') == page.title() and len(icons) == 4 and all(page.request.get(BASE + u).ok for u in icons), (page.title(), icons))
        page.goto(BASE + '/'); page.click('footer a[href="/method"]'); check('頁尾 → 推薦方法', page.inner_text('h1') == '推薦方法')
        for path in ('/api', '/api/recommend?from=BL12', '/_worker.js', '/docs/README.md', f'/data/{HOME}/od/%E6%B7%A1%E6%B0%B4.json'):
            r = page.goto(BASE + path); check('不存在，回 404：' + path, r.status == 404); problems[:] = [p for p in problems if path.split('?')[0] not in p and '404' not in p]

    if PART in ('', 'menus'):
        # --- The main menu: a row of links on wide screens, the same unfolding menu on every page on a phone
        rect = lambda page, s: page.locator(s).bounding_box(); still = lambda page: page.evaluate("Promise.all(document.getAnimations().map(a => a.finished.catch(() => 0))).then(() => 1)")
        for path, current in {'/': '推薦', '/city': '城市的一天', '/study': '研究', '/station/R28': None, '/method': '推薦方法'}.items():
            for w in (320, 390):
                page = page_at(w, has_touch=True, is_mobile=True); page.goto(BASE + path)
                if path != '/method': ready(page)
                was = rect(page, '.menu-open >> nth=0'); page.tap('.menu-open >> nth=0'); moving = page.evaluate("document.getAnimations().length > 0"); still(page)
                got = page.locator('#menu nav a').all_inner_texts(); on = page.locator('#menu [aria-current]').all_inner_texts(); now = rect(page, '#menu .menu-open'); box = rect(page, '.nav-box')
                small = page.evaluate("[...document.querySelectorAll('#menu nav a')].filter(e => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < innerWidth - 45).map(e => e.textContent)")
                check(f'{w} {path}: 選單有過場，四頁都在，標出目前這頁，叉在原本的位置', moving and got == ['推薦', '城市的一天', '研究', '推薦方法'] and on == ([current] if current else []) and abs(now['x'] - was['x']) < 1 and abs(now['y'] - was['y']) < 1 and box['x'] == 0 and box['width'] == w and not small, (moving, got, on, was, now, small))
                page.touchscreen.tap(w / 2, WIDTHS[w] - 40); page.locator('#menu .nav-box').wait_for(state='hidden'); page.tap('.menu-open >> nth=0'); still(page); page.tap('#menu .menu-open'); page.locator('#menu .nav-box').wait_for(state='hidden')
                page.context.close()
        check('手機選單：點外面或叉都能收起', True)
        page = page_at(390, has_touch=True, is_mobile=True); go(page, '/?from=R28'); page.tap('.menu-open >> nth=0'); page.tap('#menu [data-page=study]'); page.wait_for_function("document.querySelector('#top li')"); page.go_back(); ready(page)
        check('按上一頁回來時選單是收起的', not page.locator('#menu .nav-box').is_visible())
        page = page_at(1280); page.add_init_script("addEventListener('pagereveal', e => { window.faded = !!e.viewTransition })"); go(page, '/city'); page.click('nav [data-page=study]'); page.wait_for_function("document.querySelector('#top li')"); check('換頁時淡入淡出', page.evaluate('window.faded')); page.context.close()
        for w in (768, 1280):
            page = page_at(w); bad = []
            for path in ('/', '/city', '/study', '/station/R28', '/method'):
                page.goto(BASE + path); links = page.locator('nav a:visible').all_inner_texts()
                if links != ['推薦', '城市的一天', '研究'] or page.locator('.menu-open:visible').count(): bad.append((path, links))
            check(f'{w}: 每頁直接列出連結，不用選單', not bad, bad); page.context.close()
        # --- Phone: fields open the site's own sheet, without the keyboard
        page = page_at(390, has_touch=True, is_mobile=True); go(page, '/?from=BL12&time_period=afternoon'); sheet = page.locator('.sheet'); page.screenshot(path=SHOTS/'menus-390.png')
        page.tap('#period-button'); moving = page.evaluate("document.getAnimations().length > 0"); still(page); box = rect(page, '.sheet-box')
        check('手機時段：從下方滑上來，貼齊畫面底部，標出目前的時段', moving and box['x'] == 0 and box['width'] == 390 and abs(box['y'] + box['height'] - 844) < 1 and page.locator('.sheet-list button').count() == 6 and '下午' in page.locator('.sheet-list [aria-current]').inner_text() and page.locator('.picker-find input:visible').count() == 0, box)
        page.screenshot(path=SHOTS/'sheet-period-390.png'); page.locator('.sheet-list button').nth(5).tap(); page.wait_for_function("location.search.includes('night')"); sheet.wait_for(state='hidden'); check('選了就套用並收起', page.inner_text('#period-button').startswith('晚上'))
        page.tap('#from'); still(page); page.screenshot(path=SHOTS/'sheet-station-390.png')
        check('手機車站：不跳出鍵盤，捲到目前的站', page.evaluate("document.activeElement.tagName !== 'INPUT' && document.querySelector('#from').readOnly") and page.evaluate("(() => { const a = document.querySelector('.sheet-list [aria-current]').getBoundingClientRect(), b = document.querySelector('.sheet-list').getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom })()") and page.locator('.sheet-list button').count() == 119)
        tall = rect(page, '.sheet-box')['height']; page.fill('.sheet input', 'zzz'); none = page.inner_text('.sheet-list'); page.fill('.sheet input', '臺大'); found = page.locator('.sheet-list b').all_inner_texts()
        check('面板裡搜尋，高度不跳動', '找不到這一站' in none and 'R28' in none and '台大醫院' in found and rect(page, '.sheet-box')['height'] == tall, found)
        page.locator('.sheet-list button', has_text='台大醫院').tap(); page.wait_for_function("document.querySelector('#from').value === '台大醫院'"); sheet.wait_for(state='hidden'); check('選站後套用', 'from=R09' in page.url, page.url)
        def drag(far, steps=6):
            page.tap('#period-button'); still(page); cdp = page.context.new_cdp_session(page); y = rect(page, '.sheet-head')['y'] + 20; send = lambda kind, d: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': 120, 'y': y + d}]})
            send('touchStart', 0)
            for i in range(1, steps + 1): send('touchMove', far * i / steps); page.wait_for_timeout(30)
            send('touchEnd', far)
        drag(200); sheet.wait_for(state='hidden'); check('往下拉就收起', True)
        drag(40); page.wait_for_timeout(500); check('只拉一點會彈回去', sheet.is_visible() and abs(rect(page, '.sheet-box')['y'] + rect(page, '.sheet-box')['height'] - 844) < 1)
        page.touchscreen.tap(195, 60); sheet.wait_for(state='hidden'); page.tap('#period-button'); still(page); page.keyboard.press('Escape'); sheet.wait_for(state='hidden'); check('點外面或按 Esc 收起，條件不變', page.input_value('#period') == 'night')
        go(page, '/study'); page.tap('#range-button'); still(page); check('研究頁的期間也用同一種面板，有分組', page.locator('.sheet-list h3').count() >= 4 and page.inner_text('#sheet-title') == '資料期間'); page.screenshot(path=SHOTS/'sheet-range-390.png'); page.locator('.sheet-list button').nth(1).tap(); page.wait_for_function(f"location.search.includes('range={TOTAL['months'][-2]}')"); sheet.wait_for(state='hidden')
        go(page, '/city'); page.tap('#from'); still(page); page.locator('.sheet-list button').nth(0).tap(); page.wait_for_function("location.search.includes('station=BL01')"); check('城市的一天加一站也用同一種面板', page.input_value('#from') == '頂埔'); page.context.close()
        # --- Wide: one surface attached to the fields. Switching fields keeps it in place
        page = page_at(1280); go(page, '/?from=BL12'); row = rect(page, '.fields'); page.click('#from'); moving = page.evaluate("document.getAnimations().length > 0"); still(page); a = rect(page, '#from-list'); page.click('#period-button'); page.locator('#from-list').wait_for(state='hidden'); still(page); b = rect(page, '#period-list')
        check('電腦：清單和整列同寬、相連，換欄位時位置不變', moving and all(abs(x['x'] - row['x']) < 1 and abs(x['width'] - row['width']) < 1 and abs(x['y'] - row['y'] - row['height']) < 3 for x in (a, b)), (row, a, b))
        page.click('#period-button'); page.locator('#period-list').wait_for(state='hidden'); page.click('#period-button'); page.mouse.click(900, 700); page.locator('#period-list').wait_for(state='hidden'); check('再點一次或點別處收起', True)
        page.click('#from'); page.locator('#from-list li').nth(11).hover(); one = page.locator('#from-list .on').count(); page.keyboard.press('ArrowDown'); check('滑鼠和鍵盤只有一個反白', one == 1 and page.locator('#from-list .on').count() == 1)
        page.context.close(); page = page_at(390, has_touch=True, is_mobile=True, reduced_motion='reduce'); go(page, '/'); page.tap('#period-button'); quiet = page.evaluate("document.getAnimations().length"); page.locator('.sheet-list button').nth(0).tap(); page.wait_for_timeout(60); check('設定減少動態效果時沒有動畫', quiet == 0 and not page.locator('.sheet').is_visible(), quiet)
        bad = {}
        for w in (320, 360, 390):
            for path, open_ in (('/', '#period-button'), ('/', '#from'), ('/study', '#range-button')):
                page = page_at(w, has_touch=True, is_mobile=True); go(page, path); page.tap(open_); still(page); c = page.evaluate(CONTRAST)['bad']; s = page.evaluate("[...document.querySelectorAll('.sheet button, .sheet input:not([type=hidden])')].filter(e => e.checkVisibility() && (e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().right > innerWidth + 1)).map(e => e.textContent)")
                if c or s or page.evaluate('document.documentElement.scrollWidth') > w: bad[w, open_] = [c, s]
                page.context.close()
        check('面板在 320 到 390 寬的對比、按鈕大小和寬度', not bad, bad)

    LEFT = """() => { const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { const n = walk.currentNode, e = n.parentElement; if (/[\\u2e80-\\u9fff\\uff01-\\uff0a\\uff0c\\uff0e-\\uffef]/.test(n.textContent) && !e.closest('script, [lang^=zh]')) out.push(n.textContent.trim()) }
      for (const e of document.querySelectorAll('[aria-label],[placeholder],[title],[alt]')) if (!e.closest('[lang^=zh]')) for (const k of ['aria-label', 'placeholder', 'title', 'alt']) if (/[\\u2e80-\\u9fff]/.test(e.getAttribute(k) || '')) out.push(k + '=' + e.getAttribute(k));
      return out }"""
    if PART in ('', 'english'):
        # --- English homepage and station pages. Chinese is only left where it is marked as Chinese.
        CUT = """w => [...document.querySelectorAll('button, .value, #from, .name, .side, .route b, .ranks li, .title h1, .title p, .columns a, .trip, dt, #names button, #tags span, .tops a, .tops h3, .head *, .brand, .lang, .hint')].filter(e => e.checkVisibility() && !e.closest('.zones')).filter(e => { const r = e.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || r.left < -1 || r.right > w + 1 }).map(e => e.id || e.textContent)"""
        CROSS = """() => { const box = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }, at = s => [...document.querySelectorAll(s)].filter(e => e.checkVisibility()).map(e => [e.textContent, box(e)]), all = at('.brand, .lang, .menu-open, .field label, .hint, .top-nav a'), out = [];
          all.forEach(([p, a], i) => all.slice(i + 1).forEach(([q, b]) => { if (a.left + 1 < b.right && b.left + 1 < a.right && a.top + 1 < b.bottom && b.top + 1 < a.bottom) out.push(p.trim() + ' x ' + q.trim()) }));
          const names = at('#names button'); names.slice(1).forEach(([q, b], i) => { if (b.top < names[i][1].bottom - 1) out.push(q) }); const tag = document.querySelector('#ridges')?.getBoundingClientRect(); if (tag) at('#tags span').forEach(([q, b]) => { if (b.left < tag.left || b.right > tag.right + 1) out.push('tag ' + q) }); const li = at('.ranks li'); li.slice(1).forEach(([q, b], i) => { if (b.left < li[i][1].right) out.push(q) }); return out }"""
        EN_SPAN = ' to '.join(f"{['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][int(m[4:]) - 1]} {m[:4]}" for m in (TOTAL['months'][0], HOME))
        for width in WIDTHS:
            page = page_at(width)
            for label, path in {'en-home': '/en/?from=R10&preference=food', 'en-home-long': '/en/?from=BL23&days=holiday&time_period=evening_peak&preference=all', 'en-station': '/en/station/BL07?from=R10', 'en-station-long': '/en/station/R03', 'en-station-late': '/en/station/R01', 'en-station-school': '/en/station/BR14', 'en-station-no-data': '/en/station/Y20', 'en-city': '/en/city?from=R10&preference=food', 'en-city-long': '/en/city?from=R08&station=BL23&days=weekend&preference=family', 'en-city-no-data': '/en/city?from=BL12&station=Y20'}.items():
                go(page, path); page.wait_for_timeout(200)
                if '/city' in path: page.click('summary')
                note = f'{width} {label}'   # the pressed buttons fade in
                if width >= 390: page.screenshot(path=SHOTS/f'{label}-{width}.png', full_page=True)
                wide = page.evaluate('document.documentElement.scrollWidth'); small = page.evaluate(SMALL); c = page.evaluate(CONTRAST); body = page.inner_text('body')
                cut = page.evaluate(CUT, width); cut = [x for x in cut if not (x == 'from' and ('BL23' in path or 'Y20' in path))]   # the longest names may end in dots
                bad = {'橫向捲動': wide > width, '太小': small, '對比': c['bad'], '被切掉': cut, '重疊': page.evaluate(CROSS), '沒翻到': page.evaluate(LEFT), '分鐘': bool(re.search(r'\bminutes?\b|\bmins?\b', body)), '期間': EN_SPAN not in body, '即時': 'not live crowding' not in body, '壞字': bool(re.search('undefined|NaN|null', body))}
                if 'station/' in path: bad['壓到標題'] = page.evaluate(OVER).replace('none', ''); bad['標題對比'] = page.evaluate(SKY) < 4.5
                check(note, not any(bad.values()), {k: v for k, v in bad.items() if v} or f"對比最低 {c['lowest']:.2f}")
            page.context.close()
        # --- Same answer in both languages, and the switch keeps what you chose
        page = page_at(1280); names = lambda: page.locator('#results .name').all_inner_texts(); wrong = []
        for query in ('from=R10&preference=food', 'from=BL11&days=holiday&time_period=night&preference=nightlife', 'from=R01&preference=all', 'from=R28&days=weekend&time_period=morning&preference=family', 'from=O10&preference=shopping'):
            go(page, '/?' + query); page.click('[data-tab=fit]'); zh = names(); page.click('[data-tab=all]'); zh5 = names(); page.click('[data-tab=fit]')
            page.click('a.lang'); page.wait_for_url('**/en/**'); ready(page); en = names(); page.click('[data-tab=all]'); en5 = names()
            if en != [INFO[n]['en'] for n in zh] or en5 != [INFO[n]['en'] for n in zh5]: wrong.append([query, zh, en])
            asked = dict(x.split('=') for x in query.split('&')); now = q(page.url)
            if now['from'] not in next(s['codes'] for s in INFO.values() if asked['from'] in s['codes']) or any(now[k] != v for k, v in asked.items() if k != 'from'): wrong.append(page.url)
            page.click('[data-tab=fit]')
            page.click('a.lang'); page.wait_for_url(lambda u: '/en/' not in u); ready(page)
            if names() != zh: wrong.append(['back', query])
        check('兩種語言推薦相同，切換時條件還在', not wrong, wrong[:3])
        go(page, '/en/station/R28?from=BL11&preference=food'); picks = page.locator('#picks li a').all_inner_texts(); page.click('a.lang'); page.wait_for_url(lambda u: '/en/' not in u); ready(page)
        check('站點頁切換：同一站、同樣三站、起站還在', page.inner_text('h1') == '淡水' and [INFO[n]['en'] for n in page.locator('#picks li a').all_inner_texts()] == picks and q(page.url).get('from') == 'BL11', page.url)
        # --- The city page: the same stations in the same order, and the switch keeps the station that was added
        rows = lambda: page.locator('#names button > span').all_inner_texts(); wrong = []
        for query in ('from=R10&preference=food', 'from=R08&station=BL23&days=weekend&time_period=morning&preference=family', 'from=BL12&station=Y08&days=holiday&preference=all', 'from=R01&time_period=night'):
            go(page, '/city?' + query); zh = rows(); sel = page.inner_text('#sel'); top = page.locator('#tops a').all_inner_texts(); cells = page.evaluate("[...document.querySelectorAll('#numbers td')].map(e => (e.textContent.match(/[0-9.]+/g) || []).join())")
            page.click('a.lang'); page.wait_for_url('**/en/city?**'); ready(page)
            if [' '.join(x.split()) for x in rows()] != [INFO[n]['en'] for n in zh] or page.inner_text('#sel') != INFO[sel]['en'] or [' '.join(x.split()) for x in page.locator('#tops a').all_inner_texts()] != [INFO[n]['en'] for n in top]: wrong.append([query, zh, rows()])
            if cells != page.evaluate("[...document.querySelectorAll('#numbers td')].map(e => (e.textContent.match(/[0-9.]+/g) || []).join())"): wrong.append(['table', query])
            page.click('a.lang'); page.wait_for_url(lambda u: '/en/' not in u); ready(page)
            if rows() != zh or page.inner_text('#sel') != sel: wrong.append(['back', query])
        check('城市的一天：兩種語言同樣的站、順序和數字，加的站還在', not wrong, wrong[:3])
        go(page, '/en/city?from=R10&preference=food'); page.click('#from'); page.keyboard.type('tamsui'); page.keyboard.press('Enter'); page.wait_for_function("document.querySelector('#sel').textContent === 'Tamsui'")
        added = 'Added' in page.inner_text('#names') and page.input_value('#from') == 'Tamsui' and q(page.url)['station'] == 'R28'; page.click('#drop'); check('英文城市頁：加一站、拿掉', added and len(rows()) == 4 and page.input_value('#from') == '' and page.inner_text('#sel') == 'Taipei Main Station', rows())
        page.click('#from'); page.keyboard.press('Escape'); page.keyboard.press('Tab'); check('英文城市頁：沒加站時離開欄位仍是空的', page.input_value('#from') == '')
        page.click('#go a'); page.wait_for_url('**/en/station/**'); ready(page); page.click('nav a[data-page=city]'); page.wait_for_url('**/en/city?**'); ready(page); page.click('#trip a'); page.wait_for_url('**/en/?**'); ready(page); check('城市頁、站點頁、推薦頁之間都是英文', page.evaluate('document.documentElement.lang') == 'en' and q(page.url)['from'] == 'BL12', page.url)
        # --- Going around stays in English
        go(page, '/en/?from=R10&preference=food'); links = page.evaluate("[...document.querySelectorAll('a[href]')].filter(a => a.host === location.host && !a.classList.contains('lang') && !a.hash).map(a => [a.pathname, a.hreflang, a.textContent])")
        check('英文頁的連結都是英文頁', all(u.startswith('/en/') for u, *_ in links) and {'/en/city', '/en/study', '/en/method'} <= {u for u, *_ in links} and any(u.startswith('/en/station/') for u, *_ in links), links)
        page.click('.way a[href*="/station/"]'); page.wait_for_url('**/en/station/**'); ready(page); page.click('.actions .go'); page.wait_for_url('**/en/?**'); ready(page); check('推薦頁、站點頁來回都是英文', page.evaluate('document.documentElement.lang') == 'en' and len(names()) == 3, page.url)
        page.click('#from'); page.keyboard.type('longshan'); found = page.inner_text('#from-list'); page.keyboard.press('Enter'); page.wait_for_function("location.search.includes('from=BL10')"); ready(page)
        check('英文搜尋站名，欄位顯示英文', 'Longshan Temple' in found and '龍山寺' in found and page.input_value('#from') == 'Longshan Temple')
        page.click('#from'); page.keyboard.type('zzz'); check('找不到站名：英文提示', 'No such station' in page.inner_text('#from-list')); page.keyboard.press('Escape')
        for path in ('/en/station/X99', '/en/nope'):
            page.goto(BASE + path); check(f'找不到頁面：英文 {path}', page.inner_text('h1') == 'Page not found' and page.locator('main a[href="/en/"]').count() == 1)
        problems[:] = [p for p in problems if not p.startswith('404 ') or not re.search('/en/(station/X99|nope)$', p)]
        # --- The map to pick from: all 119 names, whichever station is picked, none on another name or dot
        page = page_at(390); go(page, '/en/?from=R10'); page.evaluate("document.querySelector('#pick-open').click()"); clash = page.evaluate("""names => { const f = document.querySelector('#find'), out = [];
          const size = e => { const b = e.getBBox(), f = +e.getAttribute('font-size'), h = f * (.95 + ((e.children.length || 1) - 1) * 1.05); return { l: b.x, r: b.x + b.width, t: b.y + (b.height - h) / 2, b: b.y + (b.height + h) / 2 } };
          const hit = (a, b, m) => a.l + m < b.r && b.l + m < a.r && a.t + m < b.b && b.t + m < a.b;
          for (const n of names) { f.value = n; f.dispatchEvent(new Event('input')); [...document.querySelectorAll('#found button')].find(b => b.dataset.name === n).click();
            const t = [...document.querySelectorAll('#big text')].map(e => [e.textContent, size(e)]), c = [...document.querySelectorAll('#big circle')].map(size0 => { const b = size0.getBBox(); return { l: b.x, r: b.x + b.width, t: b.y, b: b.y + b.height } });
            if (t.length !== names.length) out.push(n + ' ' + t.length);
            t.forEach(([p, a], i) => { t.slice(i + 1).forEach(([q, b]) => { if (hit(a, b, 3)) out.push(n + ': ' + p + ' x ' + q) }); c.forEach(d => { if (hit(a, d, 3)) out.push(n + ': ' + p + ' on a dot') }) }) }
          return out }""", TOTAL['stations'])
        check('英文選站地圖：選任何一站，119 個站名都在而且不重疊', not clash, clash[:12]); page.context.close()

    if PART in ('', 'enstudy'):
        # --- English research page and method page
        QUIET = "document.querySelector('#top li') && [...document.querySelectorAll('[aria-busy]')].every(e => e.getAttribute('aria-busy') === 'false')"
        def study(page, path): page.goto(BASE + path); page.wait_for_function(QUIET); page.evaluate('document.fonts.ready'); page.wait_for_timeout(200)
        # Nothing sticks out of its box or the window. The map scrolls, and the longest names and dates in a field may end in dots.
        OUT = """w => { const scrolls = e => { for (let x = e.parentElement; x; x = x.parentElement) if (x !== document.body && x !== document.documentElement && /auto|scroll/.test(getComputedStyle(x).overflowX)) return true }; return [...document.querySelectorAll('main *, footer *')].filter(e => e.checkVisibility() && !e.closest('svg, .map, .sr, .chart-scroll, [role=listbox]') && !/^(SELECT|OPTION|INPUT)$/.test(e.tagName) && !e.closest('.value, .field button') && !scrolls(e)).filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.left < -1 || r.right > w + 1) }).map(e => e.tagName + ' ' + e.className + ' ' + e.textContent.trim().slice(0, 40)) }"""
        # Labels next to each other: periods, bars, chart names, table cells
        TOUCH = """() => { const box = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }, out = [];
          for (const s of ['.periods button span', '.cols span', '.scatter .names span', '#trend .gx', '.scatter .gx', '.gaps span', '.legend span', '.calc td, .calc tbody th']) { const all = [...document.querySelectorAll(s)].filter(e => e.checkVisibility() && e.textContent.trim()).map(e => [e.textContent, box(e)]);
            all.forEach(([p, a], i) => all.slice(i + 1).forEach(([q, b]) => { if (a.left + .5 < b.right && b.left + .5 < a.right && a.top + 2 < b.bottom && b.top + 2 < a.bottom) out.push(s + ': ' + p + ' x ' + q) })) } return out }"""
        BARE = """() => [...document.querySelectorAll('.weights i, .legend span')].filter(e => { const c = e.matches('i') ? getComputedStyle(e) : getComputedStyle(e, '::before'); return c.backgroundColor === 'rgba(0, 0, 0, 0)' && c.borderTopWidth === '0px' || !(parseFloat(c.width) > 5) }).map(e => e.className)"""
        PAGES = {'study': '/en/study?from=R10&station=R28&time_period=afternoon&days=weekday&preference=food#example', 'study-long': '/en/study?from=R08&station=BL23&time_period=evening_peak&days=holiday&preference=family&range=qingming-childrens-day-2025&holiday=qingming-childrens-day#example',
                 'study-no-data': '/en/study?from=BL12&station=Y20&time_period=morning_peak&days=weekend&range=year-2025#example', 'method': '/en/method'}
        for width in WIDTHS:
            page = page_at(width)
            for label, path in PAGES.items():
                if label == 'method': page.goto(BASE + path); page.evaluate('document.fonts.ready')
                else: study(page, path); page.wait_for_selector('#example-body p')
                page.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); page.wait_for_timeout(350)
                if width in (390, 1280): page.screenshot(path=SHOTS/f'en-{label}-{width}.png', full_page=True)
                body = page.inner_text('body'); c = page.evaluate(CONTRAST)
                bad = {'橫向捲動': page.evaluate('document.documentElement.scrollWidth') > width, '太小': page.evaluate(SMALL), '對比': c['bad'], '超出畫面': page.evaluate(OUT, width), '重疊': page.evaluate(TOUCH), '沒翻到': page.evaluate(LEFT), '分鐘': bool(re.search(r'\bminutes?\b|\bmins\b', body)), '即時': 'not live crowding' not in body, '壞字': bool(re.search('undefined|NaN|null', body)), '沒有顏色': page.evaluate(BARE)}
                check(f'{width} en-{label}', not any(bad.values()), {k: v for k, v in bad.items() if v} or f"對比最低 {c['lowest']:.2f}")
            page.context.close()
        # --- The same stations, order and numbers in both languages, and the switch keeps the choices
        page = page_at(1280); wrong = []
        SEEN = """() => ({ names: [...document.querySelectorAll('#top li')].map(e => e.children[0].matches('button') ? e.querySelector('b').textContent : e.children[1].textContent), rows: [...document.querySelectorAll('main td')].map(e => (e.textContent.match(/[−+-]?[0-9][0-9.,]*%?/g) || []).join()), scatter: document.querySelectorAll('.pt').length,
          gaps: [...document.querySelectorAll('.gaps li')].map(e => [e.querySelector('span').textContent, e.textContent.match(/[−+–-]?[0-9.]+%/)[0]]), picks: [...document.querySelectorAll('[data-pick]')].map(e => e.dataset.pick), circles: [...document.querySelectorAll('.map circle')].map(e => e.getAttribute('r')).join() })"""
        for query in (PAGES['study'].split('?')[1], PAGES['study-long'].split('?')[1], PAGES['study-no-data'].split('?')[1], 'station=R10&from=R01&time_period=night&days=holiday&preference=nightlife&range=lunar-new-year-2026#example'):
            study(page, '/study?' + query); page.wait_for_selector('#example-body p'); zh = page.evaluate(SEEN); chosen = q(page.url)
            page.click('a.lang'); page.wait_for_url('**/en/study?**'); page.wait_for_function(QUIET); page.evaluate("document.querySelector('.calc').open = true"); page.wait_for_selector('#example-body p'); en = page.evaluate(SEEN)
            if q(page.url) != chosen: wrong.append(['address', chosen, q(page.url)])
            if [INFO[n]['en'] for n in zh['names']] != en['names'] or [[INFO[n]['en'], v] for n, v in zh['gaps']] != en['gaps']: wrong.append(['names', query])
            for k in ('rows', 'scatter', 'picks', 'circles'):
                if zh[k] != en[k]: wrong.append([k, query, [x for x in zip(zh[k], en[k]) if x[0] != x[1]][:4] if isinstance(zh[k], list) else (zh[k], en[k])])
            page.click('a.lang'); page.wait_for_url(lambda u: '/en/' not in u); page.wait_for_function(QUIET)
            if q(page.url) != chosen: wrong.append(['back', q(page.url)])
        check('研究頁：兩種語言同樣的站、順序和數字，切換時條件還在', not wrong and len(zh['rows']) > 300, wrong[:4] or len(zh['rows']))
        # --- Using it in English
        study(page, '/en/study?from=R10&time_period=afternoon&days=weekday&preference=food'); page.click('#from'); page.keyboard.type('longshan'); page.keyboard.press('Enter'); page.wait_for_function("location.search.includes('station=BL10')"); page.wait_for_function(QUIET)
        check('英文研究頁：搜尋選站', page.input_value('#from') == 'Longshan Temple' and page.inner_text('.picked b') == 'Longshan Temple' and 'Longshan Temple in the afternoon' in page.inner_text('#trend h3'))
        page.click('.periods button:last-child'); page.wait_for_function(QUIET); check('英文研究頁：換時段', page.inner_text('#top h2') == 'Top ten at night' if page.locator('#top h2').count() else 'Top ten at night' in page.inner_text('main'))
        page.click('#top li:nth-child(2) button'); page.wait_for_function("document.querySelector('.picked b').textContent !== 'Longshan Temple'"); check('英文研究頁：點名次換站', page.input_value('#from') == page.inner_text('.picked b') == page.inner_text('#top li:nth-child(2) b'))
        page.click('.calc > summary'); page.wait_for_selector('[data-pick]'); page.locator('[data-pick]').nth(1).click(); name = page.locator('[data-pick]').nth(1); check('英文研究頁：換一站看算式', name.get_attribute('aria-pressed') == 'true' and f'Taipei Main Station to {name.inner_text()}' in ' '.join(page.inner_text('#example-body').split()))
        links = page.evaluate("[...document.querySelectorAll('a[href]')].filter(a => a.host === location.host && !a.classList.contains('lang') && !a.hash).map(a => a.pathname)"); check('英文研究頁的連結都是英文頁', len(links) > 5 and all(u.startswith('/en/') for u in links), links)
        page.click('#example-body a'); page.wait_for_url('**/en/?**'); ready(page); check('英文研究頁 → 英文推薦頁，條件還在', q(page.url)['from'] == 'BL12' and q(page.url)['preference'] == 'food', page.url)
        page.click('footer a[href="/en/method"]'); check('英文頁尾 → 英文推薦方法', page.inner_text('h1') == 'How it works'); page.click('a.lang'); check('推薦方法切回中文', page.inner_text('h1') == '推薦方法')
        page.route('**/data/station/*', lambda r: r.abort()); page.goto(BASE + '/en/study?station=R28'); page.wait_for_function("document.body.innerText.includes('did not load')"); page.wait_for_selector('#top li'); check('英文研究頁：載入失敗有說明，其他內容還在', 'The data for this station did not load' in page.inner_text('main') and page.locator('#top li').count() >= 10 and not page.evaluate(LEFT), page.evaluate(LEFT)); page.context.close()

    own = sorted({re.sub(r'(/data/\d{6}|/data/total/od|/data/station|/data/ranges|/od|^/station)/.*', r'\1/*', unquote(urlsplit(u).path)) for u in requests if u.startswith(BASE)})
    check('網站自己沒有呼叫 /api', PART in ('', 'method') or not any(p.startswith('/api') for p in own), own)
    check('沒有連到其他網站，除了字型', {urlsplit(u).hostname for u in requests} <= {urlsplit(BASE).hostname, 'fonts.googleapis.com', 'fonts.gstatic.com'})
    check('沒有程式錯誤', not problems, problems[:5])
    browser.close()
print(f'{sum(results)}/{len(results)}'); sys.exit(not all(results))
