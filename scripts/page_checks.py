"""Checks shared by the homepage and research page browser tests. Both run inside the page."""

CONTRAST = r"""() => {
  const lum = c => { const v = c.map(x => { x /= 255; return x <= .03928 ? x/12.92 : ((x+.055)/1.055)**2.4 }); return .2126*v[0]+.7152*v[1]+.0722*v[2] };
  const rgb = s => (s.match(/[\d.]+/g) || []).map(Number), bad = [];
  let lowest = 99;
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg, .hero, .sr') || !el.checkVisibility() || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    let bg = null; for (let p = el; p && !bg; p = p.parentElement) { const c = rgb(getComputedStyle(p).backgroundColor); if (c.length === 3 || c[3] === 1) bg = c }
    const a = lum(rgb(getComputedStyle(el).color).slice(0,3)), b = lum((bg || [255,255,255]).slice(0,3)), r = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    lowest = Math.min(lowest, r); if (r < 4.5) bad.push(el.tagName + ' ' + el.textContent.trim().slice(0,20) + ' ' + r.toFixed(2));
  }
  return { lowest, bad } }"""
SMALL = """() => [...document.querySelectorAll('button, select, input')].filter(e => e.checkVisibility() && !e.closest('.sr')).map(e => [e.textContent.trim().slice(0,12) || e.id, e.getBoundingClientRect().height, e.getBoundingClientRect().width]).filter(r => r[1] < 43.9 || r[2] < 43.9)"""
