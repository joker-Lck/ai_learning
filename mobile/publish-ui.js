/**
 * 发布移动端界面热更新包
 *
 * 将 frontend 静态导出发布到 backend/data/mobile_app/
 * 手机 App 通过 server.url 加载 /app/，发布后立即生效，无需重装 APK
 *
 * 用法:
 *   node mobile/publish-ui.js
 *   node mobile/publish-ui.js --version 1.2.0 --notes "修复登录跳转"
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_CANDIDATES = [
  path.join(ROOT, 'frontend', 'out'),
  path.join(ROOT, 'frontend', '.next-mobile'),
  path.join(__dirname, 'www'),
];
const DEST = path.join(ROOT, 'data', 'mobile_app');

function resolveSource() {
  for (const dir of OUT_CANDIDATES) {
    if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  }
  return null;
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { version: null, notes: '' };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--version' && args[i + 1]) out.version = args[++i];
    if (args[i] === '--notes' && args[i + 1]) out.notes = args[++i];
  }
  return out;
}

function bumpPatch(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v || '1.0.0');
  if (!m) return '1.0.1';
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

function main() {
  const src = resolveSource();
  if (!src) {
    console.error('未找到界面包（index.html）。请先构建：');
    console.error('  cd mobile && npm run build:web && node scripts/sync-web.js');
    process.exit(1);
  }

  const { version, notes } = parseArgs();
  const metaPath = path.join(DEST, 'version.json');
  let prev = {};
  if (fs.existsSync(metaPath)) {
    try { prev = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch {}
  }
  const uiVersion = version || bumpPatch(prev.ui_version || prev.version);

  // 清空并复制
  if (fs.existsSync(DEST)) fs.rmSync(DEST, { recursive: true, force: true });
  copyDir(src, DEST);

  const meta = {
    ui_version: uiVersion,
    version: uiVersion,
    published_at: new Date().toISOString(),
    changelog: notes || `界面更新 ${uiVersion}`,
    source: path.relative(ROOT, src),
  };
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');


  // 注入真实构建版本（防止“版本号更新、界面未更新”）
  try {
    const { execSync } = require('child_process');
    execSync('python "' + __dirname + '/inject-ui-version.py"', { stdio: 'inherit' });
  } catch (e) {
    console.warn('inject-ui-version failed', e && e.message);
  }
  try {
    const { execSync: execSync2 } = require('child_process');
    execSync2('python "' + path.join(ROOT, 'tools', 'deploy', 'fix_nested_assets.py') + '"', { stdio: 'inherit' });
  } catch (e) {
    console.warn('fix_nested_assets', e && e.message);
  }

  console.log('========== 界面热更新已发布 ==========');
  console.log('版本:   ', uiVersion);
  console.log('目录:   ', DEST);
  console.log('手机端:  打开 App 即自动加载新界面（无需重装）');
  console.log('======================================');
}

main();
