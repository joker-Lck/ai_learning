// 浏览器级模块巡检：逐个打开模块，收集控制台错误
const modules = [
  'tutor', 'quiz', 'analytics', 'path', 'resources',
  'profile', 'assessment', 'rag', 'collaboration',
];
const out = [];
await websearchTab.goto('http://localhost:3005/dashboard');
await websearchTab.playwright.waitForTimeout(2500);

for (const m of modules) {
  await websearchTab.goto('http://localhost:3005/dashboard?module=' + m);
  await websearchTab.playwright.waitForTimeout(2200);
  const state = await websearchTab.playwright.domSnapshot();
  const title = (state.match(/heading ([^,\n]+)/) || [])[1] || '?';
  const hasError = /错误|失败|Error|异常/.test(state);
  out.push({ module: m, title: title.trim().slice(0, 20), errorText: hasError });
}
// 独立页面
for (const p of ['/notes', '/classroom', '/pbl', '/exam', '/capture']) {
  await websearchTab.goto('http://localhost:3005' + p);
  await websearchTab.playwright.waitForTimeout(2000);
  const state = await websearchTab.playwright.domSnapshot();
  const hasError = /错误|失败|Error|异常/.test(state);
  out.push({ module: p, title: (state.match(/heading ([^,\n]+)/) || [])[1]?.trim().slice(0, 20) || '?', errorText: hasError });
}
const logs = await websearchTab.dev.logs({ levels: ['error'], limit: 40 });
nodeRepl.write(JSON.stringify(out, null, 1));
nodeRepl.write('\nconsole errors:\n' + JSON.stringify(logs.map(l => l.message.slice(0, 130)), null, 1));
