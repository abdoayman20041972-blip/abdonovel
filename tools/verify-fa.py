#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""فحص تمريرة «فـ»: بيتأكد إن كل كلمة اتحذفت منها «ف» هي كلمة عربية سليمة.

بيشتغل بمقارنة نسخة الريبو الحالية بأي كوميت قديم (قبل التمريرة)، وبيستخرج
كل تعديل حصل في أول الجملة، وبعدين يتأكد إن الكلمة الناتجة موجودة في:
  1) قاموس عربي (hunspell ar.dic — بينزّله تلقائيًا أول مرة)
  2) معجم مبني من باقي روايات الريبو

الاستخدام:
  python3 tools/verify-fa.py --base 0a7948d
  python3 tools/verify-fa.py --base 0a7948d --novel extras-path --dict /tmp/ar.dic
  python3 tools/verify-fa.py --base HEAD~22 --verbose

النتيجة: عدد التعديلات، عدد الكلمات المشكوك فيها، وقايمة (فصل + الكلمة القديمة
+ الجديدة). أي كلمة مش موجودة في القاموس ولا المعجم = موضع محتاج مراجعة بشرية
(مش بالضرورة غلط: ممكن تكون كلمة سليمة بس مش في القاموس، زي «أعطتهم»).
"""
import argparse
import collections
import difflib
import json
import os
import re
import subprocess
import sys
import urllib.request

AR = '\u0621-\u064A'
WORD = re.compile(r'[%s\u064B-\u0652\u0670\u0640\u0671]+' % AR)
DIACRITICS = re.compile(r'[\u064B-\u0652\u0670\u0640]')
DICT_URL = 'https://raw.githubusercontent.com/LibreOffice/dictionaries/master/ar/ar.dic'


def norm(w):
    return DIACRITICS.sub('', w)


def git(*args):
    return subprocess.run(['git'] + list(args), capture_output=True, text=True, check=True).stdout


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


SUFFIXES = ['', 'ه', 'ها', 'هم', 'هما', 'هن', 'كم', 'ك', 'نا', 'ني', 'ون', 'ين',
            'ات', 'وا', 'ت', 'تم', 'تن', 'ي', 'ان', 'تان', 'تين']
PREFIXES = ['', 'و', 'ف', 'ال', 'ب', 'ل', 'ك', 'س', 'وال', 'بال', 'فال', 'لل']


# لو «فـ» اتشالت من كلمة زي «فكان» الناتج «كان» سليم، ومش محتاج مراجعة.
# أي كلمة تانية الاتنين فيها سليمين = موضع ملتبس لازم يتشاف بعين.
PARTICLES = set('''كان كانت كانوا كانا كنت يكون لم لن لا ما من في كل حتى بعد قبل إن أن
إذا هذا هذه هؤلاء ذلك تلك لكن بينما حين عندما لماذا كيف هل أين متى أي أما بعض حينما
لقد رغم لحظة بدلًا بدلا على عند مع قد سوف بل غير بين حول خلال ضد نحو دون سوى مثل نفس
الآن اليوم حينها وقتها مجرد أكثر أقل أول آخر جميع معظم كذلك أيضا أيضًا حينئذ لذلك عادة
أحيانًا ببطء بالتأكيد طبعًا ربما لو لولا لما مهما كأن ليس لعل هناك هنا هنالك هكذا ثمة
ماذا أيًّا أيها يا معه معها معهم عليه عليها عليهم إليه إليها إليهم له لها لهم به بها بهم
فيه فيها عن منه منها منهم بعدها بصراحة ببساطة أخيرًا أولًا ثانيًا حسنًا طيب إذن يومها
قليلاً قليلًا وحدها وحده جدًا حقًا أبدًا'''.split())


def known(word, dictionary, lexicon):
    """الكلمة أو أصلها المعقول (بعد شيل حروف الجر/الضمائر) موجودة في القاموس؟"""
    w = norm(word)
    if w in dictionary or w in lexicon:
        return True
    for pre in PREFIXES:
        if pre and not w.startswith(pre):
            continue
        rest = w[len(pre):]
        for suf in SUFFIXES:
            if suf and not rest.endswith(suf):
                continue
            stem = rest[:len(rest) - len(suf)]
            if len(stem) >= 3 and (stem in dictionary or stem in lexicon):
                return True
    return False


def build_lexicon(root, skip):
    """معجم من كل الروايات ما عدا الرواية اللي بنفحصها (عشان ما يتلوثش)."""
    lex = set()
    base = os.path.join(root, 'data', 'novels')
    if not os.path.isdir(base):
        return lex
    for slug in sorted(os.listdir(base)):
        if slug == skip:
            continue
        d = os.path.join(base, slug)
        if not os.path.isdir(d):
            continue
        for name in os.listdir(d):
            if not name.endswith('.json'):
                continue
            try:
                with open(os.path.join(d, name), encoding='utf-8') as fh:
                    data = json.load(fh)
            except Exception:
                continue
            for p in data.get('paragraphs') or []:
                lines = [p] if isinstance(p, str) else (p.get('panel') or [])
                for line in lines:
                    if isinstance(line, str):
                        lex.update(norm(w) for w in WORD.findall(line))
    return lex


def word_at(text, i):
    """الكلمة اللي فيها الموضع i، وبداية الكلمة ونهايتها."""
    start = i
    while start > 0 and WORD.match(text[start - 1]):
        start -= 1
    end = i
    while end < len(text) and WORD.match(text[end]):
        end += 1
    return text[start:end], start, end


def diff_edits(old, new):
    """فروق الكلمات بين نسختين من نفس الفقرة: [(قديمة، جديدة)]."""
    ow = WORD.findall(old)
    nw = WORD.findall(new)
    if ow == nw:
        return []
    sm = difflib.SequenceMatcher(None, ow, nw, autojunk=False)
    out = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == 'equal':
            continue
        a = ow[i1:i2]
        b = nw[j1:j2]
        for k in range(max(len(a), len(b))):
            out.append((a[k] if k < len(a) else '', b[k] if k < len(b) else ''))
    return out


def paragraphs(data):
    for item in data.get('paragraphs') or []:
        if isinstance(item, str):
            yield item
        elif isinstance(item, dict):
            for line in item.get('panel') or []:
                if isinstance(line, str):
                    yield line


# ── فحص الالتصاق ────────────────────────────────────────────────────────────
# تمريرة «فـ» حذفت في بعض المواضع «ف» والمسافة معًا، فطلعت كلمات ملتصقة
# زي «ثمنظرت» و«ثمظهرت». الفحص ده بيدوّر على أي أداة ملتصقة بكلمة بعدها،
# في نص الفقرة كله (مش أول الجملة بس).

GLUE_HEADS = ['بينما', 'لكن', 'لأن', 'كأن', 'لكي', 'ثمة', 'ثم', 'حتى']
GLUE_OK = set('''ثمن ثمنًا ثمنها ثمنه ثمنهم ثمار ثمارها ثماره ثمارك ثمارهم ثمانية ثماني
ثمانون ثمانين ثمانمئة ثمانمائة ثمود ثمل ثملة ثمين ثمينة ثمة ثمّة ثمر ثمرة ثمرها ثمره
ثمara ثمرات'''.split())
GLUE_TAIL_OK = set('ه هم ها هما هن كم ك نا ني ي ة ه،'.split())


def glue_scan(root, rel_dir, files, dictionary, lexicon):
    """يرجع [(فصل، الكلمة الملتصقة، الاقتراح)] من النص الحالي."""
    out = []
    for name in files:
        chapter = int(re.findall(r'\d+', name)[0])
        try:
            with open(os.path.join(root, rel_dir, name), encoding='utf-8') as fh:
                data = json.load(fh)
        except Exception:
            continue
        for para in paragraphs(data):
            for m in WORD.finditer(para):
                raw = m.group(0)
                w = norm(raw)
                if w in GLUE_OK or len(w) < 5:
                    continue
                joined_is_word = known(w, dictionary, lexicon)
                for head in GLUE_HEADS:
                    if not w.startswith(head) or len(w) - len(head) < 3:
                        continue
                    tail = w[len(head):]
                    if tail in GLUE_TAIL_OK or tail.startswith('ة'):
                        continue
                    if head == 'ثم' and tail[:1] in 'ارة':
                        continue
                    if not known(tail, dictionary, lexicon):
                        continue
                    if joined_is_word and head != 'ثم':
                        continue
                    out.append((chapter, raw, head + ' ' + tail))
                    break
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', required=True, help='كوميت قبل التمريرة (مثال: 0a7948d)')
    ap.add_argument('--novel', default='extras-path')
    ap.add_argument('--root', default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument('--dict', default=os.path.join('/tmp', 'ar.dic'))
    ap.add_argument('--ambiguous', dest='ambiguous', action='store_true', default=True,
                    help='يفحص كمان المواضع اللي الكلمة القديمة والجديدة فيها الاتنين سليمتين (افتراضي: شغال)')
    ap.add_argument('--no-ambiguous', dest='ambiguous', action='store_false')
    ap.add_argument('--strict', action='store_true',
                    help='يرجع exit 1 كمان لو فيه مواضع ملتبسة')
    ap.add_argument('--verbose', action='store_true')
    ap.add_argument('--no-glue', dest='glue', action='store_false', default=True,
                    help='يتخطى فحص الالتصاق')
    args = ap.parse_args()

    root = os.path.abspath(args.root)
    rel_dir = os.path.join('data', 'novels', args.novel)
    files = sorted(
        (f for f in os.listdir(os.path.join(root, rel_dir)) if re.match(r'ch-.*\.json$', f)),
        key=lambda f: int(re.findall(r'\d+', f)[0]))

    dictionary = load_dictionary(args.dict)
    lexicon = build_lexicon(root, args.novel)
    sys.stderr.write('قاموس: %d كلمة · معجم الريبو: %d كلمة\n' % (len(dictionary), len(lexicon)))

    total = 0
    created = []
    suspects = []
    vague = []
    # كلمات بتظهر في نص الجملة (مش في أولها) = كلمات أصلية، مش «فـ» + كلمة
    mid = collections.Counter()
    seen = collections.Counter()
    actions = collections.Counter()
    for name in files:
        rel = os.path.join(rel_dir, name).replace(os.sep, '/')
        old_raw = subprocess.run(['git', '-C', root, 'show', '%s:%s' % (args.base, rel)],
                                 capture_output=True, text=True)
        if old_raw.returncode != 0:
            continue
        old = json.loads(old_raw.stdout)
        with open(os.path.join(root, rel), encoding='utf-8') as fh:
            new = json.load(fh)
        chapter = int(re.findall(r'\d+', name)[0])
        a_paras = list(paragraphs(old))
        b_paras = list(paragraphs(new))
        if a_paras == b_paras:
            continue
        for a in a_paras:
            for m in WORD.finditer(a):
                w = norm(m.group(0))
                seen[w] += 1
                j = m.start() - 1
                while j >= 0 and a[j].isspace():
                    j -= 1
                if j >= 0 and WORD.match(a[j]):
                    mid[w] += 1
        sm = difflib.SequenceMatcher(None, a_paras, b_paras, autojunk=False)
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag != 'replace':
                continue          # فقرات اتضافت/اتشالت: تغيير هيكلي، مش تمريرة «فـ»
            for a, b in zip(a_paras[i1:i2], b_paras[j1:j2]):
                if a == b:
                    continue
                for ow, nw in diff_edits(a, b):
                    total += 1
                    if ow and nw and len(nw) > len(ow) and nw.startswith(ow):
                        created.append((chapter, ow, nw))
                    if nw.startswith('ثم'):
                        actions['ثم'] += 1
                    elif ow.startswith('ف') and nw == ow[1:]:
                        actions['حذف فـ'] += 1
                    elif ow.startswith('ف') and nw == 'و' + ow[1:]:
                        actions['و'] += 1
                    else:
                        actions['أخرى'] += 1
                    if nw.startswith('ثم'):
                        candidate = norm(nw[2:])
                    elif ow.startswith('ف') and nw == 'و' + ow[1:]:
                        candidate = norm(ow[1:])
                    else:
                        candidate = norm(nw)
                    if candidate and not known(candidate, dictionary, lexicon):
                        suspects.append((chapter, ow, nw))
                    elif (args.ambiguous and ow.startswith('ف')
                          and nw in (ow[1:], 'و' + ow[1:])
                          and ow[1:] not in PARTICLES
                          and mid.get(norm(ow), 0) >= 3
                          and mid[norm(ow)] / max(seen[norm(ow)], 1) >= 0.3):
                        vague.append((chapter, ow, nw))

    print('التعديلات: %d' % total)
    for k, v in actions.most_common():
        print('  %s: %d' % (k, v))
    print('كلمات مش في القاموس ولا المعجم: %d' % len(suspects))
    for chapter, ow, nw in suspects:
        print('  فصل %d: %s ← %s' % (chapter, ow, nw))
    if args.glue:
        glued = glue_scan(root, rel_dir, files, dictionary, lexicon)
        print('كلمات ملتصقة (أداة + كلمة من غير مسافة): %d' % len(glued))
        for chapter, w, fix in glued[:60]:
            print('  فصل %d: %s ← %s' % (chapter, w, fix))
        if len(glued) > 60:
            print('  ... و%d موضعًا كمان' % (len(glued) - 60))
    if created:
        print('التصاقات حصلت في الفرق نفسه: %d' % len(created))
        for chapter, ow, nw in created[:20]:
            print('  فصل %d: %s ← %s' % (chapter, ow, nw))
    if args.ambiguous:
        print('مواضع ملتبسة (الكلمتين سليمتين، محتاجة عين بشر): %d' % len(vague))
        for chapter, ow, nw in vague:
            print('  فصل %d: %s ← %s' % (chapter, ow, nw))
    if args.glue and glued:
        return 1
    return 1 if suspects or (args.strict and vague) else 0


if __name__ == '__main__':
    sys.exit(main())
