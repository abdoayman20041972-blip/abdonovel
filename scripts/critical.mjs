// يستخرج الـCSS اللازم لأول شاشة (الترويسة + شريط التنقل + شبكة الأغلفة) عشان
// يتحط inline في الـhead. الباقي بيتحمّل بعد أول رسم من style.css.
const WHITELIST = /(^|[\s,>+~])(:root|html|body|a|img|p|h1|h2|h3|button|ul|li|svg|input)\b|\.wrap|\.site-head|\.brand|\.account|\.theme-toggle|\.head-menu|\.bottom-nav|\.grid|\.novel-card|\.cover|\.chip|\.filter|\.library|\.updates|\.sr-only|\.page-|\.container/;

function splitBlocks(text) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        out.push(text.slice(start, i + 1));
        start = i + 1;
      }
    }
  }
  if (text.slice(start).trim()) out.push(text.slice(start));
  return out;
}

const selectorOf = (block) => block.slice(0, block.indexOf('{')).trim();

// مكوّنات صفحات تانية (القارئ/الإعدادات/التعليقات/الإشراف/الدرج) مش محتاجة في أول شاشة،
// وكانت بتتسحب مع أي قاعدة فيها .cover أو .account جواها.
const OFF_SCREEN = /\.(panel|reader|settings|comments|admin|drawer|search-|set__|chapters|chapter-|toc)/;

function keep(block) {
  const sel = selectorOf(block);
  if (sel.startsWith('@font-face')) return false;
  if (OFF_SCREEN.test(sel)) return false;
  return WHITELIST.test(sel);
}

export function criticalCss(source) {
  // التعليقات بتتشال الأول: كانت بتخلي القواعد اللي بعدها تتقرا كأنها جزء من التعليق
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const kept = [];
  for (const block of splitBlocks(css)) {
    const sel = selectorOf(block);
    if (sel.startsWith('@media') || sel.startsWith('@supports')) {
      const head = block.slice(0, block.indexOf('{') + 1);
      const inner = block.slice(block.indexOf('{') + 1, block.lastIndexOf('}'));
      const innerKept = splitBlocks(inner).filter(keep);
      if (innerKept.length) kept.push(head + innerKept.join('') + '}');
      continue;
    }
    if (keep(block)) kept.push(block);
  }
  return kept.join('\n').trim();
}
