/**
 * 构建 Web 静态导出（供 Capacitor 打包）
 *
 * 环境变量：
 *   NEXT_PUBLIC_API_URL  手机可访问的后端 API，例如 http://192.168.1.100:8000/api
 *                        默认 http://10.0.2.2:8000/api（Android 模拟器访问本机）
 */
const { spawnSync } = require('child_process');
const path = require('path');

const FRONTEND = path.resolve(__dirname, '../../frontend');
const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://10.0.2.2:8000/api';

console.log(`[build-web] BUILD_TARGET=mobile NEXT_PUBLIC_API_URL=${apiUrl}`);

const r = spawnSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['next', 'build'],
  {
    cwd: FRONTEND,
    env: {
      ...process.env,
      BUILD_TARGET: 'mobile',
      NODE_ENV: 'production',
      NEXT_PUBLIC_API_URL: apiUrl,
    },
    stdio: 'inherit',
    shell: true,
  }
);

if (r.status !== 0) {
  process.exit(r.status || 1);
}

console.log('[build-web] done');
