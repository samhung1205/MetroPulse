/* Progressive enhancement: the existing select remains the value/event source.
   Touch devices keep the platform picker; fine pointers get a select-only combobox. */
(() => {
  'use strict';
  const desktop = window.matchMedia('(min-width: 768px) and (pointer: fine)');
  const instances = [];
  let opened = null;

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const icon = (path) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(svg.namespaceURI, 'path');
    line.setAttribute('d', path);
    svg.append(line);
    return svg;
  };
  const optionText = (option) => {
    const text = option?.label || '';
    if (option?.dataset.description) return { title: option.dataset.title || text, detail: option.dataset.description, stacked: true };
    const time = text.match(/^(.*?)\s+(\d{2}:\d{2}[–—-]\d{2}:\d{2})$/);
    return time ? { title: time[1], detail: time[2] } : { title: text, detail: '' };
  };
  const content = (option) => {
    const text = optionText(option);
    const node = make('span', 'mp-select-value');
    if (text.stacked) node.classList.add('mp-select-value-stacked');
    node.append(make('span', 'mp-select-title', text.title));
    if (text.detail) node.append(make('span', 'mp-select-detail', text.detail));
    return node;
  };

  function enhance(select) {
    const wrapper = make('div', 'mp-select');
    const trigger = make('button', 'mp-select-trigger');
    trigger.type = 'button';
    trigger.id = select.id + '-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const chevron = icon('m6 9 6 6 6-6');
    chevron.classList.add('mp-select-chevron');
    const popup = make('div', 'mp-select-popup');
    popup.id = select.id + '-popup';
    popup.hidden = true;
    const list = make('div', 'mp-select-list');
    list.id = select.id + '-list';
    list.setAttribute('role', 'listbox');
    trigger.setAttribute('aria-controls', list.id);
    popup.append(list);
    document.body.append(popup);
    select.before(wrapper);
    wrapper.append(select, trigger);
    select.classList.add('mp-select-native');
    // This arrow also styles the native touch control without covering its hit area.
    const nativeChevron = chevron.cloneNode(true);
    nativeChevron.classList.add('mp-select-native-chevron');
    wrapper.append(nativeChevron);

    const labels = Array.from(select.labels);
    const name = labels.map(label => label.textContent.trim()).join(' ') || select.getAttribute('aria-label') || '選擇選項';
    if (labels.length) {
      labels.forEach((label, index) => {
        if (!label.id) label.id = select.id + '-label-' + index;
        label.addEventListener('click', event => {
          if (desktop.matches) { event.preventDefault(); trigger.focus(); }
        });
      });
      trigger.setAttribute('aria-labelledby', labels.map(label => label.id).join(' '));
    } else trigger.setAttribute('aria-label', name);
    list.setAttribute('aria-label', name);

    let active = -1;
    let rows = [];
    let search = '';
    let searchTime = 0;
    const enabled = () => rows.filter(row => !row.option.disabled && !row.option.parentElement?.disabled);
    const instance = { refresh, close, position, select, wrapper, trigger };
    instances.push(instance);

    function refresh() {
      wrapper.hidden = select.hidden;
      labels.forEach(label => { label.hidden = select.hidden; });
      trigger.disabled = select.disabled || !Array.from(select.options).some(option => !option.disabled && !option.hidden && !option.parentElement?.disabled);
      select.tabIndex = desktop.matches ? -1 : 0;
      if (desktop.matches) select.setAttribute('aria-hidden', 'true');
      else select.removeAttribute('aria-hidden');
      for (const attr of ['aria-describedby', 'aria-invalid', 'aria-required']) {
        if (select.hasAttribute(attr)) trigger.setAttribute(attr, select.getAttribute(attr));
        else trigger.removeAttribute(attr);
      }
      const value = content(select.selectedOptions[0]);
      if (!select.selectedOptions.length) value.firstChild.textContent = '暫無可用選項';
      trigger.replaceChildren(value, chevron);
      if (opened === instance) close();
    }

    function buildList() {
      list.replaceChildren();
      rows = [];
      let currentGroup = '';
      let container = list;
      Array.from(select.options).forEach((option, index) => {
        if (option.hidden || option.parentElement?.hidden) return;
        // Month values already have a stable YYYY-MM contract. Keep API order and labels.
        const monthYear = /^\d{4}-\d{2}$/.test(option.value) ? option.value.slice(0, 4) + '年' : '';
        const group = option.parentElement?.tagName === 'OPTGROUP' ? option.parentElement.label : monthYear;
        if (group !== currentGroup) {
          currentGroup = group;
          container = list;
          if (group) {
            const heading = make('div', 'mp-select-group-label', group);
            heading.id = select.id + '-group-' + index;
            container = make('div', 'mp-select-group');
            container.setAttribute('role', 'group');
            container.setAttribute('aria-labelledby', heading.id);
            container.append(heading);
            list.append(container);
          }
        }
        const row = make('div', 'mp-select-option');
        row.id = select.id + '-option-' + index;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', String(option.selected));
        row.setAttribute('aria-disabled', String(option.disabled || !!option.parentElement?.disabled));
        row.append(content(option), icon('m5 12 4 4L19 6'));
        const entry = { node: row, option, index };
        rows.push(entry);
        row.addEventListener('pointermove', event => {
          if (event.pointerType !== 'touch' && row.getAttribute('aria-disabled') !== 'true') activate(index, false);
        });
        row.addEventListener('pointerdown', event => event.preventDefault());
        row.addEventListener('click', () => commit(index));
        container.append(row);
      });
    }

    function activate(index, scroll = true) {
      active = index;
      rows.forEach(row => row.node.classList.toggle('is-active', row.index === index));
      const row = rows.find(row => row.index === index);
      if (row) {
        trigger.setAttribute('aria-activedescendant', row.node.id);
        if (scroll) row.node.scrollIntoView({ block: 'nearest' });
      }
    }

    function position() {
      if (opened !== instance) return;
      const rect = trigger.getBoundingClientRect();
      if (!trigger.getClientRects().length || rect.bottom < 0 || rect.top > window.innerHeight) { close(); return; }
      const gutter = 12;
      const below = window.innerHeight - rect.bottom - gutter - 6;
      const above = rect.top - gutter - 6;
      const up = below < Math.min(288, popup.scrollHeight) && above > below;
      const room = Math.max(0, up ? above : below);
      popup.style.width = Math.min(Math.max(rect.width, 240), window.innerWidth - gutter * 2) + 'px';
      popup.style.maxHeight = Math.min(352, room) + 'px';
      popup.style.left = Math.max(gutter, Math.min(rect.left, window.innerWidth - popup.offsetWidth - gutter)) + 'px';
      popup.style.top = (up ? rect.top - popup.offsetHeight - 6 : rect.bottom + 6) + 'px';
      popup.dataset.side = up ? 'top' : 'bottom';
    }

    function open() {
      if (!desktop.matches || trigger.disabled) return;
      opened?.close();
      buildList();
      opened = instance;
      popup.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      wrapper.classList.add('is-open');
      position();
      const selected = enabled().find(row => row.option.selected) || enabled()[0];
      if (selected) activate(selected.index);
      search = '';
    }

    function close() {
      popup.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      trigger.removeAttribute('aria-activedescendant');
      wrapper.classList.remove('is-open');
      if (opened === instance) opened = null;
    }

    function commit(index) {
      const row = rows.find(row => row.index === index);
      if (!row || row.node.getAttribute('aria-disabled') === 'true') return;
      const changed = select.selectedIndex !== index;
      select.selectedIndex = index;
      close();
      refresh();
      trigger.focus({ preventScroll: true });
      if (changed) {
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    trigger.addEventListener('click', () => opened === instance ? close() : open());
    trigger.addEventListener('keydown', event => {
      if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey) return;
      const isOpen = opened === instance;
      if (event.key === 'Escape') {
        if (isOpen) { event.preventDefault(); event.stopPropagation(); close(); }
        return;
      }
      if (event.key === 'Tab') {
        if (isOpen) commit(active);
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (isOpen) commit(active); else open();
        return;
      }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'].includes(event.key)) {
        event.preventDefault();
        if (!isOpen) open();
        const choices = enabled();
        let next = choices.findIndex(row => row.index === active);
        if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = choices.length - 1;
        else if (isOpen) next += (event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : event.key === 'PageDown' ? 10 : -10);
        if (choices.length) activate(choices[Math.max(0, Math.min(choices.length - 1, next))].index);
        return;
      }
      if (event.key.length === 1 && !event.altKey) {
        event.preventDefault();
        if (!isOpen) open();
        const now = Date.now();
        search = now - searchTime < 700 ? search + event.key : event.key;
        searchTime = now;
        const choices = enabled();
        const repeated = Array.from(search).every(char => char === search[0]);
        const term = (repeated ? search[0] : search).toLocaleLowerCase();
        const start = repeated ? choices.findIndex(row => row.index === active) + 1 : 0;
        const ordered = choices.slice(start).concat(choices.slice(0, start));
        const match = ordered.find(row => row.option.label.toLocaleLowerCase().startsWith(term));
        if (match) activate(match.index);
      }
    });
    select.addEventListener('change', refresh);
    // Existing loaders replace options and toggle hidden/disabled on the native select.
    new MutationObserver(refresh).observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'disabled', 'label', 'selected', 'data-title', 'data-description', 'aria-invalid', 'aria-describedby', 'aria-required'] });
    select.form?.addEventListener('reset', () => requestAnimationFrame(refresh));
    refresh();
  }

  document.querySelectorAll('select.mp-query-control, select.mp-control').forEach(enhance);
  // Assigning select.value is intentionally silent; URL restoration calls this explicitly.
  window.MetroSelect = { refresh: () => instances.forEach(instance => instance.refresh()) };
  document.addEventListener('pointerdown', event => {
    if (opened && !opened.wrapper.contains(event.target) && !document.getElementById(opened.select.id + '-popup').contains(event.target)) opened.close();
  });
  document.addEventListener('focusin', event => {
    if (opened && event.target !== opened.trigger) opened.close();
  });
  window.addEventListener('resize', () => opened?.position());
  document.addEventListener('scroll', () => opened?.position(), true);
  // Parent tabs/details can become hidden without changing the select itself.
  new MutationObserver(() => {
    if (opened && !opened.trigger.getClientRects().length) opened.close();
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  desktop.addEventListener('change', () => instances.forEach(instance => {
    const hadFocus = instance.wrapper.contains(document.activeElement);
    instance.close();
    instance.refresh();
    if (hadFocus && !instance.wrapper.hidden) (desktop.matches ? instance.trigger : instance.select).focus({ preventScroll: true });
  }));
})();
