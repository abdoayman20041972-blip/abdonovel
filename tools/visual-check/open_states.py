#!/usr/bin/env python3
"""مقارنة الحالات المفتوحة (دراور/بحث/لوحة القارئ/الشيت/التعليقات) بين نسختين من dist.

الاستخدام: python3 tools/visual-check/open_states.py <base-dist> <new-dist> [OFF]
بيقدّم النسختين على 4173+OFF و4174+OFF، بيفتح كل حالة على 320 و390 في الوضع الفاتح والداكن،
وبيقارن computed style + bounding rect لكل عنصر. صفر فروق = الحالة متطابقة.
"""
import functools
import http.server
import json
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

BASE, NEW = sys.argv[1], sys.argv[2]
OFF = int(sys.argv[3]) if len(sys.argv) > 3 else 0


def serve(root, port):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
    class Q(socketserver.ThreadingTCPServer):
        allow_reuse_address = True
        daemon_threads = True
    srv = Q(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


COMMENTS = {"ok": True, "data": {"comments": [
    {"id": 1, "name": "سارة", "created_at": "2026-12-18T20:10:00Z", "body": "فصل جامد جدًا\nمستني اللي بعده",
     "mine": False, "can_delete": False, "replies": [
         {"id": 2, "name": "عبده", "created_at": "2026-12-18T21:00:00Z", "body": "شكرًا!", "mine": True, "can_delete": True}]},
    {"id": 3, "name": "كريم", "created_at": "2026-12-19T09:30:00Z", "body": "توقعي إن البطل هيرجع تاني", "mine": False, "can_delete": False, "replies": []},
], "counts": {"1": 2, "3": 0}}}

ME = {"ok": True, "data": {"user": {"name": "عبده", "email": "abdo@example.com", "role": "admin"}}}

SNAP = """() => {
  const props = ['color','background-color','background-image','border-top-width','border-top-color','border-radius',
    'font-size','font-family','font-weight','line-height','letter-spacing','text-align','display','position',
    'padding-top','padding-left','opacity','transform','box-shadow','z-index','flex-direction','grid-template-columns',
    'visibility','overflow-x','overflow-y','gap','top','left','right','bottom','max-height','height','width'];
  const out = [];
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    let s = '';
    for (const p of props) s += cs.getPropertyValue(p) + '|';
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo);
      s += pseudo + ':' + ps.getPropertyValue('content') + '|' + ps.getPropertyValue('display') + '|' +
           ps.getPropertyValue('background-color') + '|' + ps.getPropertyValue('transform') + '|';
    }
    let path = el.tagName, n = el;
    while (n && n !== document.body && n.parentNode) {
      path += '>' + n.tagName + ':' + Array.prototype.indexOf.call(n.parentNode.children, n);
      n = n.parentNode;
    }
    const r = el.getBoundingClientRect();
    s += '@' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + ',' + Math.round(r.height);
    out.push([path, s]);
  }
  return out;
}"""

READER = '/novel/cleaver-of-sin/1292/'
LIB = '/'


def open_state(pg, state):
    if state == 'drawer':
        # نفس اللي openDrawer() في drawer.js بيعمله (مفيش زرار data-drawer-open في الـHTML)
        pg.evaluate("""
            const d = document.getElementById('drawer'), b = document.getElementById('drawer-backdrop');
            if (d) d.hidden = false; if (b) b.hidden = false;
            document.body.classList.add('search-open');
        """)
    elif state == 'search':
        pg.evaluate("document.querySelector('[data-search-open]')?.click()")
        pg.wait_for_timeout(200)
        inp = pg.query_selector('#search input, .searchdrawer input, [data-search-input]')
        if inp:
            inp.type('روا', delay=20)
    elif state == 'sheet':
        pg.evaluate("document.querySelector('[data-sheet-open]')?.click()")
    elif state == 'panel':
        pg.evaluate("document.querySelector('[data-sheet-open]')?.click()")
        pg.wait_for_timeout(300)
        pg.evaluate("document.getElementById('sheet-settings')?.click()")
    elif state == 'comments':
        pg.evaluate("document.getElementById('comments')?.scrollIntoView()")
        try:
            pg.wait_for_selector('[data-comments-list] li', timeout=4000)
        except Exception:
            pass
    pg.wait_for_timeout(450)


CASES = [('drawer', LIB), ('search', LIB), ('sheet', READER), ('panel', READER), ('comments', READER)]
if len(sys.argv) > 4:
    want = set(sys.argv[4].split(','))
    CASES = [c for c in CASES if c[0] in want]
SIZES = [320, 390]
THEMES = ['wood', 'dark']

a = serve(BASE, 4173 + OFF)
b = serve(NEW, 4174 + OFF)
diffs = []
total = 0
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--hide-scrollbars'])
    ctx = br.new_context(viewport={'width': 390, 'height': 844})
    pg = ctx.new_page()
    for state, page in CASES:
        for w in SIZES:
            for th in THEMES:
                snaps = []
                print('…', state, w, th, file=sys.stderr, flush=True)
                for port in (4173 + OFF, 4174 + OFF):
                    pg.unroute('**/api/**')
                    pg.route('**/api/comments**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(COMMENTS)))
                    pg.route('**/api/me', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(ME)))
                    pg.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{"ok":true,"data":{}}'))
                    pg.set_viewport_size({'width': w, 'height': 900})
                    pg.add_init_script("try{localStorage.setItem('abdonovel.theme','%s');}catch(e){}" % th)
                    pg.goto('http://127.0.0.1:%d%s' % (port, page), wait_until='load')
                    pg.evaluate("document.documentElement.dataset.theme='%s'" % th)
                    try:
                        pg.wait_for_function("document.fonts && document.fonts.status==='loaded'", timeout=4000)
                    except Exception:
                        pass
                    pg.wait_for_timeout(150)
                    pg.add_style_tag(content="*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important}")
                    try:
                        open_state(pg, state)
                    except Exception as exc:
                        diffs.append((state, w, th, 'تعذّر فتح الحالة: %s' % exc))
                        snaps = None
                        break
                    snaps.append(pg.evaluate(SNAP))
                if not snaps:
                    continue
                total += 1
                A, B = snaps
                if len(A) != len(B):
                    diffs.append((state, w, th, 'عدد العناصر %d ≠ %d' % (len(A), len(B))))
                    continue
                bad = [x[0] for x, y in zip(A, B) if x[1] != y[1]]
                if bad:
                    diffs.append((state, w, th, '%d عنصر مختلف، أولهم: %s' % (len(bad), bad[0][:80])))
    br.close()
a.shutdown()
b.shutdown()
print(json.dumps({'cases': total, 'diffs': len(diffs)}, ensure_ascii=False))
for d in diffs[:20]:
    print(d)
