/**
 * 用系统 Edge 无头截图：夜间 / 白天 两套主题
 * 用法：node tools/shot/shot.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:3001';
const OUT = path.resolve('output/playwright');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });

  const targets = [
    { name: 'home-dark', url: BASE + '/', theme: 'dark' },
    { name: 'home-light', url: BASE + '/', theme: 'light' },
    { name: 'quiz-dark', url: BASE + '/assessment-quiz', theme: 'dark' },
    { name: 'quiz-light', url: BASE + '/assessment-quiz', theme: 'light' },
    { name: 'dash-dark', url: BASE + '/dashboard', theme: 'dark', auth: true },
    { name: 'dash-light', url: BASE + '/dashboard', theme: 'light', auth: true },
    { name: 'dash-module-dark', url: BASE + '/dashboard', theme: 'dark', auth: true, openModule: true },
    { name: 'dash-module-light', url: BASE + '/dashboard', theme: 'light', auth: true, openModule: true },
  ];

  for (const t of targets) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    // 先写入主题偏好（及登录态）
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.evaluate((th) => localStorage.setItem('qizhi-theme', th), t.theme);
    if (t.auth) {
      await page.evaluate(() => {
        localStorage.setItem('auth_token', 'shot-token');
        localStorage.setItem('user_info', JSON.stringify({ id: 1, username: '体验用户', role: 'student' }));
        localStorage.setItem('is_guest', 'false');
        localStorage.setItem('onboarding_done_体验用户', '1');
        localStorage.setItem('onboarding_done_default', '1');
      });
    }
    await page.goto(t.url, { waitUntil: 'networkidle2', timeout: 90000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));
    if (t.openModule) {
      // 点击「AI 问答」卡片，截取模块覆盖层
      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const hit = btns.find((b) => b.textContent && b.textContent.includes('AI 问答'));
        if (hit) hit.click();
      });
      await new Promise((r) => setTimeout(r, 1800));
    }
    const file = path.join(OUT, t.name + '.png');
    await page.screenshot({ path: file, fullPage: false });
    const themeAttr = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    console.log('SAVED', file, 'data-theme=' + themeAttr);
    await page.close();
  }

  await browser.close();
  console.log('DONE');
})().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});
