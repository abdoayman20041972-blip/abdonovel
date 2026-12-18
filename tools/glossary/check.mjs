// فحص تعارض القواميس: نفس الاسم الإنجليزي بصيغة عربية مختلفة، أو نفس العربي لأكثر من إنجليزي.
// بيشتغل على data/novels/<slug>/glossary.json قبل أي نشر. أي تعارض = exit 1.
// الصفوف اللي فيها أكتر من صيغة مفصولة بـ«/» بتتعامل كاسم واحد، والصفوف اللي فيها الاسم متضمن في التاني بتتعامل كمرادفات مش تعارض.
import fs from 'node:fs/promises';
import path from 'node:path';

// استثناءات موثّقة: أزواج مقصودة مش تعارض. كل استثناء لازم يذكر السبب.
const ALLOWED = [
  {
    slug: 'martial-unity',
    arabic: 'بيوندر',
    english: ['Beyonder', 'Beyondness'],
    reason:
      'بند القاموس: Beyondness = «بيوندر» زي Beyonder، والاتنين من نفس الجذر ومقصود إنهم بنفس الكلمة العربية. المتن: «بيوندر» 310 موضع، «بيوندنس» 0.',
  },
];

const root = process.cwd();
const novelsDir = path.join(root, 'data', 'novels');

const norm = (value) => value.replace(/[،,]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const contained = (a, b) => a.includes(b) || b.includes(a);

function isAllowed(slug, kind, term, values) {
  return ALLOWED.some((rule) => {
    if (rule.slug !== slug) return false;
    if (kind === 'same-arabic') {
      if (norm(rule.arabic) !== norm(term)) return false;
      return values.every((value) => rule.english.some((en) => norm(en) === norm(value)));
    }
    return false;
  });
}

const slugs = (await fs.readdir(novelsDir, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const conflicts = [];

for (const slug of slugs) {
  const file = path.join(novelsDir, slug, 'glossary.json');
  let data;
  try {
    data = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    continue;
  }
  const terms = Array.isArray(data.terms) ? data.terms : [];
  const enToAr = new Map();
  const arToEn = new Map();

  for (const row of terms) {
    if (!row || typeof row !== 'object') continue;
    const en = String(row.en ?? '').trim();
    const ar = String(row.ar ?? '').trim();
    if (!en || !ar) continue;

    const enKey = norm(en);
    const arKey = norm(ar);
    if (!enToAr.has(enKey)) enToAr.set(enKey, new Set());
    enToAr.get(enKey).add(ar.trim());
    if (!arToEn.has(arKey)) arToEn.set(arKey, new Set());
    arToEn.get(arKey).add(en.trim());
  }

  for (const [en, ars] of enToAr) {
    if (ars.size < 2) continue;
    const list = [...ars].sort();
    const onlyAliases = list.every((a) => list.every((b) => a === b || contained(norm(a), norm(b))));
    if (!onlyAliases && !isAllowed(slug, 'same-english', en, list)) {
      conflicts.push({ slug, kind: 'same-english', term: en, values: list });
    }
  }
  for (const [ar, ens] of arToEn) {
    if (ens.size < 2) continue;
    const list = [...ens].sort();
    const onlyAliases = list.every((a) => list.every((b) => a === b || contained(norm(a), norm(b))));
    if (!onlyAliases && !isAllowed(slug, 'same-arabic', ar, list)) {
      conflicts.push({ slug, kind: 'same-arabic', term: ar, values: list });
    }
  }
}

if (conflicts.length === 0) {
  console.log('القواميس: صفر تعارض.');
  process.exit(0);
}

console.log(`القواميس: ${conflicts.length} تعارض — النشر موقوف لحد الحسم:`);
for (const item of conflicts) {
  const label = item.kind === 'same-english' ? 'نفس الإنجليزي بأكتر من عربي' : 'نفس العربي لأكتر من إنجليزي';
  console.log(`  [${item.slug}] ${label}: ${item.term} → ${item.values.join(' | ')}`);
}
process.exit(1);
