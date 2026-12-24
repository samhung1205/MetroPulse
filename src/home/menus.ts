/**
 * 車站欄位和下拉選單。四頁共用同一種樣子：
 * 電腦和平板從欄位下緣展開一塊和欄位同寬的清單；手機從畫面下方滑上一塊面板，不用系統選單。
 * 打開和關閉的動畫在 home.css，這裡只等它播完。
 */
import type { stationSearch } from './shared';
import { t } from './words';

const phone = matchMedia('(max-width:767px)');
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const q = <T extends Element = HTMLElement>(root: ParentNode, selector: string) => root.querySelector(selector) as unknown as T;

/** 播完關閉的動畫再真的收起來。沒有動畫（減少動態效果）時馬上收。途中又打開就不收。 */
async function leave(el: HTMLElement, end: () => void) {
  if (el.classList.contains('leaving')) return;
  el.classList.add('leaving');
  await Promise.allSettled(el.getAnimations({ subtree: true }).map(a => a.finished));
  if (!el.classList.contains('leaving')) return;
  el.classList.remove('leaving');
  end();
}
export const closeDialog = (dialog: HTMLDialogElement) => { if (dialog.open) leave(dialog, () => dialog.close()); };
/** 按 Esc 關閉時也播動畫。 */
export const softEscape = (dialog: HTMLDialogElement) => dialog.addEventListener('cancel', e => { if (e.target !== dialog) return; e.preventDefault(); closeDialog(dialog); });

type Item = { value: string; html: string };
type Group = { group: string };
const isItem = (r: Item | Group): r is Item => 'value' in r;

// ---------- 手機：從下方滑上來的面板
let sheet: HTMLDialogElement | undefined;
function makeSheet() {
  sheet = document.createElement('dialog');
  sheet.className = 'sheet';
  sheet.setAttribute('aria-labelledby', 'sheet-title');
  sheet.innerHTML = `<div class="sheet-box"><div class="sheet-head"><h2 id="sheet-title" tabindex="-1" autofocus></h2><button type="button" class="icon" aria-label="${t.close}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="M2 2 18 18M18 2 2 18" stroke="currentColor" stroke-width="2"/></svg></button></div>
<div class="picker-find" hidden><input type="search" aria-label="${t.find}" placeholder="${t.findHint}" autocomplete="off" enterkeyhint="search"><button type="button" class="box by-map" aria-haspopup="dialog" hidden>${t.byMap}</button></div><div class="sheet-list"></div></div>`;
  document.body.append(sheet);
  const me = sheet, box = q(me, '.sheet-box'), head = q(me, '.sheet-head');
  softEscape(me);
  me.addEventListener('click', e => { if (e.target === me) closeDialog(me); });
  q(me, '.icon').onclick = () => closeDialog(me);
  // 往下拉標題列就收起來；拉得不夠遠就彈回去。
  let from: number | null = null, began = 0;
  const drag = (y: number) => box.style.setProperty('--drag', y + 'px');
  head.addEventListener('pointerdown', e => { if ((e.target as Element).closest('button')) return; from = e.clientY; began = e.timeStamp; box.classList.add('held'); head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', e => { if (from !== null) drag(Math.max(0, e.clientY - from)); });
  const drop = (e: PointerEvent) => {
    if (from === null) return;
    const far = e.clientY - from, fast = far / Math.max(1, e.timeStamp - began);
    from = null; box.classList.remove('held');
    if (e.type === 'pointerup' && (far > 90 || (far > 24 && fast > .5))) closeDialog(me); else drag(0);
  };
  head.addEventListener('pointerup', drop); head.addEventListener('pointercancel', drop);
  // 螢幕鍵盤打開時，面板移到鍵盤上面。
  const seen = window.visualViewport;
  const fit = () => { if (!seen || !me.open) return; me.style.setProperty('--seen', seen.height + 'px'); me.style.setProperty('--keyboard', Math.max(0, innerHeight - seen.height - seen.offsetTop) + 'px'); };
  seen?.addEventListener('resize', fit); seen?.addEventListener('scroll', fit);
  phone.addEventListener('change', () => { if (!phone.matches) closeDialog(me); });
  return me;
}
function openSheet(title: string, current: string, rows: (text: string) => (Item | Group)[], choose: (value: string) => void, none = '', byMap?: () => void) {
  const me = sheet ?? makeSheet(), list = q(me, '.sheet-list'), find = q<HTMLInputElement>(me, 'input');
  me.classList.remove('leaving');
  q(me, 'h2').textContent = title;
  q(me, '.picker-find').hidden = !none;
  me.classList.toggle('tall', !!none);
  const map = q(me, '.by-map');
  map.hidden = !byMap;
  map.onclick = () => { closeDialog(me); byMap?.(); };
  find.value = '';
  q(me, '.sheet-box').style.setProperty('--drag', '0px');
  const fill = () => {
    list.innerHTML = rows(find.value).map(r => isItem(r) ? `<button type="button" data-value="${esc(r.value)}"${r.value === current ? ' aria-current="true"' : ''}>${r.html}</button>` : `<h3>${esc(r.group)}</h3>`).join('') || `<p class="note" role="status">${none}</p>`;
    list.scrollTop = 0;
  };
  const pick = (value: string) => { closeDialog(me); choose(value); };
  find.oninput = fill;
  find.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (find.value) q(list, 'button')?.click(); } };
  list.onclick = e => { const b = (e.target as Element).closest<HTMLElement>('[data-value]'); if (b) pick(b.dataset.value!); };
  fill();
  if (!me.open) me.showModal();
  const on = q(list, '[aria-current]');
  if (on) list.scrollTop = on.offsetTop - (list.clientHeight - on.offsetHeight) / 2;
}

