const puppeteer = require('puppeteer-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://101.201.80.167:8000';
const OUT = 'F:\\项目\\ai教学辅助系统\\output\\qa-loop';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/app/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.evaluate(() => {
    localStorage.setItem('qizhi-theme', 'dark');
    localStorage.setItem('qizhi_ui_remote', '1');
    localStorage.setItem('auth_token', 'qa');
    localStorage.setItem('is_guest', 'false');
    localStorage.setItem('user_info', JSON.stringify({ id: 1, username: 'QA', role: 'student', displayName: 'QA' }));
    localStorage.setItem('qizhi_ui_version', '1.0.45');
  });
  await page.goto(BASE + '/app/settings/models.html', { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 5000));
  await page.screenshot({ path: OUT + '/check-settings.png', fullPage: true });
  console.log('saved', OUT + '/check-settings.png');
  await browser.close();
})();
