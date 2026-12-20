#!/usr/bin/env python3
"""تطبيق استبدالات نصية عربية بحدود آمنة + تحقق إلزامي قبل أي نشر.

الاستخدام:
    python3 tools/text/sweep-apply.py rules.tsv [--slug regressor-tale] [--dry]

rules.tsv: سطر لكل قاعدة، عمودين مفصولين بـ<TAB>: «من» ثم «إلى».

الحدود: الحرف العربي بس هو حد الكلمة (علامات الترقيم مش حدود).
السوابق المسموحة قبل الصيغة: و ف ب ل ك + ال، وبتتكرّر في الناتج زي ما هي.
لو الصيغة نفسها بتبدأ بـ«ال» مش بنضيف «ال» تانية (عشان مفيش «الال»).
"""
import json, re, sys, os, glob

AR = r'\u0621-\u064A\u0671-\u06D3\u06FA-\u06FF'
PREFIX = r'(?:[وفبلك]?(?:ال)?)?'


def rule_regex(old):
    head = PREFIX if not old.startswith('ال') else r'(?:[وفبلك]?)?'
    return re.compile(r'(?<![' + AR + r'])(?P<pre>' + head + r')' + re.escape(old) + r'(?![' + AR + r'])')


def apply_rule(text, old, new):
    pat = rule_regex(old)

    def rep(m):
        pre = m.group('pre') or ''
        if pre.endswith('ال') and new.startswith('ال'):
            pre = pre[:-2]
        return pre + new

    return pat.subn(rep, text)


def corrupt_scan(text):
    """أشكال مشبوهة — للمقارنة قبل/بعد، مش حكم مطلق (العربي فيه «ببطء» و«لسبب» أصلًا)."""
    issues = []
    for m in re.finditer(r'\S*الال\S*', text):
        issues.append(('الال', m.group(0)[:40]))
    for m in re.finditer(r'[' + AR + r']{16,}', text):
        issues.append(('كلمة طويلة', m.group(0)[:40]))
    return issues


def new_issues(before, after):
    """اللي ظهر جديد بعد الاستبدال بس — مش اللي كان موجود أصلًا."""
    from collections import Counter
    b = Counter(corrupt_scan(before)); a = Counter(corrupt_scan(after))
    return [k for k, n in (a - b).items() for _ in range(n)]


def main():
    if len(sys.argv) < 2:
        print('لازم ملف قواعد'); return 2
    rules_path = sys.argv[1]
    dry = '--dry' in sys.argv
    slug = sys.argv[sys.argv.index('--slug') + 1] if '--slug' in sys.argv else 'regressor-tale'

    rules = []
    for line in open(rules_path, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line.strip() or line.startswith('#'):
            continue
        parts = line.split('\t')
        if len(parts) >= 2 and parts[0].strip() and parts[1].strip():
            rules.append((parts[0].strip(), parts[1].strip()))

    D = os.path.join('data/novels', slug)
    files = sorted(glob.glob(os.path.join(D, '*.json')))
    corpus = {f: open(f, encoding='utf-8').read() for f in files}
    original = dict(corpus)

    rows = []
    for old, new in rules:
        pat = rule_regex(old)
        count = 0
        samples = []
        for f, text in corpus.items():
            for m in pat.finditer(text):
                count += 1
                if len(samples) < 3:
                    s = max(0, m.start() - 40); e = min(len(text), m.end() + 40)
                    samples.append((f, text[s:e].replace('\n', ' ')))
        rows.append((old, new, count, samples))

    if not dry:
        applied_files = 0
        for old, new, count, _ in rows:
            if count == 0:
                continue
            for f in files:
                text = corpus[f]
                out, n = apply_rule(text, old, new)
                if n:
                    corpus[f] = out
        issues = []
        for f, text in corpus.items():
            issues += [(os.path.basename(f),) + i for i in new_issues(original[f], text)]
        if issues:
            print('✗ فحص الخراب: %d مشكلة — مفيش كتابة' % len(issues))
            for i in issues[:12]:
                print('   ', i)
            return 1
        print('✓ فحص الخراب: صفر')
        for f, text in corpus.items():
            json.loads(text)
            open(f, 'w', encoding='utf-8').write(text)
        applied_files = len(files)

    print('\n| # | من ← إلى | العدد | عيّنة |')
    print('|---|---|---|---|')
    for i, (old, new, count, samples) in enumerate(rows, 1):
        tag = '' if count else ' (صفر)'
        print('| %d | %s ← %s | %d%s | %s |' % (i, old, new, count, tag, (samples[0][1][:60] if samples else '—')))
    return 0


if __name__ == '__main__':
    sys.exit(main())