// ---------- 電腦和平板：從欄位展開的清單。焦點留在欄位上，滑鼠和上下鍵共用同一個反白
function dropdown(control: HTMLElement, list: HTMLElement, pick: (value: string) => void) {
  let values: string[] = [], active = -1;
  const mark = (i: number, scroll = true) => {
    active = i;
    const items = [...list.querySelectorAll<HTMLElement>('[data-value]')];
    items.forEach((li, k) => li.classList.toggle('on', k === i));
    if (i < 0) return control.removeAttribute('aria-activedescendant');
    control.setAttribute('aria-activedescendant', items[i].id);
    if (scroll) items[i].scrollIntoView({ block: 'nearest' });
  };
  const isOpen = () => control.getAttribute('aria-expanded') === 'true';
  const close = () => {
    if (!isOpen()) return;
    control.setAttribute('aria-expanded', 'false');
    control.removeAttribute('aria-activedescendant');
    leave(list, () => { list.hidden = true; });
  };
  const open = (rows: (Item | Group)[], current: string, first: boolean, none = '') => {
    values = rows.filter(isItem).map(r => r.value);
    let i = 0;
    list.innerHTML = rows.map(r => isItem(r) ? `<li id="${list.id}-${i++}" role="option" data-value="${esc(r.value)}" aria-selected="${r.value === current}">${r.html}</li>` : `<li class="group" role="presentation">${esc(r.group)}</li>`).join('') || `<li class="none" role="option" aria-disabled="true">${none}</li>`;
    if (!isOpen()) {
      // 首頁兩個欄位的清單都攤滿整列，換欄位時像同一塊；其他頁和欄位同寬。
      const row = control.closest('.fields')?.getBoundingClientRect();
      if (row) { list.style.left = row.left - control.getBoundingClientRect().left + 'px'; list.style.width = row.width + 'px'; }
      list.style.maxHeight = Math.max(236, Math.min(400, innerHeight - control.getBoundingClientRect().bottom - 14)) + 'px';
      list.classList.remove('leaving');
      list.hidden = false;
      control.setAttribute('aria-expanded', 'true');
      if (list.getBoundingClientRect().bottom > innerHeight) list.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    const at = first ? (values.length ? 0 : -1) : values.indexOf(current);
    mark(at, false);
    const li = list.querySelector<HTMLElement>('.on');
    list.scrollTop = li && !first ? li.offsetTop - (list.clientHeight - li.offsetHeight) / 2 : 0;
  };
  list.addEventListener('pointerdown', e => e.preventDefault());   // 焦點留在欄位上
  list.addEventListener('mousedown', e => e.preventDefault());
  const item = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-value]');
  list.addEventListener('pointermove', e => { const li = item(e); if (li && !li.classList.contains('on')) mark(values.indexOf(li.dataset.value!), false); });
  list.addEventListener('click', e => { const li = item(e); if (li) { close(); pick(li.dataset.value!); } });
  return { open, close, isOpen, choose: () => { if (active < 0) return; const v = values[active]; close(); pick(v); },
    move: (step: number) => { if (values.length) mark((active + step + values.length) % values.length); }, jump: (i: number) => { if (values.length) mark(i < 0 ? values.length - 1 : i); } };
}

