#!/usr/bin/env node
// تأكيد إن الدفع وصل فعلًا — من GitHub API، مش من exit code.
//
// ليه: في 16 ديسمبر 2026 `git push` رجّع exit code صفر والكوميتات ما وصلتش،
// وظهرت رسالة `pack is not a GIT packfile`. أي تأكيد مبني على exit code كدب.
// الاستخدام:
//   node tools/publish/verify-push.mjs                # يقارن HEAD المحلي بـ main على GitHub
//   node tools/publish/verify-push.mjs --sha <sha>    # يقارن SHA معيّن
// الخروج: 0 = مطابق، 1 = مش مطابق، 2 = مقدرناش نتأكد.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const REPO = 'abdoayman20041972-blip/abdonovel';
const TOKEN_FILES = [
  '/home/sandbox/.vault/github-token-abdonovel-77d8e4/password',
  '/home/sandbox/.vault/github-token-write-8ffe73/password',
];

function argOf(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function readToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  for (const file of TOKEN_FILES) {
    try {
      const value = fs.readFileSync(file, 'utf8').trim();
      if (value) return value;
    } catch (error) { /* الملف مش موجود */ }
  }
  return '';
}

async function remoteSha(branch) {
  const token = readToken();
  if (!token) return { error: 'مفيش توكن GitHub (ولا ملف في الـvault ولا GITHUB_TOKEN)' };
  let response;
  try {
    response = await fetch(`https://api.github.com/repos/${REPO}/git/ref/heads/${branch}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
    });
  } catch (error) {
    return { error: 'مش قادرين نوصل لـGitHub API: ' + error.message };
  }
  if (response.status === 404) return { error: `الفرع ${branch} مش موجود على GitHub` };
  if (!response.ok) return { error: `GitHub API رد ${response.status}` };
  const body = await response.json();
  return { sha: body.object && body.object.sha, api: true };
}

const branch = argOf('branch', 'main');
let local = argOf('sha', '');
if (!local) {
  try {
    local = git(['rev-parse', 'HEAD']);
  } catch (error) {
    console.log('✗ مش قادرين نقرا HEAD المحلي (مش جوه ريبو git؟)');
    process.exit(2);
  }
}

const remote = await remoteSha(branch);
if (remote.error) {
  console.log('✗ مقدرناش نتأكد من الدفع: ' + remote.error);
  process.exit(2);
}

const short = (sha) => String(sha || '').slice(0, 9);
const same = remote.sha === local;
console.log(`الفرع        : ${branch}`);
console.log(`HEAD محلي    : ${short(local)}`);
console.log(`GitHub API   : ${short(remote.sha)}`);
if (same) {
  console.log('✓ الدفع وصل — الـSHA اللي على GitHub هو نفسه اللي عندك');
  process.exit(0);
}
console.log('✗ الدفع ماوصلش: الـSHA على GitHub مختلف عن اللي عندك');
// لو الريموت ورا المحلي، يعني فيه كوميتات محلية مرفوعتش
try {
  git(['cat-file', '-e', remote.sha + '^{commit}']);
  const ahead = git(['rev-list', '--count', `${remote.sha}..${local}`]);
  const behind = git(['rev-list', '--count', `${local}..${remote.sha}`]);
  console.log(`   محلي قدام الريموت بـ${ahead} كوميت، ووراه بـ${behind} كوميت`);
  if (Number(ahead) > 0) console.log('   السبب المعتاد: push فشل وهو راجع 0 (شوف `pack is not a GIT packfile` في PUBLISH.md §5)');
} catch (error) {
  console.log('   الريموت فيه كوميت مش موجود عندك محليًا — اعمل fetch قبل ما تقارن');
}
process.exit(1);
