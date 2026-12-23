"""Draw the PNG icons and the picture shown when the site is shared, from icon.svg and the homepage's own artwork.

    CHROME=<chromium> python3 scripts/draw_icons.py    # only needed when the icon, the title or the artwork changes
"""
import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

STATIC = Path(__file__).resolve().parents[1]/'public/static'
OUT = STATIC/'icons'
uri = lambda path, kind: f'data:image/{kind};base64,' + base64.b64encode(path.read_bytes()).decode()
icon, dusk = uri(OUT/'icon.svg', 'svg+xml'), uri(STATIC/'hero/dusk.webp', 'webp')
SHARE = f'''<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@600&display=block">
<style>body{{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;font:600 32px/1.4 'Noto Serif TC';color:#17222e;background:url({dusk}) 0 0/1200px 750px}}
body::before{{content:"";position:absolute;inset:0;background:linear-gradient(rgba(247,217,180,.5),rgba(247,217,180,.3) 45%,transparent 62%)}}
div{{position:absolute;left:72px;top:58px}}p,h1{{margin:0}}p{{display:flex;align-items:center;gap:20px}}b{{font-size:52px;line-height:1}}img{{width:60px;height:60px;border-radius:13px}}h1{{margin-top:26px;font-size:84px;line-height:1.25}}</style>
<div><p><img src="{icon}"><b>順路</b>台北捷運站點推薦</p><h1>搭捷運，下一站去哪？</h1></div>'''

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ['CHROME'])
    def shot(name, html, width, height, **options):
        page = browser.new_page(viewport={'width': width, 'height': height})
        page.set_content(html, wait_until='networkidle')
        page.evaluate('document.fonts.ready')
        page.screenshot(path=OUT/name, **options)
        page.close()
    for size in (32, 180):   # 32 for browsers without SVG icons, 180 for the iPhone home screen
        shot(f'icon-{size}.png', f'<style>body{{margin:0}}img{{display:block}}</style><img src="{icon}" width={size} height={size}>', size, size)
    shot('share.jpg', SHARE, 1200, 630, type='jpeg', quality=84)
    browser.close()
