/**
 * 手机视口截图（电脑上模拟移动端）
 * 用法：node tools/shot/shot-mobile.js
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.APP_BASE || 'http://localhost:3000';
const OUT = path.resolve('output/mobile-preview');

// iPhone 14 / 常见安卓尺寸
const VIEWPORTS = {
  iphone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  android: { width: 412, height: 915, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });

  const targets = [
    { name: 'login', url: BASE + '/', auth: false },
    { name: 'dashboard', url: BASE + '/dashboard', auth: true },
    { name: 'dashboard-module', url: BASE + '/dashboard', auth: true, openModule: true },
    { name: 'teacher', url: BASE + '/teacher', auth: true, teacher: true },
    { name: 'exam', url: BASE + '/exam', auth: true },
    { name: 'pbl', url: BASE + '/pbl', auth: true },
  ];

  const results = [];
  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    for (const t of targets) {
      const page = await browser.newPage();
      await page.setViewport(vp);
      await page.setUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      );
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.evaluate(
        ({ auth, teacher, username, role }) => {
          localStorage.setItem('qizhi-theme', 'dark');
          if (auth) {
            localStorage.setItem('auth_token', 'shot-token');
            localStorage.setItem('is_guest', 'false');
            localStorage.setItem(
              'user_info',
              JSON.stringify({ id: 1, username, role, displayName: username })
            );
            localStorage.setItem('onboarding_done_' + username, '1');
            localStorage.setItem('onboarding_done_default', '1');
          } else {
            localStorage.removeItem('auth_token');
            localStorage.removeItem('is_guest');
            localStorage.removeItem('user_info');
          }
        },
        {
          auth: t.auth,
          teacher: !!t.teacher,
          username: t.teacher ? '王老师' : '体验用户',
          role: t.teacher ? 'teacher' : 'student',
        }
      );
      await page.goto(t.url, { waitUntil: 'networkidle2', timeout: 90000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 2500));
      if (t.openModule) {
        await page.evaluate(() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const hit = btns.find((b) => b.textContent && b.textContent.includes('AI 问答'));
          if (hit) hit.click();
        });
        await new Promise((r) => setTimeout(r, 1800));
      }
      const file = path.join(OUT, `${vpName}-${t.name}.png`);
      await page.screenshot({ path: file, fullPage: false });
      results.push(file);
      console.log('SAVED', file);
      await page.close();
    }
  }

  await browser.close();
  console.log('DONE', results.length, 'screenshots →', OUT);
})().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});
