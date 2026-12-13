
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = "http://101.201.80.167:8000";
const WEB = "http://101.201.80.167:8000/app/";
const OUT = "F:\\\u9879\u76ee\\ai\u6559\u5b66\u8f85\u52a9\u7cfb\u7edf\\output\\qa-loop";
const CYCLE = 20;

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });
  const pages = [
    { name: 'login', url: BASE + '/app/index.html', auth: false },
    { name: 'dashboard', url: BASE + '/app/dashboard.html', auth: true },
    { name: 'tutor', url: BASE + '/app/dashboard.html?module=tutor', auth: true },
    { name: 'library', url: BASE + '/app/offline-library.html', auth: true },
  ];
  for (const p of pages) {
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await page.goto(BASE + '/app/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.evaluate((auth) => {
        try {
          localStorage.setItem('qizhi-theme', 'dark');
          localStorage.setItem('qizhi_ui_remote', '1');
          if (auth) {
            localStorage.setItem('auth_token', '');localStorage.setItem('is_guest', 'true');
            localStorage.setItem('is_guest', 'false');
            localStorage.setItem('user_info', JSON.stringify({ id: 1, username: 'QA', role: 'student', displayName: 'QA' }));
            localStorage.setItem('onboarding_done_QA', '1');
            localStorage.setItem('onboarding_done_default', '1');
          } else {
            localStorage.removeItem('auth_token');
          }
        } catch (e) {}
      }, p.auth);
      await page.goto(p.url, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
      await new Promise(r => setTimeout(r, 1800));
      const file = path.join(OUT, `cycle${CYCLE}-${p.name}.png`);
      await page.screenshot({ path: file, fullPage: false });
      console.log('SHOT', file);
      await page.close();
    } catch (e) {
      console.log('SHOT_FAIL', p.name, e.message);
    }
  }
  await browser.close();
})();
