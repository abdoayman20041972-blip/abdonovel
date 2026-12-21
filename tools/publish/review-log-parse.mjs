/* قارئ review-log.md — مستخرج من بوابة المراجعة عشان يبقى قابل للاختبار لوحده.

   السجل بيتكتب بصيغ مختلفة، والبوابة لازم تقرا الفصل من أي واحدة فيهم:
   1) مدى في العنوان:            `## 1363-1366 — 21 ديسمبر 2026`
   2) رقم لوحده في العنوان:      `## 437 — 21 ديسمبر 2026 · «…»`
   3) بادئة «الفصل»:             `## الفصل 437 — 21 ديسمبر 2026`
   4) سطر غامق جوه القسم:        `- **الفصول:** 437`
   أي صيغة تانية بتتجاهل، عشان مايتقراش رقم مش رقم فصل.
*/

export const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

export function parseReviewLog(text, { logDate = null } = {}) {
  const entries = [];
  const sections = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (/^##\s/.test(line)) { cur = { heading: line, lines: [] }; sections.push(cur); }
    else if (cur) cur.lines.push(line);
  }
  const MONTH = '(' + MONTHS.join('|') + ')';
  function numbersIn(body) {
    const nums = new Set();
    // رقم لوحده في أول العنوان: `## 437 — …` (مش مدى، ومش جزء من تاريخ)
    const lead = /^##\s*(\d{1,4})\b/.exec(body);
    if (lead) nums.add(Number(lead[1]));
    for (const m of body.matchAll(/(\d+)\s*[-–—]\s*(\d+)/g)) {
      const a = Number(m[1]); const b = Number(m[2]);
      if (a > 0 && b >= a && b - a < 1000) for (let n = a; n <= b; n++) nums.add(n);
    }
    for (const m of body.matchAll(/الفصل(?:ين)?\s+(\d+)/g)) nums.add(Number(m[1]));
    for (const m of body.matchAll(/الفصول\s+(\d+)\b/g)) nums.add(Number(m[1]));
    if (/الفصل|الفصول/.test(body)) for (const m of body.matchAll(/(?<![\d:])(\d{1,3})(?=\s*[·،,])/g)) nums.add(Number(m[1]));
    return nums;
  }
  for (const sec of sections) {
    let dm = new RegExp('(\\d{1,2})\\s+' + MONTH + '\\s+(\\d{4})').exec(sec.heading);
    if (!dm) {
      for (const line of sec.lines.slice(0, 3)) { dm = new RegExp('(\\d{1,2})\\s+' + MONTH + '\\s+(\\d{4})').exec(line); if (dm) break; }
    }
    const date = dm
      ? `${dm[3]}-${String(MONTHS.indexOf(dm[2]) + 1).padStart(2, '0')}-${dm[1].padStart(2, '0')}`
      : (logDate || null);
    const headingBody = dm ? sec.heading.replace(dm[0], ' ') : sec.heading;
    const nums = numbersIn(headingBody);
    for (const line of sec.lines) {
      const bullet = /^\s*-\s*\*\*([^*]*)\*\*(.*)$/.exec(line);
      if (!bullet || !/الفصل|الفصول/.test(bullet[1])) continue;
      const rest = bullet[2];
      if (!/^[\s\d·،,\-–—]+$/.test(rest)) continue;
      for (const m of rest.matchAll(/(\d{1,3})\s*[-–—]\s*(\d{1,3})/g)) {
        const a = Number(m[1]); const b = Number(m[2]);
        if (a > 0 && b >= a && b - a < 1000) for (let n = a; n <= b; n++) nums.add(n);
      }
      for (const m of rest.matchAll(/(?<![\d])(\d{1,3})(?![\d])/g)) {
        const n = Number(m[1]);
        if (n >= 1 && n <= 600) nums.add(n);
      }
    }
    for (const n of nums) entries.push({ num: n, date });
  }
  return entries;
}
