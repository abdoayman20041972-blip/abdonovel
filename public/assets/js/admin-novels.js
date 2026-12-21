/* صفحة الإشراف — الروايات: قايمة من ملف البناء + تعديل على فرع admin/edits. */
(function () {
  'use strict';

  var list = document.getElementById('novels-list');
  var state = document.getElementById('novels-state');
  var empty = document.getElementById('novels-empty');
  var form = document.getElementById('novel-form');
  var slugInput = document.getElementById('novel-slug');
  var titleInput = document.getElementById('novel-title');
  var statusInput = document.getElementById('novel-status');
  var synopsisInput = document.getElementById('novel-synopsis');
  var saveBtn = document.getElementById('novel-save');
  var cancelBtn = document.getElementById('novel-cancel');
  if (!list || !state) return;

  var novels = [];
  var writable = false;

  function setState(text, isError) {
    state.textContent = text || '';
    state.classList.toggle('is-error', Boolean(isError));
  }

  function setEmpty(text) {
    if (!empty) return;
    empty.textContent = text || '';
    empty.hidden = !text;
  }

  function row(novel) {
    var li = document.createElement('li');
    li.className = 'admin__item admin__item--row';

    var head = document.createElement('div');
    head.className = 'admin__row';
    var title = document.createElement('strong');
    title.textContent = novel.title || novel.slug;
    head.appendChild(title);
    var status = document.createElement('span');
    status.className = 'admin__chip';
    status.textContent = novel.status || '';
    head.appendChild(status);
    li.appendChild(head);

    var meta = document.createElement('p');
    meta.className = 'admin__meta';
    [novel.slug, novel.chapters + ' فصل', novel.updated].forEach(function (value) {
      if (!value) return;
      var span = document.createElement('span');
      span.textContent = value;
      meta.appendChild(span);
    });
    li.appendChild(meta);

    var actions = document.createElement('div');
    actions.className = 'admin__actions';
    var edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'admin__btn';
    edit.textContent = 'تعديل';
    edit.disabled = !writable;
    edit.addEventListener('click', function () { openForm(novel); });
    actions.appendChild(edit);
    li.appendChild(actions);

    return li;
  }

  function paint() {
    list.textContent = '';
    if (!novels.length) {
      setEmpty('مفيش روايات');
      return;
    }
    setEmpty('');
    novels.forEach(function (novel) { list.appendChild(row(novel)); });
  }

  function openForm(novel) {
    if (!form) return;
    slugInput.value = novel.slug;
    titleInput.value = novel.title || '';
    statusInput.value = novel.status === 'مكتملة' ? 'مكتملة' : 'مستمرة';
    synopsisInput.value = novel.synopsis || '';
    form.hidden = false;
    form.scrollIntoView({ block: 'nearest' });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', function () {
      if (form) form.hidden = true;
      setState('');
    });
  }

  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!writable) return;
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.classList.add('is-busy');
      }
      setState('بيتحفظ…');
      fetch('/api/admin/novels', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          slug: slugInput.value,
          title: titleInput.value,
          status: statusInput.value,
          synopsis: synopsisInput.value,
        }),
      }).then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
        .then(function (data) {
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.classList.remove('is-busy');
          }
          if (!data || !data.ok) {
            setState((data && data.message) || 'الحفظ فشل.', true);
            return;
          }
          for (var i = 0; i < novels.length; i += 1) {
            if (novels[i].slug === slugInput.value) {
              novels[i].title = titleInput.value;
              novels[i].status = statusInput.value;
              novels[i].synopsis = synopsisInput.value;
            }
          }
          form.hidden = true;
          paint();
          setState(data.message || 'اتحفظ');
        })
        .catch(function () {
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.classList.remove('is-busy');
          }
          setState('مش قادرين نوصل للسيرفر.', true);
        });
    });
  }

  fetch('/api/admin/novels', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    .then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
    .then(function (data) {
      writable = Boolean(data && data.ok && data.writable);
      return fetch('/assets/admin-content.json', { headers: { accept: 'application/json' } })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (content) {
          novels = (content && content.list) || [];
          paint();
          if (!writable) setState((data && data.message) || 'الكتابة متوقفة: السر مش مسجل', true);
          else setState('');
        });
    })
    .catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
})();
