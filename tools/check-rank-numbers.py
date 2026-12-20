#!/usr/bin/env python3
"""بوابة ما قبل النشر: ترقيم الرتب وغياب الصيغ الممنوعة — ساطور الخطيئة.

بيتحقق من:
1. مفيش صيغة رتبة ممنوعة (رتبة حياتية · نجم التاج · النجم الراسخ · الوهّاجة · النابضة · المشعّة · استنبت · استنبات).
2. كل اسم رتبة في المتن متبوع برقمه (n) عند أول ذكر له في الفقرة.
الخروج بكود 1 لو فيه مخالفة.
"""
import json, glob, re, sys

STARS = [('فينستار',1),('كيندل ستار',2),('برايت ستار',3),('بليز ستار',4),('سويفت ستار',5),
         ('فيرم ستار',6),('ويف ستار',7),('ڤويد ستار',8),('سول ستار',9),('كراون ستار',10)]
SUBS = [('داست',1),('سبارك',2),('فلير',3),('پالس',4),('راديانت',5)]
BANNED = ['الرتبة الحياتية','رتبة حياتية','رتب حياتية','نجم التاج','النجم الراسخ','نجم راسخ',
          'الوهّاجة','الوهاجة','النابضة الفرعية','المشعّة','استنبات','يستنبت','استنبت']
AR = r'\u0621-\u064A'
DATA = 'data/novels/cleaver-of-sin'
SKIP = {'ch-000.json'}

def main():
    bad_forms = []
    missing_numbers = []
    for f in sorted(glob.glob(f'{DATA}/ch-*.json')):
        name = f.rsplit('/',1)[-1]
        d = json.load(open(f, encoding='utf-8'))
        for i, p in enumerate(d.get('paragraphs', [])):
            if not isinstance(p, str):
                continue
            for b in BANNED:
                if b in p:
                    bad_forms.append((name, i+1, b, p[:80]))
            if name in SKIP:
                continue
            for term, num in STARS + SUBS:
                rx = re.compile(r'(?<!['+AR+r'])'+re.escape(term)+r'(?!['+AR+r'])')
                m = rx.search(p)
                if not m:
                    continue
                if not re.match(r'\s*\(\d+\)', p[m.end():m.end()+5]):
                    missing_numbers.append((name, i+1, term, p[:80]))
    for row in bad_forms:
        print(f'ممنوع {row[0]}:{row[1]} «{row[2]}» :: {row[3]}')
    for row in missing_numbers:
        print(f'بلا رقم {row[0]}:{row[1]} «{row[2]}» :: {row[3]}')
    print(f'صيغ ممنوعة: {len(bad_forms)} · أسماء رتب بلا رقم: {len(missing_numbers)}')
    return 1 if (bad_forms or missing_numbers) else 0

if __name__ == '__main__':
    sys.exit(main())
