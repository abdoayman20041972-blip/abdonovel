#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""فحص تسريب مصطلحات المسارد بين روايات الريبو.

بيجمع المصطلحات العربية من مسارد كل رواية:
  - data/novels/<slug>/glossary.json   (حقل ar)
  - translation-guides/<slug>/glossary.md  (خلايا الجداول العربية)
  - translation-guides/<slug>/characters.md (أسماء الشخصيات في الجداول)
وبعدين بيمسح كل فصول الروايات التانية وبيطلّع المواضع اللي المصطلح ظهر فيها.

الهدف: نلاقي مصطلح رواية ظاهر في رواية تانية (زي «الجان» من جمرات في درب).

الاستخدام:
  python3 tools/check-glossary-leak.py                       # التقرير على الشاشة
  python3 tools/check-glossary-leak.py --md /tmp/leaks.md --json /tmp/leaks.json
  python3 tools/check-glossary-leak.py --novel extras-path   # رواية واحدة بس كمصدر
  python3 tools/check-glossary-leak.py --min-count 2         # تجاهل المواضع المفردة

الضجيج بيتقلل بطريقتين:
  1) أي كلمة عادية في القاموس العربي (hunspell ar.dic) أو متكررة في الريبو
     أكتر من --generic-freq مرة بتتحسب «عامة»، والمصطلح اللي كل كلماته عامة
     بيتشال (زي «السيف»، «الملك»، «الأكاديمية»).
  2) المصطلح اللي ظهر في 3 روايات تانية أو أكتر بيتحط في قسم «مشترك محتمل»
     مش في قسم «تسريب مشتبه».

النتيجة: عدد المصطلحات المفحوصة، عدد المواضع المشتبهة، وجدول بكل موضع.

⚠️ حدود الأداة (اقرأها قبل ما تحسب النتيجة ضمانة):
  - الفحص مبني على المسارد المتاحة في الريبو بس. أي رواية ملهاش مسرد
    (`translation-guides/<slug>/glossary.md` أو `data/novels/<slug>/glossary.json`)
    مش مغطّاة كمصدر مصطلحات، واللي بيحصل إنها بتتفحص كهدف بس.
  - يعني «صفر تسريب» معناها «مفيش تسريب من المسارد الموجودة»، مش ضمانة
    إن مفيش تسريب في الرواية كلها. الحالة اللي الأداة دي اتعملت بسببها
    («الجان» من جمرات في درب) كانت مستحيلة الاكتشاف بالطريقة دي،
    لأن جمرات نفسها ملهاش مسرد وقت الفحص.
  - وضع `--auto` بيغطي الفجوة جزئيًا (بصمة آلية لكل رواية) بس نتيجته فيها
    ضجيج ومحتاجة عين بشر، ومش بديل عن مسرد حقيقي.
