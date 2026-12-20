/* قائمة منسدلة بهوية الموقع بدل <select> النظام.
   الفكرة: عنصر <select> الأصلي بيفضل في الصفحة (عشان أي كود بيقرا .value أو بيسمع change
   يفضل شغال)، وبنخفي شكله ونرسم مكانه زر + لوحة من عندنا. الضغط على أي خيار بيحدّث
   قيمة الـselect وبيطلق change زي ما المتصفح بيعمل بالظبط. */
(function () {
  'use strict';

  var OPEN_CLASS = 'uiselect--open';
  var seq = 0;

  function labelOf(select) {
    var option = select.options[select.selectedIndex];
    return option ? String(option.textContent || '').trim() : '';
  }

  function build(select) {
    if (!select || select.dataset.uiSelect === 'on') return;
    select.dataset.uiSelect = 'on';
    seq += 1;

    var wrap = document.createElement('div');
    wrap.className = 'uiselect';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'uiselect__btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    var panel = document.createElement('ul');
    panel.className = 'uiselect__panel';
    panel.id = 'uiselect-panel-' + seq;
    panel.setAttribute('role', 'listbox');
    panel.hidden = true;
    btn.setAttribute('aria-controls', panel.id);

    var labelEl = document.createElement('span');
    labelEl.className = 'uiselect__label';
    var caret = document.createElement('span');
    caret.className = 'uiselect__caret';
    caret.setAttribute('aria-hidden', 'true');
    caret.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
    btn.appendChild(labelEl);
    btn.appendChild(caret);

    var items = [];
    Array.prototype.forEach.call(select.options, function (option, index) {
      var item = document.createElement('li');
      item.className = 'uiselect__opt';
      item.setAttribute('role', 'option');
      item.dataset.index = String(index);
      var text = document.createElement('span');
      text.className = 'uiselect__opt-text';
      text.textContent = String(option.textContent || '').trim();
      var tick = document.createElement('span');
      tick.className = 'uiselect__opt-tick';
      tick.setAttribute('aria-hidden', 'true');
      tick.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';
      item.appendChild(text);
      item.appendChild(tick);
      item.addEventListener('click', function () { choose(index); });
      panel.appendChild(item);
      items.push(item);
    });

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    wrap.appendChild(btn);
    wrap.appendChild(panel);
    select.classList.add('uiselect__native');
    select.setAttribute('tabindex', '-1');
    select.setAttribute('aria-hidden', 'true');

    var active = select.selectedIndex < 0 ? 0 : select.selectedIndex;

    function sync() {
      var value = labelOf(select);
      labelEl.textContent = value;
      btn.setAttribute('aria-label', (select.getAttribute('aria-label') || 'اختر') + ': ' + value);
      items.forEach(function (item, index) {
        var on = index === select.selectedIndex;
        item.setAttribute('aria-selected', on ? 'true' : 'false');
        item.classList.toggle('is-selected', on);
      });
      active = select.selectedIndex < 0 ? 0 : select.selectedIndex;
    }

    function highlight(index) {
      if (!items.length) return;
      active = Math.max(0, Math.min(items.length - 1, index));
      items.forEach(function (item, i) { item.classList.toggle('is-active', i === active); });
      var node = items[active];
      if (node && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' });
    }

    function open() {
      closeOthers(wrap);
      sync();
      panel.hidden = false;
      wrap.classList.add(OPEN_CLASS);
      btn.setAttribute('aria-expanded', 'true');
      highlight(select.selectedIndex < 0 ? 0 : select.selectedIndex);
      document.addEventListener('pointerdown', onOutside, true);
      document.addEventListener('keydown', onKey, true);
    }

    function close(focusBack) {
      if (panel.hidden) return;
      panel.hidden = true;
      wrap.classList.remove(OPEN_CLASS);
      btn.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('keydown', onKey, true);
      if (focusBack) btn.focus();
    }

    function choose(index) {
      if (index !== select.selectedIndex) {
        select.selectedIndex = index;
        sync();
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      close(true);
    }

    function onOutside(event) {
      if (!wrap.contains(event.target)) close(false);
    }

    function onKey(event) {
      if (event.key === 'Escape') { event.preventDefault(); close(true); return; }
      if (event.key === 'ArrowDown') { event.preventDefault(); highlight(active + 1); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); highlight(active - 1); return; }
      if (event.key === 'Home') { event.preventDefault(); highlight(0); return; }
      if (event.key === 'End') { event.preventDefault(); highlight(items.length - 1); return; }
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(active); return; }
      if (event.key === 'Tab') { close(false); }
    }

    btn.addEventListener('click', function () {
      if (panel.hidden) open(); else close(true);
    });
    btn.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open(); }
    });
    select.addEventListener('change', sync);
    // لو كود تاني غيّر القيمة برمجيًا (زي حالة الفلتر من الـURL)
    document.addEventListener('visibilitychange', sync);

    sync();
    wrap._uiselectSync = sync;
  }

  function closeOthers(except) {
    Array.prototype.forEach.call(document.querySelectorAll('.uiselect.' + OPEN_CLASS), function (wrap) {
      if (wrap === except) return;
      var btn = wrap.querySelector('.uiselect__btn');
      var panel = wrap.querySelector('.uiselect__panel');
      if (panel) panel.hidden = true;
      wrap.classList.remove(OPEN_CLASS);
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('select'), build);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
