const puppeteer = require('puppeteer-core');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:3001';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: 'new',
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[console]', m.type(), m.text()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (const wait of [0, 100, 500, 1500, 3000]) {
    await new Promise((r) => setTimeout(r, wait));
    const info = await page.evaluate(() => ({
      attr: document.documentElement.getAttribute('data-theme'),
      scripts: document.querySelectorAll('script').length,
      hasProbe: typeof window.__probe,
      readyState: document.readyState,
    }));
    console.log('t+' + wait, JSON.stringify(info));
  }

  // 手动执行同样的初始化逻辑
  const r = await page.evaluate(() => {
    try {
      var t = localStorage.getItem('qizhi-theme');
      return { stored: t, before: document.documentElement.getAttribute('data-theme') };
    } catch (e) { return { err: String(e) }; }
  });
  console.log('manual probe', JSON.stringify(r));

  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
