const puppeteer = require('puppeteer-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://101.201.80.167:8000';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/app/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
  // simulate old APK shell: NO __APK_VERSION__ injected
  await page.evaluate(() => {
    localStorage.setItem('qizhi-theme', 'dark');
    localStorage.setItem('auth_token', 'qa');
    localStorage.setItem('is_guest', 'false');
    localStorage.setItem('user_info', JSON.stringify({ id: 2, username: 'teacher', role: 'teacher', displayName: 'teacher' }));
    // simulate the old dirty data that blocked updates
    localStorage.setItem('qizhi_apk_version', '2.0.2');
  });
  await page.goto(BASE + '/app/dashboard.html', { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 3000));

  const info = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      hasDialog: !!dialog,
      dialogText: dialog ? dialog.innerText.slice(0, 200) : null,
      installed: (window).__APK_VERSION__ || '(none - old shell)',
    };
  });
  console.log(JSON.stringify(info, null, 2));
  await page.screenshot({ path: 'F:/项目/ai教学辅助系统/output/update-prompt-check.png', fullPage: false });
  await browser.close();
})();
