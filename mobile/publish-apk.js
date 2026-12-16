/**
 * 发布 Android 安装包到服务器（App 内会弹「发现新版本」）
 *
 * 用法:
 *   node mobile/publish-apk.js
 *   node publish-apk.js --version 1.1.0 --code 2 --notes "修复xx"
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const APK = path.join(ROOT, 'mobile', 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const DEST = path.join(ROOT, 'data', 'app_release');

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { version: null, code: null, notes: '', force: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--version' && args[i + 1]) out.version = args[++i];
    if (args[i] === '--code' && args[i + 1]) out.code = Number(args[++i]);
    if (args[i] === '--notes' && args[i + 1]) out.notes = args[++i];
    if (args[i] === '--force') out.force = true;
  }
  return out;
}

function bump(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v || '1.0.0');
  if (!m) return '1.0.1';
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

function main() {
  if (!fs.existsSync(APK)) {
    console.error('未找到 APK，请先构建：');
    console.error('  cd mobile/android && gradlew.bat assembleDebug');
    process.exit(1);
  }
  const { version, code, notes, force } = parseArgs();
  fs.mkdirSync(DEST, { recursive: true });

  let prev = {};
  const metaPath = path.join(DEST, 'release.json');
  if (fs.existsSync(metaPath)) {
    try { prev = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch {}
  }

  const ver = version || bump(prev.version || '1.0.0');
  const versionCode = code || (Number(prev.version_code) || 1) + 1;

  // 自动把版本号同步进 build.gradle，保证 APK 自身 versionName/versionCode 一致
  try {
    const gradlePath = path.join(ROOT, 'mobile', 'android', 'app', 'build.gradle');
    let gradle = fs.readFileSync(gradlePath, 'utf8');
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
    gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${ver}"`);
    fs.writeFileSync(gradlePath, gradle, 'utf8');
    console.log('build.gradle 已同步版本 ->', ver, `(code ${versionCode})`);
    console.log('注意：请重新构建 APK（gradlew assembleDebug）后再发布，否则安装包仍是旧版本号');
  } catch (e) {
    console.warn('同步 build.gradle 失败:', e && e.message);
  }

  fs.copyFileSync(APK, path.join(DEST, 'qizhi.apk'));
  const size = (fs.statSync(APK).size / 1024 / 1024).toFixed(1) + 'MB';
  const meta = {
    version: ver,
    version_code: versionCode,
    apk_url: '/app-release/qizhi.apk',
    size,
    notes: notes || `安装包更新 ${ver}`,
    force: Boolean(force),
    published_at: new Date().toISOString(),
  };
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');

  console.log('========== APK 更新包已发布 ==========');
  console.log('版本: ', ver, '(code', versionCode + ')');
  console.log('大小: ', size);
  console.log('目录: ', DEST);
  console.log('手机端: 打开 App 会提示「发现新版本」');
  console.log('=====================================');
}

main();
