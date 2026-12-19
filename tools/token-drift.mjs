#!/usr/bin/env node
// انحراف الهوية البصرية في الصفحات المتولّدة: بيقارن توكنز الألوان (accent/paper/ink/surface/line)
// في loginCss (public/_worker.js) وصفحة الأوفلاين بقيم base.css للثيم الفاتح والداكن.
// مابيغيّرش أي قيمة: الفرق المتسجّل في tools/token-drift.json بيمرّ كقرار تصميم، وغيره بيفشل.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const KEYS = ['accent', 'paper', 'ink', 'surface', 'line'];
const cfg = JSON.parse(readFileSync(join(ROOT, 'tools/token-drift.json'), 'utf8'));

function tokensFrom(cssText, label) {
  const out = [];
  for (const m of cssText.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)[;}]/g)) {
    out.push({ label, name: m[1].slice(2), value: m[2].trim() });
  }
  return out;
}
function firstMap(list, keys) {
  const m = new Map();
  for (const t of list) if (keys.includes(t.name) && !m.has(t.name)) m.set(t.name, t.value);
  return m;
}

// --- base.css: بلوك :root الفاتح + بلوك الداكن (data-theme="dark") ---
const base = readFileSync(join(ROOT, 'public/assets/css/base.css'), 'utf8');
const baseLightBlock = (base.match(/:root\s*\{([^}]*)\}/) || [, ''])[1];
const baseDarkBlock = (base.match(/:root\[data-theme=["']dark["']\]\s*\{([^}]*)\}/) || [, ''])[1];
const baseLight = firstMap(tokensFrom(baseLightBlock, 'base:light'), KEYS);
const baseDark = firstMap(tokensFrom(baseDarkBlock, 'base:dark'), KEYS);
// --accent الفعلي على الموقع مش قيمة بلوك الثيم: بلوك آخر base.css بيحوّله لـ--accent-choice (أزرق افتراضي)،
// وداكن بيخلطه مع الأبيض 62%. عشان كده بنقارن صفحة الدخول بالقيمة الفعلية دي، مش بالبني القديم.
const choice = (base.match(/--accent-choice:\s*(#[0-9a-fA-F]{6})/) || [])[1] || '';
const mix = (hex, pct) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c * pct + 255 * (1 - pct)));
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
};
if (choice) {
  baseLight.set('accent', choice.toLowerCase());
  baseDark.set('accent', mix(choice, 0.62).toLowerCase());
}

// --- loginCss جوه الـworker ---
const worker = readFileSync(join(ROOT, 'public/_worker.js'), 'utf8');
const login = worker.slice(worker.indexOf('function loginCss'));
const loginLightBlock = (login.match(/:root\{([^}]*)\}/) || [, ''])[1];
const loginDarkBlock = (login.match(/prefers-color-scheme:dark\)\{:root\{([^}]*)\}/) || [, ''])[1];
const loginLight = firstMap(tokensFrom(loginLightBlock, 'login:light'), KEYS);
const loginDark = firstMap(tokensFrom(loginDarkBlock, 'login:dark'), KEYS);

// --- صفحة الأوفلاين المتولّدة (sw.js) ---
const sw = readFileSync(join(ROOT, 'public/sw.js'), 'utf8');
const offlineTokens = tokensFrom(sw, 'sw:offline').filter((t) => KEYS.includes(t.name));

const rows = [];
const drift = [];
for (const key of KEYS) {
  const a = baseLight.get(key), b = loginLight.get(key);
  rows.push({ key, base_light: a ?? '—', login_light: b ?? '—' });
  if (a && b && a.toLowerCase() !== b.toLowerCase()) drift.push({ theme: 'light', key, base: a, login: b });
  const c = baseDark.get(key), d = loginDark.get(key);
  rows.push({ key, base_dark: c ?? '—', login_dark: d ?? '—' });
  if (c && d && c.toLowerCase() !== d.toLowerCase()) drift.push({ theme: 'dark', key, base: c, login: d });
}

const acceptedFor = (d) => (cfg.accepted || {})[`${d.key}_${d.theme}`] || (cfg.accepted || {})[d.key];
const unexpected = drift.filter((d) => !acceptedFor(d));
console.log('توكنز الهوية — base مقابل loginCss:');
for (const r of rows) console.log('  ', JSON.stringify(r));
console.log(offlineTokens.length
  ? `صفحة الأوفلاين المتولّدة فيها توكنز: ${offlineTokens.map((t) => t.name + '=' + t.value).join(', ')}`
  : 'صفحة الأوفلاين المتولّدة مفيهاش توكنز خاصة — بتعتمد على ملفات الستايل المشتركة.');
for (const d of drift) {
  console.log(`${acceptedFor(d) ? 'مقبول' : 'انحراف'}: ${d.theme}/${d.key} base=${d.base} login=${d.login}`);
}
if (unexpected.length) {
  console.error('\nفشل: انحراف في الهوية البصرية مش متسجّل. سجّله في tools/token-drift.json كقرار تصميم أو وحّد القيمة.');
  process.exit(1);
}
console.log('token-drift عدّى (كل الانحرافات متسجّلة).');
