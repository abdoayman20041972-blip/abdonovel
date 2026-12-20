#!/usr/bin/env python3
"""فحص تناقضات قاموس ريجريسر: صيغة معتمدة في صف وممنوعة في صف تاني.

الاستخدام:
    python3 check-dictionary-conflicts.py [مجلد القاموس]

الافتراضي: translation-guides/regressor-tale

بيقيس كل جدول بترويسة نفسه (مش بافتراض ترتيب الأعمدة — درس جدول جبل السيف)،
وبيستخرج «المعتمد» و«الممنوع» من كل صف + سطور الحكم في المتن، وبيتقاطعهم.
الخروج بكود 1 لو فيه تناقض (مناسب للبوابة).
"""
import re, sys, collections, os

FILES = ['FINAL-TABLE.md', 'glossary.md', 'glossary-part-a.md', 'glossary-part-b.md',
         'glossary-part-c.md', 'glossary-part-d.md', 'forbidden-forms.md']

def clean(s):
    s = s.strip()
    s = re.sub(r'^[«"\'\(\[]+|[»"\'\)\]]+$', '', s).strip()
    return re.sub(r'\s+', ' ', s)

def add(bucket, cell, fname, line):
    if not cell or cell.strip() in ('—', '-', '', 'لا شيء', '·'):
        return
    for part in re.split(r'·', cell):
        part = part.strip()
        if not part:
            continue
        if re.search(r'\(|…|اتشالت|اتشال|مرفوض|ممنوع|استثناء|مقطوع|وكل صيغه|؛|:', part):
            continue
        part = clean(part)
        if 2 <= len(part) <= 60:
            bucket[part].append((fname, line))

PROSE = re.compile(r'«([^»]{2,50})»[\s*_—–-]{0,4}(معتمد|ممنوعة|ممنوع|مرفوضة|مرفوض)')

def scan(root):
    approved = collections.defaultdict(list)
    forbidden = collections.defaultdict(list)
    for fname in FILES:
        path = os.path.join(root, fname)
        if not os.path.exists(path):
            continue
        lines = open(path, encoding='utf-8').read().splitlines()
        header = None
        for i, line in enumerate(lines):
            s = line.strip()
            if s.startswith('|') and s.endswith('|'):
                cells = [c.strip() for c in s.strip('|').split('|')]
                if i + 1 < len(lines) and re.match(r'^\|[\s\-:|]+\|$', lines[i + 1].strip()):
                    header = cells
                    continue
                if header is None or set(''.join(cells)) <= set('-: '):
                    continue
                fi = next((k for k, h in enumerate(header) if 'ممنوع' in h), None)
                ai = next((k for k, h in enumerate(header)
                           if k != fi and re.search(r'معتمد|العربي|الصح|المصطلح', h)), None)
                if fi is None or ai is None:
                    continue
                if fi < len(cells):
                    add(forbidden, cells[fi], fname, i + 1)
                if ai < len(cells):
                    add(approved, cells[ai], fname, i + 1)
            else:
                header = None
                for m in PROSE.finditer(s):
                    form, verdict = clean(m.group(1)), m.group(2)
                    (approved if verdict == 'معتمد' else forbidden)[form].append((fname, i + 1))
    return approved, forbidden

def main():
    root = sys.argv[1] if len(sys.argv) > 1 else 'translation-guides/regressor-tale'
    approved, forbidden = scan(root)
    both = sorted(set(approved) & set(forbidden))
    print('معتمدة: %d · ممنوعة: %d · متناقضة: %d' % (len(approved), len(forbidden), len(both)))
    for form in both:
        ap = ' · '.join('%s:%d' % x for x in approved[form][:3])
        fb = ' · '.join('%s:%d' % x for x in forbidden[form][:3])
        print('«%s»\n   معتمد: %s\n   ممنوع: %s' % (form, ap, fb))
    return 1 if both else 0

if __name__ == '__main__':
    sys.exit(main())
