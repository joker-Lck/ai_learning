const puppeteer = require('puppeteer-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://101.201.80.167:8000';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });

  for (const theme of ['dark', 'light']) {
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

    // check accent buttons computed style
    const info = await page.evaluate(() => {
      const results = [];
      for (const b of document.querySelectorAll('button')) {
        const cs = getComputedStyle(b);
        const bg = cs.backgroundColor;
        const color = cs.color;
        const text = (b.innerText || '').slice(0, 12);
        if (text.includes('修改密码') || text.includes('保存') || text.includes('夜间') || text.includes('白天') || text.includes('添加')) {
          results.push({ text, bg, color });
        }
      }
      return results;
    });
    console.log(theme, JSON.stringify(info, null, 1));
    await page.screenshot({ path: `F:/项目/ai教学辅助系统/output/settings-${theme}-v2.png`, fullPage: false });
    await page.close();
  }
  await browser.close();
})();