"""
import argparse
import collections
import json
import os
import re
import sys
import urllib.request

AR = '\u0621-\u064A'
DIACRITICS = re.compile(r'[\u064B-\u0652\u0670\u0640]')
WORD = re.compile(r'[%s]+' % AR)
DICT_URL = 'https://raw.githubusercontent.com/LibreOffice/dictionaries/master/ar/ar.dic'

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOVELS = os.path.join(ROOT, 'data', 'novels')
GUIDES = os.path.join(ROOT, 'translation-guides')

PARTICLES = 'وفبكل'
SUFFIXES = ['', 'ه', 'ها', 'هم', 'هما', 'هن', 'كم', 'ك', 'نا', 'ني', 'ون', 'ين',
            'ات', 'وا', 'ت', 'ي', 'ان', 'تين', 'تان']


def norm(s):
    s = DIACRITICS.sub('', s)
    for a, b in (('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'), ('ى', 'ي'), ('ة', 'ه')):
        s = s.replace(a, b)
    return s


def norm_map(raw):
    out, idx = [], []
    for i, ch in enumerate(raw):
        if DIACRITICS.match(ch):
            continue
        n = norm(ch)
        out.append(n)
        idx.extend([i] * len(n))
    return ''.join(out), idx


def load_dictionary(path):
    if not os.path.exists(path):
        sys.stderr.write('بنزّل القاموس العربي من LibreOffice ...\n')
        urllib.request.urlretrieve(DICT_URL, path)
    words = set()
    with open(path, encoding='utf-8', errors='replace') as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            w = line.split('/')[0].split('\t')[0].strip()
            if w:
                words.add(norm(w))
    return words


DICT_CACHE = {}
_P = ('', 'و', 'ف', 'ب', 'ك', 'ل', 'س')
PRE = tuple(sorted({a + b for a in _P for b in ('', 'ال', 'ب', 'ك', 'ل', 'س', 'ت')}
                   | {''}))
SUF = ('', 'ه', 'ها', 'هم', 'هما', 'هن', 'كم', 'ك', 'نا', 'ني', 'ون', 'ين', 'ات',
       'وا', 'ت', 'ي', 'ان', 'تين', 'تان', 'ا', 'ن', 'ته', 'تها')


def in_dict(tok, dictionary):
    """الكلمة أو أصلها المعقول (بعد شيل حروف الجر/الضمائر واللواحق) في القاموس؟"""
    if tok in DICT_CACHE:
        return DICT_CACHE[tok]
    ok = False
    for p in PRE:
        if not tok.startswith(p):
            continue
        c = tok[len(p):]
        if not c:
            continue
        for suf in SUF:
            if suf and not c.endswith(suf):
                continue
            st = c[:-len(suf)] if suf else c
            if len(st) < 2:
                continue
            if (st in dictionary or st + 'ه' in dictionary or st + 'ت' in dictionary
                    or st + 'ء' in dictionary or 'ال' + st in dictionary
                    or (st.endswith('ت') and st[:-1] + 'ه' in dictionary)
                    or (st.endswith('ي') and st[:-1] + 'ه' in dictionary)):
                ok = True
                break
        if ok:
            break
    DICT_CACHE[tok] = ok
    return ok


def arabic_cell(cell):
    c = cell.strip().strip('`*').strip()
    if not c or len(c) < 3 or len(c) > 45:
        return None
    if any(ch in c for ch in ':،.()«»؛!?؟[]'):
        return None
    if not WORD.search(c):
        return None
    letters = [ch for ch in c if WORD.match(ch) or ch.isspace()]
    if len(letters) < len(c) * 0.9:
        return None
    if len(c.split()) > 4:
        return None
    return c


def md_terms(path):
    terms = set()
    if not os.path.exists(path):
        return terms
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            if not line.lstrip().startswith('|'):
                continue
            cells = [c.strip() for c in line.strip().strip('|').split('|')]
            if all(set(c) <= set('-: ') for c in cells if c):
                continue
            for cell in cells:
                t = arabic_cell(cell)
                if t:
                    terms.add(t)
    return terms


def load_terms(slugs):
    out = collections.defaultdict(dict)
    for slug in slugs:
        gj = os.path.join(NOVELS, slug, 'glossary.json')
        if os.path.exists(gj):
            try:
                data = json.load(open(gj, encoding='utf-8'))
            except Exception:
                data = {}
            for item in data.get('terms', []):
                ar = (item.get('ar') or '').strip()
                for part in re.split(r'\s*/\s*', ar):
                    t = arabic_cell(part)
                    if t:
                        out[slug][t] = 'glossary.json'
        for name in ('glossary.md', 'characters.md'):
            for t in md_terms(os.path.join(GUIDES, slug, name)):
                out[slug].setdefault(t, name)
    return out


# كاش صغير لآخر فصل اتقري (واحد بس) — النص الخام وخريطة الإزاحة بيتقروا وقت الحاجة
_RAW_CACHE = {'key': None, 'raw': None, 'idx': None}


def chapter_raw(path, ntext):
    """النص الخام وخريطة الإزاحة لفصل واحد — بيتقروا من الملف وقت الطلب.

    الذاكرة قبل كده كانت بتحمل raw و idx لكل فصل في كل رواية (idx فيه عنصر لكل
    حرف!) فالتشغيل على الريبو كله كان بيتقتل بـOOM. دلوقتي بنحتفظ بالـntext
    والفهرس بس، والاتنين دول بيتقروا لفصل واحد وقت ما نحتاج مقتطف.
    """
    if _RAW_CACHE['key'] == (path, id(ntext)):
        return _RAW_CACHE['raw'], _RAW_CACHE['idx']
    data = json.load(open(path, encoding='utf-8'))
    paras = data.get('paragraphs') or []
    parts = []
    for p in paras:
        parts.append(p if isinstance(p, str) else ' '.join(p.get('panel') or []))
    raw = '\n\n'.join(parts)
    _ntext, idx = norm_map(raw)
    _RAW_CACHE.update({'key': (path, id(ntext)), 'raw': raw, 'idx': idx})
    return raw, idx


def load_novel(slug):
    """ترجع (chapters, index)
    chapters: list of (num, path, ntext, None) — raw/idx بيتقروا وقت الحاجة
    index: token -> [(chapter_position, char_offset), ...]
    """
    d = os.path.join(NOVELS, slug)
    files = sorted((f for f in os.listdir(d) if re.fullmatch(r'ch-\d+\.json', f)),
                   key=lambda f: int(re.search(r'\d+', f).group()))
    chapters, index = [], collections.defaultdict(list)
    for ci, f in enumerate(files):
        path = os.path.join(d, f)
        data = json.load(open(path, encoding='utf-8'))
        paras = data.get('paragraphs') or []
        parts = []
        for p in paras:
            parts.append(p if isinstance(p, str) else ' '.join(p.get('panel') or []))
        raw = '\n\n'.join(parts)
        ntext, _idx = norm_map(raw)
        chapters.append((int(re.search(r'\d+', f).group()), path, ntext, None))
        for m in WORD.finditer(ntext):
            index[m.group()].append((ci, m.start()))
    return chapters, index


def variants(tok):
    vs = {tok}
    for p in PARTICLES:
        vs.add(p + tok)
        vs.add(p + 'ال' + tok)
    vs.add('ال' + tok)
    return vs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--novel', action='append', help='رواية مصدر واحدة (يتكرر)')
    ap.add_argument('--min-count', type=int, default=1)
    ap.add_argument('--generic-freq', type=int, default=200)
    ap.add_argument('--dict', default=os.path.join('/tmp', 'ar.dic'))
    ap.add_argument('--md')
    ap.add_argument('--json')
    ap.add_argument('--max-examples', type=int, default=3)
    ap.add_argument('--max-spread', type=int, default=4,
                    help='كلمة ظاهرة في العدد ده من الروايات أو أكتر = عامة')
    ap.add_argument('--auto', action='store_true',
                    help='كمان امسح مصطلحات مشتقة آليًا من كل رواية (كلمات مش في القاموس '
                         'وغالبة على رواية واحدة) — بيغطي الروايات اللي ملهاش مسرد')
    ap.add_argument('--auto-min', type=int, default=5,
                    help='أقل عدد مواضع في الرواية الأصلية عشان الكلمة تتحسب بصمة')
    ap.add_argument('--auto-ratio', type=float, default=3.0,
                    help='لازم الأصل يكون أكتر من التاني بالمرة دي على الأقل')
    args = ap.parse_args()

    dictionary = load_dictionary(args.dict)
    slugs = sorted(d for d in os.listdir(NOVELS) if os.path.isdir(os.path.join(NOVELS, d)))
    terms_by_novel = load_terms(slugs)
    sources = args.novel or slugs

    # ترددات الكلمات في الريبو كله + انتشارها بين الروايات
    freq = collections.Counter()
    spread = collections.defaultdict(set)
    loaded = {}
    for slug in slugs:
        chapters, index = load_novel(slug)
        loaded[slug] = (chapters, index)
        for tok in index:
            freq[tok] += len(index[tok])
            spread[tok].add(slug)
    sys.stderr.write('روايات: %d · فصول: %d · كلمات مختلفة: %d · قاموس: %d\n' % (
        len(slugs), sum(len(v[0]) for v in loaded.values()), len(freq), len(dictionary)))

    def generic(tok):
        return (in_dict(tok, dictionary) or freq[tok] >= args.generic_freq
                or len(spread[tok]) >= args.max_spread)

    prepared, skipped_generic = [], 0
    for slug in sources:
        for term, src in terms_by_novel.get(slug, {}).items():
            core = re.sub(r'^ال', '', norm(term)).strip()
            toks = core.split()
            if not toks or len(core) < 3:
                continue
            if all(generic(t) for t in toks):
                skipped_generic += 1
                continue
            prepared.append((slug, term, toks, src))
    sys.stderr.write('مصطلحات مفحوصة: %d · متشالة ككلمات عامة: %d\n' % (
        len(prepared), skipped_generic))

    findings = []
    for slug, term, toks, src in prepared:
        core_n = ' '.join(toks)
        per_novel = collections.OrderedDict()
        first, rest = toks[0], toks[1:]
        for other in slugs:
            if other == slug:
                continue
            chapters, index = loaded[other]
            seen, hits = set(), []
            for v in variants(first):
                for ci, pos in index.get(v, ()):
                    end = pos + len(v)
                    if rest:
                        tail = ''.join(ch for ch in chapters[ci][2][end:end + 60])
                        ok = re.match(r'\s+' + r'\s+'.join(re.escape(t) for t in rest)
                                      + r'(?![%s])' % AR, tail)
                        if not ok:
                            continue
                        end += ok.end()
                    key = (ci, pos)
                    if key in seen:
                        continue
                    seen.add(key)
                    num, cpath, ntext, _ = chapters[ci]
                    raw, idx = chapter_raw(cpath, ntext)
                    ri = idx[pos] if pos < len(idx) else 0
                    snip = raw[max(0, ri - 45):ri + 75].replace('\n', ' ')
                    hits.append((num, snip))
            if len(hits) >= args.min_count:
                own = {re.sub(r'^ال', '', norm(t)).strip() for t in terms_by_novel.get(other, {})}
                if core_n in own:
                    continue  # المصطلح موجود في مسرد الرواية التانية كمان = مش تسريب
                per_novel[other] = hits
        if per_novel:
            findings.append({'source': slug, 'term': term, 'src': src,
                             'found': per_novel})

    for f in findings:
        toks = re.sub(r'^ال', '', norm(f['term'])).strip().split()
        f['invented'] = any(not in_dict(t, dictionary) for t in toks)
    leaks = [f for f in findings if f.get('invented')]
    shared = [f for f in findings if not f.get('invented')]

    def sortkey(f):
        return (-sum(len(v) for v in f['found'].values()), f['source'], f['term'])

    leaks.sort(key=sortkey)
    shared.sort(key=sortkey)
    total_positions = sum(len(v) for f in findings for v in f['found'].values())

    lines = ['# فحص تسريب المصطلحات بين الروايات', '',
             '- روايات: %d · فصول ممسوحة: %d' % (
                 len(slugs), sum(len(v[0]) for v in loaded.values())),
             '- مصطلحات مفحوصة: %d (متشال كعام: %d)' % (len(prepared), skipped_generic),
             '- مصطلحات ظهرت برّه روايتها: %d · مواضع: %d' % (len(findings), total_positions),
             '- **مشتبه تسريب: %d مصطلح** · مشترك محتمل: %d مصطلح' % (len(leaks), len(shared)),
             '']

    def table(rows, title):
        out = [title, '']
        if not rows:
            return out + ['(مفيش)', '']
        out += ['| المصطلح | من رواية | ظهر في | عدد | أمثلة |', '|---|---|---|---|---|']
        for f in rows:
            for other, hits in sorted(f['found'].items(), key=lambda kv: -len(kv[1])):
                ex = ' · '.join('%d: %s' % (n, s[:70]) for n, s in hits[:args.max_examples])
                out.append('| %s | %s | %s | %d | %s |' % (
                    f['term'], f['source'], other, len(hits), ex.replace('|', '/')))
        out.append('')
        return out

    auto_rows = []
    if args.auto:
        for slug in slugs:
            index = loaded[slug][1]
            for tok, occ in index.items():
                if len(occ) < args.auto_min or in_dict(tok, dictionary):
                    continue
                if len(spread[tok]) > 3:
                    continue
                if len(tok) <= 3:
                    continue
                # اسم علم مش بيتعرّف ولا بيتلزق بضمير: لو ليه صيغة بـ«ال» يبقى صفة/اسم عام
                if any(('ال' + tok) in loaded[x][1] for x in slugs):
                    continue
                for other in slugs:
                    if other == slug:
                        continue
                    oocc = loaded[other][1].get(tok, ())
                    if len(oocc) >= 2 and len(occ) >= args.auto_ratio * len(oocc):
                        chapters = loaded[other][0]
                        ex = []
                        for ci, pos in oocc[:args.max_examples]:
                            num, cpath, ntext, _ = chapters[ci]
                            raw, idx = chapter_raw(cpath, ntext)
                            ri = idx[pos] if pos < len(idx) else 0
                            ex.append('%d: %s' % (num, raw[max(0, ri - 40):ri + 60]
                                                  .replace('\n', ' ')[:70]))
                        auto_rows.append({'term': tok, 'source': slug, 'other': other,
                                          'src_count': len(occ), 'other_count': len(oocc),
                                          'examples': ex})
        auto_rows.sort(key=lambda r: -r['other_count'])
        out = ['## بصمة آلي: كلمة مش في القاموس وغالبة على رواية وظهرت في تانية', '']
        if auto_rows:
            out += ['| الكلمة | أصلها (عدد) | ظهرت في (عدد) | أمثلة من التانية |',
                    '|---|---|---|---|']
            for r in auto_rows:
                out.append('| %s | %s (%d) | %s (%d) | %s |' % (
                    r['term'], r['source'], r['src_count'], r['other'],
                    r['other_count'], ' · '.join(r['examples']).replace('|', '/')))
        else:
            out += ['(مفيش)', '']
        out.append('')
        lines += out

    lines += table(leaks, '## مشتبه: مصطلح فيه اسم/كلمة مخترعة ظهر برّه روايته')
    lines += table(shared, '## مفردات نوع مشتركة (كل كلماتها عادية — مش تسريب)')

    md = '\n'.join(lines)
    if args.md:
        open(args.md, 'w', encoding='utf-8').write(md)
    print(md)
    # البوابة: وجود تسريب مشتبه = فشل. قبل كده السكربت كان بيرجع 0 دايمًا،
    # فـ«exit 0» كان معناه «اشتغل» مش «نضيف» — وده كان بيخلي البوابة بلا معنى.
    if leaks:
        sys.stderr.write('فشل: %d مصطلح مشتبه تسريب\n' % len(leaks))
    if args.json:
        json.dump({'leaks': leaks, 'shared': shared, 'auto': auto_rows,
                   'terms_checked': len(prepared), 'generic_skipped': skipped_generic,
                   'positions': total_positions},
                  open(args.json, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return 1 if leaks else 0


if __name__ == '__main__':
    sys.exit(main())