/** #from 和 #from-list：打字搜尋，上下鍵選，Enter 確定，Esc 還原。手機改開面板，不會一點就跳出鍵盤。byMap 在面板裡加上用路線圖選站。 */
export function wireStationField({ search, option, label }: ReturnType<typeof stationSearch>, current: () => string, choose: (name: string) => void, byMap?: () => void) {
  const input = q<HTMLInputElement>(document, '#from'), none = t.notFound;
  const title = q(document, 'label[for=from]').textContent!;
  const rows = (text: string) => search(text).map(n => ({ value: n, html: option(n) }));
  const pick = (n: string) => { if (n === current()) input.value = label(n); else choose(n); };
  const list = dropdown(input, q(document, '#from-list'), pick);
  const open = (text = '') => phone.matches ? openSheet(title, current(), rows, pick, none, byMap) : list.open(rows(text), current(), !!text, none);
  const set = () => { input.readOnly = phone.matches; input.setAttribute('aria-haspopup', phone.matches ? 'dialog' : 'listbox'); list.close(); };
  set(); phone.addEventListener('change', set);
  input.addEventListener('focus', () => { if (!phone.matches) input.select(); });
  input.addEventListener('click', () => { if (!list.isOpen()) open(); });
  input.addEventListener('input', () => open(input.value));
  input.addEventListener('blur', () => { list.close(); input.value = label(current()); });
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;                      // Enter that confirms Chinese input is not a choice
    if (phone.matches) { if (['Enter', ' ', 'ArrowDown'].includes(e.key)) { e.preventDefault(); open(); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.isOpen()) list.move(e.key === 'ArrowDown' ? 1 : -1); else open(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (list.isOpen()) list.choose(); }
    else if (e.key === 'Escape' && list.isOpen()) { list.close(); input.value = label(current()); input.select(); }
  });
}

/**
 * 把 select 換成網站自己的選單。原本的 select 留著存值，程式照舊讀 value 和 change。
 * 上下鍵、Enter 或空白鍵打開；上下鍵、Home、End 移動；Enter 確定；Esc 不改。
 * 回傳的函式在程式自己改了 select.value 之後呼叫，更新畫面上的字。
 */
export function wireSelect(select: HTMLSelectElement) {
  const label = q<HTMLLabelElement>(document, `label[for="${select.id}"]`), button = document.createElement('button'), box = document.createElement('ul');
  label.id ||= select.id + '-label';
  box.id = select.id + '-list'; box.className = 'options'; box.hidden = true;
  box.setAttribute('role', 'listbox'); box.setAttribute('aria-labelledby', label.id);
  button.type = 'button'; button.id = select.id + '-button'; button.className = 'value';
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': box.id, 'aria-labelledby': `${label.id} ${button.id}` })) button.setAttribute(k, v);
  label.htmlFor = button.id;
  if (select.hasAttribute('aria-describedby')) button.setAttribute('aria-describedby', select.getAttribute('aria-describedby')!);
  select.classList.add('sr'); select.tabIndex = -1; select.setAttribute('aria-hidden', 'true');
  const frame = document.createElement('div');
  frame.className = 'control'; frame.append(button, box); select.after(frame);
  const sync = () => { button.textContent = select.selectedOptions[0]?.text ?? ''; };
  const pick = (value: string) => { if (value === select.value) return; select.value = value; select.dispatchEvent(new Event('change')); };
  const item = (o: HTMLOptionElement): Item => { const note = o.dataset.note; return { value: o.value, html: note ? `<b>${esc(o.text.replace(note, '').trim())}</b><span>${esc(note)}</span>` : `<b>${esc(o.text)}</b>` }; };
  const rows = () => [...select.children].flatMap((c): (Item | Group)[] => c instanceof HTMLOptGroupElement ? [{ group: c.label }, ...[...c.children].map(o => item(o as HTMLOptionElement))] : [item(c as HTMLOptionElement)]);
  const list = dropdown(button, box, pick);
  const open = () => { button.focus(); if (phone.matches) openSheet(label.textContent!, select.value, rows, pick); else list.open(rows(), select.value, false); };
  button.addEventListener('click', () => { if (list.isOpen()) list.close(); else open(); });
  button.addEventListener('blur', list.close);
  button.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!list.isOpen()) { if (step) { e.preventDefault(); open(); } return; }   // Enter 和空白鍵由按鈕自己觸發
    if (step) list.move(step); else if (e.key === 'Home') list.jump(0); else if (e.key === 'End') list.jump(-1);
    else if (e.key === 'Enter' || e.key === ' ') list.choose(); else if (e.key === 'Escape') list.close(); else return;
    e.preventDefault();
  });
  select.addEventListener('change', sync);
  phone.addEventListener('change', list.close);
  sync();
  return sync;
}
