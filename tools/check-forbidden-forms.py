import re, json, os, sys, subprocess, tempfile, tarfile, io
G='translation-guides/regressor-tale'
def parse_md(path):
    lines=open(path,encoding='utf-8').read().splitlines()
    out=[]; header=None
    for i,l in enumerate(lines):
        if l.strip().startswith('|') and l.strip().endswith('|'):
            cells=[c.strip() for c in l.strip().strip('|').split('|')]
            if i+1<len(lines) and re.match(r'^\|[\s\-:|]+\|$', lines[i+1].strip()):
                header=cells; continue
            if header and not set(''.join(cells))<=set('-: '):
                out.append((header,cells,i+1))
        else:
            header=None
    return out
forms=[]
def add(cell,src,line):
    for part in cell.split('·'):
        p=part.strip()
        p=re.sub(r'^[«"\(\[\s]+|[»"\)\]\s]+$','',p)
        if len(p)<2: continue
        if any(k in p for k in ['…','—','(','استثناء','مقطوع','وكل صيغه','؛']): continue
        if p in ['—','-','لا شيء']: continue
        forms.append((p,src,line))
for header,cells,line in parse_md(f'{G}/FINAL-TABLE.md'):
    idx=None
    for k,h in enumerate(header):
        if 'ممنوع' in h: idx=k; break
    if idx is None: continue
    if idx<len(cells): add(cells[idx],'FINAL-TABLE',line)
for header,cells,line in parse_md(f'{G}/forbidden-forms.md'):
    idx=None
    for k,h in enumerate(header):
        if 'ممنوع' in h: idx=k; break
    if idx is None: continue
    if idx<len(cells): add(cells[idx],'forbidden-forms',line)
seen=set(); uniq=[]
for p,s,l in forms:
    if p in seen: continue
    seen.add(p); uniq.append((p,s,l))
print('forbidden forms parsed:',len(uniq))
D='data/novels/regressor-tale'
# الأساس للمقارنة: نفس مجلد الفصول من آخر كوميت (HEAD) — مش مجلد مؤقت من جلسة قديمة.
# بنستخرجه مرة واحدة بـgit archive بدل git show لكل ملف (ده كان بياخد دقايق).
_BASE=None
def baseline_dir():
    global _BASE
    if _BASE: return _BASE
    d=tempfile.mkdtemp(prefix='ffbase-')
    out=subprocess.check_output(['git','archive','HEAD',D])
    with tarfile.open(fileobj=io.BytesIO(out)) as t:
        t.extractall(d)
    _BASE=d
    return d
main_txt=[]; batch_txt=[]
for f in sorted(os.listdir(D)):
    if not f.endswith('.json'): continue
    a=json.load(open(f'{D}/{f}',encoding='utf-8'))
    batch_txt.append('\n'.join(x if isinstance(x,str) else '' for x in a.get('paragraphs',[])))
    b=json.load(open(os.path.join(baseline_dir(), D, f),encoding='utf-8'))
    main_txt.append('\n'.join(x if isinstance(x,str) else '' for x in b.get('paragraphs',[])))
M='\n'.join(main_txt); B='\n'.join(batch_txt)
print('main chars',len(M),'batch chars',len(B))
# حدود كلمة عربية: حروف فقط — U+060C (،) وU+061B وU+061F وU+066A-066D علامات ترقيم
# ولازم تبقى خارج الكلاس، وإلا أي كلمة وراها فاصلة بتفشل في اختبار الحدود.
AR=r'\u0621-\u064A\u0671-\u06D3\u06FA-\u06FF'
def _rx(p):
    body=re.escape(p)
    pre=r'(?<!['+AR+r'])'
    if not p.startswith('ال'): body=r'(?:[وفبلك]?(?:ال)?)?'+body
    return re.compile(pre+body+r'(?!['+AR+r'])')
# فلترة سريعة بعدّ نصي (C-speed) الأول، وبعدين تحقق الحدود بتعبير عربي للصيغ اللي زادت بس.
# التعبير الواحد الكبير لكل الصيغ كان بيفشل في الحد الزمني (800 صيغة على 10 ميجا نص).
rows=[]
for p,s,l in uniq:
    cb=B.count(p)
    if cb==0: continue
    cm=M.count(p)
    if cb<=cm: continue
    r=_rx(p)
    cm2=len(r.findall(M)); cb2=len(r.findall(B))
    if cb2>cm2: rows.append((cb2-cm2,cm2,cb2,p,s,l))
rows.sort(reverse=True)
print('forms that INCREASED in batch:',len(rows))
for d,cm,cb,p,s,l in rows[:40]:
    print(f'  +{d:4d}  main={cm:5d} batch={cb:5d}  «{p}»   [{s}:{l}]')
json.dump(rows,open('/tmp/ffcheck.json','w'),ensure_ascii=False)
