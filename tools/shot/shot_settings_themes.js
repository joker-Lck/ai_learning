const puppeteer = require('puppeteer-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://101.201.80.167:8000';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });

  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(BASE + '/app/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.evaluate((th) => {
      localStorage.setItem('qizhi-theme', th);
      localStorage.setItem('auth_token', 'qa');
      localStorage.setItem('is_guest', 'false');
      localStorage.setItem('user_info', JSON.stringify({ id: 2, username: 'teacher', role: 'teacher', displayName: 'teacher' }));
    }, theme);
    await page.goto(BASE + '/app/settings/models.html', { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 3500));
    await page.screenshot({ path: `F:/项目/ai教学辅助系统/output/settings-${theme}.png`, fullPage: true });
    console.log('saved', theme);
    await page.close();
  }
  await browser.close();
})();
