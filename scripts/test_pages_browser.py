"""Station page, 「城市的一天」 and 「推薦方法」 and the links between the pages, against the publication folder.
Build and serve as in test_home_browser.py, then: python3 scripts/test_pages_browser.py http://127.0.0.1:4191 <screenshot folder> [layout|stations|links|city|method]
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
    def go(page, path): page.goto(BASE + path + ('' if 'days=' in path else ('&' if '?' in path else '?') + 'days=weekday')); ready(page)   # without it the page follows today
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
            if ('尚未整理' in text(page, 'section:has(#todo)')) != ('features' not in s): wrong.append([name, '特色'])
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
        page.locator('#results li button').nth(1).click(); page.wait_for_selector('#why a[href^="/station/"]'); chosen = page.locator('#results .name').nth(1).inner_text()
        page.click('#why a[href^="/station/"]'); ready(page); u = q(page.url)
        check('推薦 → 站點頁', page.inner_text('h1') == chosen and u == {'days': 'holiday', 'time_period': 'night', 'preference': 'food', 'from': 'BL11'}, page.url)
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
        page.click('.actions .back'); page.wait_for_function("document.querySelectorAll('#results li').length === 3"); page.wait_for_timeout(150)
        check('回到推薦，結果一樣', page.locator('#results .name').all_inner_texts() == picks and q(page.url).get('from') == 'BL11', page.url)
        go(page, '/station/R28?time_period=night&preference=food'); page.click('.actions .go'); page.wait_for_function("document.querySelectorAll('#results li').length === 3"); page.wait_for_timeout(150)
        check('從這站出發', page.input_value('#from') == '淡水' and q(page.url) == {'from': 'R28', 'days': 'weekday', 'time_period': 'night', 'preference': 'food'}, page.url)
        page.click('.top-nav [data-page=city]'); ready(page); check('推薦 → 城市的一天', page.inner_text('#sel') == '淡水' and q(page.url)['time_period'] == 'night', page.url)
        go(page, '/station/R28?from=ZZ&time_period=oops&preference=%3Cb%3E'); check('網址條件寫錯：用預設值', '平日下午，想找景點' in page.inner_text('#picks') and page.locator('.actions .back').count() == 0)
        phone = page_at(390); go(phone, '/?from=R28&time_period=night&preference=food'); phone.click('.menu-open'); phone.click('#menu [data-page=city]'); ready(phone); check('手機選單 → 城市的一天', q(phone.url)['time_period'] == 'night', phone.url)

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
            page.goto(BASE + f'/?from=BL12&days={kind}'); page.wait_for_function("document.querySelectorAll('#results li').length === 3"); three = page.locator('#results .name').all_inner_texts()
            go(page, f'/city?from=BL12&days={kind}'); order, peaks = expected(kind)
            check(f'{word}：和推薦頁同樣三站，由早到晚，標出最熱鬧的時段', dict(rows()) == {'出發站': '台北車站', **{f'推薦 {i+1}': n for i, n in enumerate(three)}} and [n for _, n in rows()] == order and tags() == peaks and f'{word}下午從台北車站出發，想找景點' in text(page, '#trip'), (rows(), tags()))
        go(page, '/city'); check('沒有條件時從台北車站出發', page.inner_text('#sel') == '台北車站' and len(rows()) == 4 and page.locator('#drop').is_hidden())
        name = rows()[-1][1]; page.locator('#names button').last.click(); check('點站名看說明', page.inner_text('#sel') == name and page.evaluate("document.activeElement.dataset.name") == name and f"第 {min(ranks(name))} 名" in page.inner_text('#say'), page.inner_text('#say'))
        page.locator('#names button').first.focus(); page.keyboard.press('Enter'); check('鍵盤選站名', page.inner_text('#sel') == rows()[0][1])
        tall = page.locator('#section').bounding_box()['height']; page.fill('#from', 'r28'); page.keyboard.press('Enter'); page.wait_for_timeout(50); order, peaks = expected('weekday')
        check('加一站來比', ['加的站', '淡水'] in rows() and [n for _, n in rows()] == order and tags() == peaks and page.inner_text('#sel') == '淡水' and page.locator('#section').bounding_box()['height'] > tall and q(page.url)['station'] == 'R28', rows())
        page.fill('#from', '新店'); page.keyboard.press('Enter'); page.wait_for_timeout(50); check('再加一站會換掉前一站', len(rows()) == 5 and '淡水' not in [n for _, n in rows()] and page.input_value('#from') == page.inner_text('#sel'), rows())
        page.click('#drop'); check('拿掉加的站', len(rows()) == 4 and page.input_value('#from') == '' and page.inner_text('#sel') == '台北車站' and page.locator('#drop').is_hidden())
        page.click('#trip a'); page.wait_for_function("document.querySelectorAll('#results li').length === 3"); check('改條件：回到推薦頁', q(page.url)['from'] == 'BL12', page.url)
        go(page, '/city?from=BL12&station=Y08'); check('加的站資料不足：不畫，說明原因', len(rows()) == 4 and '資料不足' in page.inner_text('#say') and page.input_value('#from') == '十四張')
        go(page, '/city?station=R01'); check('起站資料不足：說明沒有畫', len(rows()) == 3 and '廣慈/奉天宮的資料不足' in text(page, '#trip') and '通車後累積的天數比其他站少' in page.inner_text('#say'), rows())
        top = page.evaluate("[...document.querySelectorAll('#tops ol')].map(o => [...o.querySelectorAll('a')].map(a => a.textContent))")
        want = [[TOTAL['stations'][TOTAL['rank']['weekday'][p].index(k)] for k in range(1, 6)] for p in P]; check('大家都去：每個時段前五', top == want)
        page.click('summary'); check('表格有 119 站', page.locator('#numbers tbody tr').count() == 119 and page.locator('#numbers .none').count() == len(LACK))

        # --- Loading and failure keep the choice
        page.route('**/data/total/*', lambda r: (page.wait_for_timeout(300), r.continue_())); page.goto(BASE + '/station/R28?time_period=night'); check('載入中先看得到站名和特色', '淡水老街' in page.inner_text('main') and page.inner_text('h1') == '淡水'); ready(page); page.unroute('**/data/total/*')
        for path, stay in (('/station/R28?from=BL11&time_period=night&preference=food', '淡水老街'), ('/city?station=BL11&time_period=night', '什麼時候最熱鬧')):
            page.route('**/data/total/**', lambda r: r.abort()); page.goto(BASE + path); page.wait_for_selector('#fail button'); before = page.url
            check('載入失敗：說清楚，其他內容還在 ' + path[:9], '沒有載入成功' in page.inner_text('#fail') and stay in page.inner_text('body') and not page.evaluate(SMALL)); page.screenshot(path=SHOTS/(path.split('/')[1].split('?')[0] + '-fail.png'))
            page.unroute('**/data/total/**'); page.click('#fail button'); ready(page); check('再試一次成功，條件沒變', not page.is_visible('#fail') and q(before)['time_period'] == q(page.url)['time_period'], page.url)
        problems[:] = [p for p in problems if 'Failed to fetch' not in p]
        r = page.goto(BASE + '/station/X99'); check('沒有這個站：404，回推薦', r.status == 404 and '找不到這個頁面' in page.inner_text('main')); problems[:] = [p for p in problems if '/station/X99' not in p]

    if PART in ('', 'method'):
        # --- 「推薦方法」: a plain page in the same look
        for w in WIDTHS:
            page = page_at(w); page.goto(BASE + '/method'); page.evaluate('document.fonts.ready'); bad = page.evaluate(CONTRAST)['bad']; edge = page.evaluate("document.querySelector('h1').getBoundingClientRect().left")
            check(f'{w}: 推薦方法沒有左右捲動、對比和按鈕大小', page.evaluate('document.documentElement.scrollWidth') <= w and not bad and edge >= 20 and not page.evaluate(SMALL), [bad, edge, page.evaluate(SMALL)])
            page.screenshot(path=SHOTS/f'method-{w}.png', full_page=True); page.context.close()
        page = page_at(1280); page.goto(BASE + '/method'); t = page.inner_text('main')
        check('推薦方法內容', page.locator('main h2').all_inner_texts()[:3] == ['第一步：從人流算出 PageRank', '第二步：從 PageRank 取出兩個訊號', '第三步：合成推薦分數'] and page.locator('table tbody tr').count() == 12 and '幾乎一樣' not in t and '不代表 PageRank 比較準' in t and page.locator('script').count() == 0)
        page.locator('summary').first.click(); check('展開說明', '若所有值相同，norm 回傳 0.5' in page.inner_text('main'))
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

    own = sorted({re.sub(r'(/data/\d{6}|/data/total/od|/data/station|/data/ranges|/od|^/station)/.*', r'\1/*', unquote(urlsplit(u).path)) for u in requests if u.startswith(BASE)})
    check('網站自己沒有呼叫 /api', PART in ('', 'method') or not any(p.startswith('/api') for p in own), own)
    check('沒有連到其他網站，除了字型', {urlsplit(u).hostname for u in requests} <= {urlsplit(BASE).hostname, 'fonts.googleapis.com', 'fonts.gstatic.com'})
    check('沒有程式錯誤', not problems, problems[:5])
    browser.close()
print(f'{sum(results)}/{len(results)}'); sys.exit(not all(results))
