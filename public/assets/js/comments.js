/* تعليقات الفصل — بتشتغل على /api/comments (نفس أصل الموقع، مفيش أي طلب لسيرفر تاني).
   كل النصوص اللي بتيجي من السيرفر بتترسم بـ textContent — مفيش innerHTML لكلام مستخدمين. */
(function () {
  'use strict';

  var API = '/api/comments';
  var NAME_KEY = 'abdonovel:comment-name';
  var DRAFT_KEY = 'abdonovel:comment-draft';
  var MAX_BODY = 800;
  var MAX_NAME = 24;
  var COOLDOWN = 15;
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  /* ---------- أدوات ---------- */

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function pad(value) { return value < 10 ? '0' + value : String(value); }

  function fmtDate(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    var time = pad(date.getHours()) + ':' + pad(date.getMinutes());
    var now = new Date();
    var startOf = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
    var days = Math.round((startOf(now) - startOf(date)) / 86400000);
    if (days === 0) return 'اليوم ' + time;
    if (days === 1) return 'أمس ' + time;
    if (days > 1 && days < 7) return 'قبل ' + days + ' أيام ' + time;
    return date.getDate() + ' ' + MONTHS[date.getMonth()] + ' ' + date.getFullYear() + ' · ' + time;
  }

  // عدّ التعليقات بكلام عربي سليم: تعليق واحد / تعليقين / 3 تعليقات / 11 تعليق
  function commentCount(n) {
    var count = Number(n) || 0;
    if (count === 1) return 'تعليق واحد';
    if (count === 2) return 'تعليقين';
    if (count <= 10) return count + ' تعليقات';
    return count + ' تعليق';
  }

  function readStore(key) {
    try { return window.localStorage.getItem(key) || ''; } catch (error) { return ''; }
  }

  function writeStore(key, value) {
    try {
      if (value) window.localStorage.setItem(key, value);
      else window.localStorage.removeItem(key);
    } catch (error) { /* التخزين مقفول: عادي */ }
  }

  // طلب واحد لـ/api — بيرجّع {ok, data} أو {ok:false, message}
  function api(path, options) {
    var config = options || {};
    var init = {
      method: config.method || 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    };
    if (config.body) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(config.body);
    }
    return fetch(path, init).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok || !data || data.ok === false) {
          return {
            ok: false,
            message: (data && data.message) || 'مش قادرين نكمّل الطلب دلوقتي. جرّب تاني.',
            status: response.status,
          };
        }
        return { ok: true, data: data };
      });
    }).catch(function () {
      return { ok: false, message: 'النت مش راضي يستقر. جرّب تاني.', status: 0 };
    });
  }

  /* ---------- عدّاد التعليقات على كروت الفصول ---------- */

  function loadCounts() {
    var holders = $$('[data-comment-count]');
    if (!holders.length) return;
    var novel = '';
    for (var i = 0; i < holders.length; i += 1) {
      var parts = String(holders[i].getAttribute('data-comment-count') || '').split(':');
      if (parts[0]) { novel = parts[0]; break; }
    }
    if (!novel) return;

    api(API + '/counts?novel=' + encodeURIComponent(novel)).then(function (result) {
      if (!result.ok) return;
      var counts = result.data.counts || {};
      holders.forEach(function (node) {
        var pair = String(node.getAttribute('data-comment-count') || '').split(':');
        var count = Number(counts[pair[1]] || 0);
        if (!count) { node.hidden = true; return; }
        node.textContent = commentCount(count);
        node.hidden = false;
      });
    });
  }

  /* ---------- صندوق التعليقات في صفحة الفصل ---------- */

  function initReader() {
    var box = $('[data-comments]');
    if (!box) return;

    var novel = document.body.getAttribute('data-slug') || '';
    var chapter = document.body.getAttribute('data-chapter') || '';
    if (!novel || !chapter) return;

    var form = $('[data-comment-form]', box);
    var nameInput = $('[data-comment-name]', box);
    var bodyInput = $('[data-comment-body]', box);
    var sendButton = $('[data-comment-send]', box);
    var hint = $('[data-comment-hint]', box);
    var left = $('[data-comment-left]', box);
    var state = $('[data-comments-state]', box);
    var list = $('[data-comments-list]', box);
    var countLabel = $('[data-comments-count]', box);
    var cooldownUntil = 0;
    var cooldownTimer = 0;

    var nameRow = $('[data-name-row]', box);
    var nameAs = $('[data-name-as]', box);
    var nameValue = $('[data-name-value]', box);
    var nameEdit = $('[data-name-edit]', box);

    // الاسم ثابت: بيتحفظ مرة واحدة على الجهاز، ولو الحساب مسجّل بناخده من الإيميل.
    function showNameState() {
      var current = (nameInput.value || '').trim();
      var known = current.length >= 2;
      if (nameRow) nameRow.hidden = known;
      if (nameAs) nameAs.hidden = !known;
      if (nameValue) nameValue.textContent = current;
    }

    nameInput.value = readStore(NAME_KEY);

    if (!nameInput.value && window.fetch) {
      (window.FoxMe ? window.FoxMe() : fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' }).then(function (response) { return response.ok ? response.json() : null; }))
        .then(function (data) {
          if (!data || !data.ok || !data.signedIn || nameInput.value) return;
          var fromMail = String(data.email || '').split('@')[0].trim();
          var fallback = String(data.name || '').trim();
          var picked = (fromMail || fallback || '').slice(0, MAX_NAME);
          if (picked.length >= 2) {
            nameInput.value = picked;
            writeStore(NAME_KEY, picked);
            showNameState();
          }
        })
        .catch(function () { /* مش مشكلة */ });
    }

    showNameState();

    if (nameEdit) {
      nameEdit.addEventListener('click', function () {
        if (nameRow) nameRow.hidden = false;
        if (nameAs) nameAs.hidden = true;
        nameInput.focus();
        nameInput.select();
      });
    }
    bodyInput.value = readStore(DRAFT_KEY);

    function setHint(text, kind) {
      hint.textContent = text || '';
      hint.className = 'cform__hint' + (kind ? ' cform__hint--' + kind : '');
    }

    function updateLeft() {
      var used = bodyInput.value.length;
      var rest = Math.max(0, MAX_BODY - used);
      left.textContent = String(rest);
      left.className = 'cform__left' + (rest <= 40 ? ' cform__left--low' : '');
    }

    var totalCount = 0;

    function updateCount(total) {
      totalCount = Number(total) || 0;
      if (!countLabel) return;
      if (!totalCount) { countLabel.textContent = ''; return; }
      countLabel.textContent = commentCount(totalCount);
    }

    function setBusy(busy) {
      sendButton.disabled = !!busy;
      sendButton.textContent = busy ? 'بنشر…' : 'انشر';
    }

    function startCooldown() {
      cooldownUntil = Date.now() + COOLDOWN * 1000;
      if (cooldownTimer) window.clearInterval(cooldownTimer);
      var tick = function () {
        var rest = Math.ceil((cooldownUntil - Date.now()) / 1000);
        if (rest > 0) {
          sendButton.disabled = true;
          sendButton.textContent = 'استنى ' + rest + ' ث';
          return;
        }
        window.clearInterval(cooldownTimer);
        cooldownTimer = 0;
        sendButton.disabled = false;
        sendButton.textContent = 'انشر';
      };
      tick();
      cooldownTimer = window.setInterval(tick, 500);
    }

    /* ----- رسم تعليق ----- */

    function commentNode(item) {
      var li = make('li', 'citem');
      li.setAttribute('data-id', String(item.id));

      var head = make('div', 'citem__head');
      head.appendChild(make('span', 'citem__name', item.name));
      var time = make('time', 'citem__time', fmtDate(item.created_at));
      time.setAttribute('datetime', String(item.created_at || ''));
      head.appendChild(time);
      li.appendChild(head);

      // النص: سطور زي ما كتبها صاحبها، من غير أي تفسير لوسوم
      var body = make('div', 'citem__body');
      String(item.body || '').split('\n').forEach(function (line) {
        body.appendChild(make('p', '', line));
      });
      li.appendChild(body);

      var foot = make('div', 'citem__foot');
      var reply = make('button', 'clink', 'رد');
      reply.type = 'button';
      reply.addEventListener('click', function () { openReply(li, item); });
      foot.appendChild(reply);

      var report = make('button', 'clink clink--muted', 'إبلاغ');
      report.type = 'button';
      report.addEventListener('click', function () {
        report.disabled = true;
        report.textContent = 'بنبلّغ…';
        api(API + '/report', { method: 'POST', body: { id: item.id } }).then(function (result) {
          if (result.ok) {
            report.textContent = 'بلّغت عنه';
            report.className = 'clink clink--done';
          } else {
            report.disabled = false;
            report.textContent = 'إبلاغ';
            setHint(result.message, 'error');
          }
        });
      });
      foot.appendChild(report);

      // تعليقي أنا: زرار حذف بتأكيد (ضغطة تانية)
      if (item.mine || item.can_delete) {
        var del = make('button', 'clink clink--danger', 'حذف');
        del.type = 'button';
        var armed = false;
        del.addEventListener('click', function () {
          if (!armed) {
            armed = true;
            del.textContent = 'متأكد؟ احذف';
            window.setTimeout(function () {
              if (!del.isConnected) return;
              armed = false;
              del.textContent = 'حذف';
            }, 4000);
            return;
          }
          del.disabled = true;
          api(API, { method: 'DELETE', body: { id: item.id } }).then(function (result) {
            if (result.ok) { load(); return; }
            del.disabled = false;
            del.textContent = 'حذف';
            armed = false;
            setHint(result.message || 'الحذف فشل.', 'error');
          });
        });
        foot.appendChild(del);
      }

      li.appendChild(foot);
      return li;
    }

    function repliesNode(item) {
      if (!item.replies || !item.replies.length) return null;
      var ul = make('ul', 'clist clist--replies');
      item.replies.forEach(function (reply) {
        var node = commentNode(reply);
        node.className = 'citem citem--reply';
        var replyFoot = $('.citem__foot', node);
        if (replyFoot) {
          var replyButton = $('.clink', replyFoot);
          if (replyButton) replyButton.parentNode.removeChild(replyButton);
        }
        ul.appendChild(node);
      });
      return ul;
    }

    function renderList(items) {
      list.textContent = '';
      if (!items.length) {
        list.hidden = true;
        state.hidden = false;
        state.textContent = 'لسه مفيش تعليقات على الفصل ده. اكتب أول واحد.';
        updateCount(0);
        return;
      }
      items.forEach(function (item) {
        var node = commentNode(item);
        var replies = repliesNode(item);
        if (replies) node.appendChild(replies);
        list.appendChild(node);
      });
      state.hidden = true;
      list.hidden = false;
      var total = items.reduce(function (sum, item) {
        return sum + 1 + ((item.replies && item.replies.length) || 0);
      }, 0);
      updateCount(total);
    }

    function load() {
      state.hidden = false;
      state.textContent = 'بنجيب التعليقات…';
      api(API + '?novel=' + encodeURIComponent(novel) + '&chapter=' + encodeURIComponent(chapter))
        .then(function (result) {
          if (!result.ok) {
            state.textContent = result.message;
            var retry = make('button', 'btn btn--ghost btn--sm', 'جرّب تاني');
            retry.type = 'button';
            retry.addEventListener('click', load);
            state.appendChild(document.createTextNode(' '));
            state.appendChild(retry);
            return;
          }
          renderList(result.data.comments || []);
        });
    }

    /* ----- الرد على تعليق ----- */

    function openReply(li, item) {
      var existing = $('.cform--reply', li);
      if (existing) {
        existing.hidden = !existing.hidden;
        if (!existing.hidden) $('textarea', existing).focus();
        return;
      }

      var wrap = make('form', 'cform cform--reply');
      var label = make('p', 'cform__replyto', 'بترد على ' + item.name);
      wrap.appendChild(label);

      var textarea = make('textarea', 'cform__body');
      textarea.rows = 3;
      textarea.maxLength = MAX_BODY;
      textarea.placeholder = 'ردّك على ' + item.name + '…';
      textarea.setAttribute('aria-label', 'ردّك على ' + item.name);
      wrap.appendChild(textarea);

      var row = make('div', 'cform__foot');
      var note = make('span', 'cform__hint');
      note.setAttribute('role', 'status');
      note.setAttribute('aria-live', 'polite');
      var cancel = make('button', 'clink', 'إلغاء');
      cancel.type = 'button';
      var send = make('button', 'btn btn--primary btn--sm', 'انشر الرد');
      send.type = 'submit';
      row.appendChild(note);
      row.appendChild(cancel);
      row.appendChild(send);
      wrap.appendChild(row);
      li.appendChild(wrap);
      textarea.focus();

      cancel.addEventListener('click', function () { li.removeChild(wrap); });

      wrap.addEventListener('submit', function (event) {
        event.preventDefault();
        var text = textarea.value.trim();
        if (text.length < 2) { note.textContent = 'اكتب رد أطول من كده.'; return; }
        var name = (nameInput.value || readStore(NAME_KEY)).trim();
        if (name.length < 2) {
          note.textContent = 'اكتب اسمك فوق الأول.';
          nameInput.focus();
          return;
        }
        send.disabled = true;
        send.textContent = 'بنشر…';
        api(API, { method: 'POST', body: { novel: novel, chapter: chapter, name: name, body: text, parent_id: item.id } })
          .then(function (result) {
            if (!result.ok) {
              send.disabled = false;
              send.textContent = 'انشر الرد';
              note.textContent = result.message;
              return;
            }
            writeStore(NAME_KEY, name);
          showNameState();
            showNameState();
            var reply = result.data.comment;
            var listNode = $('.clist--replies', li);
            if (!listNode) {
              listNode = make('ul', 'clist clist--replies');
              li.insertBefore(listNode, wrap);
            }
            var node = commentNode(reply);
            node.className = 'citem citem--reply';
            var foot = $('.citem__foot', node);
            if (foot) {
              var replyButton = $('.clink', foot);
              if (replyButton) foot.removeChild(replyButton);
            }
            listNode.appendChild(node);
            li.removeChild(wrap);
            setHint('اتنشر ردك.', 'ok');
            updateCount(totalCount + 1);
          });
      });
    }

    /* ----- نشر تعليق جديد ----- */

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (Date.now() < cooldownUntil) return;

      var name = nameInput.value.trim();
      var text = bodyInput.value.trim();
      if (name.length < 2) { setHint('اكتب اسم مستعار (حرفين على الأقل).', 'error'); nameInput.focus(); return; }
      if (name.length > MAX_NAME) { setHint('الاسم أطول من ' + MAX_NAME + ' حرف.', 'error'); nameInput.focus(); return; }
      if (text.length < 2) { setHint('اكتب تعليق أطول من كده.', 'error'); bodyInput.focus(); return; }

      setBusy(true);
      setHint('');
      api(API, { method: 'POST', body: { novel: novel, chapter: chapter, name: name, body: text } })
        .then(function (result) {
          setBusy(false);
          if (!result.ok) {
            setHint(result.message, 'error');
            if (result.status === 429) startCooldown();
            return;
          }
          writeStore(NAME_KEY, name);
          showNameState();
          writeStore(DRAFT_KEY, '');
          bodyInput.value = '';
          updateLeft();
          setHint('اتنشر تعليقك.', 'ok');
          var comment = result.data.comment;
          if (list.hidden) { list.hidden = false; state.hidden = true; }
          list.insertBefore(commentNode(comment), list.firstChild);
          var total = $$('.citem', list).length;
          updateCount(total);
          startCooldown();
        });
    });

    bodyInput.addEventListener('input', function () {
      updateLeft();
      writeStore(DRAFT_KEY, bodyInput.value);
    });
    nameInput.addEventListener('change', function () {
      if (nameInput.value.trim().length >= 2) { writeStore(NAME_KEY, nameInput.value.trim()); showNameState(); }
    });

    updateLeft();
    load();
  }

  /* ---------- التشغيل ---------- */

  function start() {
    loadCounts();
    initReader();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
