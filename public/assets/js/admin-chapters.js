/* صفحة الإشراف — الفصول: قايمة + معاينة + تعديل + إضافة + شيل من الفهرس.
   الحذف مش حذف: «شيل من الفهرس» بيشيل الفصل من data/novels.json وملفه بيفضل في الريبو. */
(function () {
  'use strict';

  var novelSelect = document.getElementById('ch-novel');
  var list = document.getElementById('ch-list');
  var state = document.getElementById('ch-state');
  var empty = document.getElementById('ch-empty');
  var count = document.getElementById('ch-count');
  var form = document.getElementById('ch-form');
  var numInput = document.getElementById('ch-num');
  var titleInput = document.getElementById('ch-title');
  var bodyInput = document.getElementById('ch-body');
  var previewBox = document.getElementById('ch-preview-box');
  var newBtn = document.getElementById('ch-new');
  var saveBtn = document.getElementById('ch-save');
  var hideBtn = document.getElementById('ch-hide');
  var cancelBtn = document.getElementById('ch-cancel');
  var previewBtn = document.getElementById('ch-preview');
  if (!list || !state) return;

  var chapters = [];
  var writable = false;
  var mode = 'edit';
  var protectedMax = 302;

  function setState(text, isError) {
    state.textContent = text || '';
    state.classList.toggle('is-error', Boolean(isError));
  }

  function setEmpty(text) {
    if (!empty) return;
    empty.textContent = text || '';
    empty.hidden = !text;
  }

  function slug() { return novelSelect ? novelSelect.value : ''; }

  function item(chapter) {
    var li = document.createElement('li');
    li.className = 'admin__item admin__item--row';
    var head = document.createElement('div');
    head.className = 'admin__row';
    var num = document.createElement('strong');
    num.textContent = '#' + chapter.number;
    head.appendChild(num);
    var title = document.createElement('span');
    title.textContent = chapter.title;
    head.appendChild(title);
    if (chapter.protected) {
      var chip = document.createElement('span');
      chip.className = 'admin__chip admin__chip--warn';
      chip.textContent = 'محمي';
      head.appendChild(chip);
    }
    li.appendChild(head);
    var actions = document.createElement('div');
    actions.className = 'admin__actions';
    var edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'admin__btn';
    edit.textContent = 'فتح';
    edit.disabled = !writable;
    edit.addEventListener('click', function () { openChapter(chapter.number); });
    actions.appendChild(edit);
    li.appendChild(actions);
    return li;
  }

  function paint() {
    list.textContent = '';
    if (!chapters.length) {
      setEmpty('مفيش فصول في الفهرس');
      return;
    }
    setEmpty('');
    chapters.forEach(function (chapter) { list.appendChild(item(chapter)); });
    if (count) count.textContent = chapters.length + ' فصل';
  }

  function loadList() {
    if (!slug()) return;
    setState('بيحمّل…');
    setEmpty('');
    fetch('/api/admin/chapters?slug=' + encodeURIComponent(slug()), { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
      .then(function (data) {
        if (!data || !data.ok) {
          setState((data && data.message) || 'مش قادرين نجيب الفصول.', true);
          return;
        }
        writable = Boolean(data.writable);
        protectedMax = Number(data.protectedMax || 302);
        chapters = data.chapters || [];
        setState(writable ? '' : 'الكتابة متوقفة: السر مش مسجل', !writable);
        paint();
        if (form) form.hidden = true;
      })
      .catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
  }

  function showPreview() {
    if (!previewBox) return;
    previewBox.textContent = '';
    var text = bodyInput ? bodyInput.value : '';
    text.split(/\n{2,}/).forEach(function (part) {
      var value = part.trim();
      if (!value) return;
      var p = document.createElement('p');
      p.textContent = value;
      previewBox.appendChild(p);
    });
    previewBox.hidden = false;
  }

  function openChapter(num) {
    if (!form) return;
    mode = 'edit';
    setState('بيحمّل…');
    fetch('/api/admin/chapter?slug=' + encodeURIComponent(slug()) + '&num=' + num, { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
      .then(function (data) {
        if (!data || !data.ok) {
          setState((data && data.message) || 'مش قادرين نقرا الفصل.', true);
          return;
        }
        numInput.value = num;
        numInput.disabled = true;
        titleInput.value = data.chapter.title || '';
        bodyInput.value = (data.chapter.paragraphs || []).join('\n\n');
        if (previewBox) previewBox.hidden = true;
        if (hideBtn) hideBtn.hidden = false;
        form.hidden = false;
        setState(data.protected ? 'فصل محمي — أي حفظ محتاج تأكيد' : '');
        form.scrollIntoView({ block: 'nearest' });
      })
      .catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
  }

  function openNew() {
    if (!form) return;
    mode = 'add';
    numInput.disabled = false;
    numInput.value = chapters.length ? Number(chapters[chapters.length - 1].number) + 1 : 1;
    titleInput.value = '';
    bodyInput.value = '';
    if (previewBox) previewBox.hidden = true;
    if (hideBtn) hideBtn.hidden = true;
    form.hidden = false;
    setState('');
    form.scrollIntoView({ block: 'nearest' });
  }

  function send(payload) {
    return fetch('/api/admin/chapters', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
    }).then(function (response) { return response.json().catch(function () { return { ok: false }; }); });
  }

  function busy(on) {
    if (!saveBtn) return;
    saveBtn.disabled = on;
    saveBtn.classList.toggle('is-busy', on);
  }

  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var num = Number(numInput.value);
      var payload = {
        action: mode === 'add' ? 'add' : 'save',
        slug: slug(),
        num: num,
        title: titleInput.value,
        paragraphs: bodyInput.value.split(/\n{2,}/).map(function (part) { return part.trim(); }).filter(Boolean),
      };
      if (num <= protectedMax) {
        var ok = window.confirm('الفصل ' + num + ' محمي (≤ ' + protectedMax + '). تأكيد التعديل؟');
        if (!ok) return;
        payload.confirm = true;
      }
      busy(true);
      setState('بيتحفظ…');
      send(payload).then(function (data) {
        busy(false);
        if (!data || !data.ok) {
          setState((data && data.message) || 'الحفظ فشل.', true);
          return;
        }
        setState(data.message || 'اتحفظ');
        form.hidden = true;
        loadList();
      }).catch(function () { busy(false); setState('مش قادرين نوصل للسيرفر.', true); });
    });
  }

  if (hideBtn) {
    hideBtn.addEventListener('click', function () {
      var num = Number(numInput.value);
      var question = num <= protectedMax
        ? 'الفصل ' + num + ' محمي (≤ ' + protectedMax + '). متأكد إنك عايز تشيله من الفهرس؟ الملف هيفضل في الريبو.'
        : 'تشيل الفصل ' + num + ' من الفهرس؟ الملف هيفضل في الريبو.';
      if (!window.confirm(question)) return;
      setState('بيتشال…');
      send({ action: 'hide', slug: slug(), num: num, confirm: num <= protectedMax }).then(function (data) {
        if (!data || !data.ok) {
          setState((data && data.message) || 'الحذف فشل.', true);
          return;
        }
        setState(data.message || 'اتشال من الفهرس');
        form.hidden = true;
        loadList();
      }).catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
    });
  }

  if (previewBtn) previewBtn.addEventListener('click', showPreview);
  if (newBtn) newBtn.addEventListener('click', openNew);
  if (cancelBtn) cancelBtn.addEventListener('click', function () { if (form) form.hidden = true; setState(''); });
  if (novelSelect) novelSelect.addEventListener('change', loadList);

  fetch('/assets/admin-content.json', { headers: { accept: 'application/json' } })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (content) {
      var list = (content && content.list) || [];
      if (!novelSelect) return;
      novelSelect.textContent = '';
      list.forEach(function (novel) {
        var option = document.createElement('option');
        option.value = novel.slug;
        option.textContent = novel.title;
        novelSelect.appendChild(option);
      });
      loadList();
    })
    .catch(function () { setState('مش قادرين نجيب الروايات.', true); });
})();
