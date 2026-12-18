// فحص ثابت: ESLint على كود الموقع والسكربتات. أي خطأ بيوقف النشر.
// (بند «فحص ثابت قبل أي إصلاح وقبل أي نشر» في مرجع 18 — الأدوات: eslint.org)
import globals from 'globals';

const COMMON = {
  'no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'none', varsIgnorePattern: '^_' }],
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-undef': 'error',
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-unreachable': 'error',
  'no-constant-condition': 'error',
  'no-fallthrough': 'error',
  'no-self-assign': 'error',
  'no-useless-escape': 'error',
  'no-prototype-builtins': 'error',
  'no-cond-assign': 'error',
  'valid-typeof': 'error',
  'use-isnan': 'error',
  'eqeqeq': ['error', 'smart'],
  'no-var': 'off',
};

export default [
  { ignores: ['dist/**', 'data/**', 'archive/**', 'node_modules/**'] },
  {
    files: ['**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node } },
    rules: COMMON,
  },
  {
    files: ['public/assets/js/**/*.js'],
    languageOptions: { ecmaVersion: 2020, sourceType: 'script', globals: { ...globals.browser } },
    rules: COMMON,
  },
  {
    files: ['public/_worker.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.serviceworker, ...globals.worker } },
    rules: COMMON,
  },
  {
    files: ['public/sw.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.serviceworker, ...globals.worker } },
    rules: COMMON,
  },
];
