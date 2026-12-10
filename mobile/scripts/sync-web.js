/**
 * 将 frontend 静态导出结果同步到 mobile/www
 * 用法：node scripts/sync-web.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FRONTEND = path.resolve(ROOT, '../frontend');
// Next.js output:'export' + distDir 的实际落盘位置
const OUT_CANDIDATES = [
  path.join(FRONTEND, 'out'),
  path.join(FRONTEND, '.next-mobile'),
];
const WWW = path.join(ROOT, 'www');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function resolveOut() {
  for (const dir of OUT_CANDIDATES) {
    if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  }
  return null;
}

function main() {
  const OUT = resolveOut();
  if (!OUT) {
    console.error('未找到静态导出（index.html），请先执行:');
    console.error('  cd frontend && BUILD_TARGET=mobile NODE_ENV=production npx next build');
    process.exit(1);
  }

  // 清空 www（保留目录）
  if (fs.existsSync(WWW)) {
    fs.rmSync(WWW, { recursive: true, force: true });
  }
  copyDir(OUT, WWW);

  // 确保 PWA 资源存在（manifest/sw 图标等）
  const pub = path.join(FRONTEND, 'public');
  if (fs.existsSync(pub)) {
    for (const f of fs.readdirSync(pub)) {
      const s = path.join(pub, f);
      const d = path.join(WWW, f);
      if (fs.statSync(s).isFile() && !fs.existsSync(d)) {
        fs.copyFileSync(s, d);
      }
    }
  }

  const count = fs.readdirSync(WWW).length;
  console.log(`已同步 ${path.relative(ROOT, OUT)} → mobile/www（顶层 ${count} 项）`);
}

main();
