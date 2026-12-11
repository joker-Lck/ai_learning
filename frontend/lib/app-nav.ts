/**
 * 统一前端路由跳转 — 同时兼容 Next.js 开发/部署 与 Capacitor 静态包
 *
 * Capacitor 的 www/ 导出为 *.html（dashboard.html 而非 /dashboard），
 * 直接 location.href='/dashboard' 会 404，导致登录后停在登录页。
 * 线上热更新界面挂在 /app/ 前缀下时，需保持在该前缀内跳转。
 */

function basePath(): string {
  if (typeof window === 'undefined') return '';
  try {
    // 热更新线上界面 /app/...
    if (window.location.pathname.startsWith('/app/') || window.location.pathname === '/app') {
      return '/app';
    }
  } catch {}
  return '';
}

function isStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { Capacitor?: unknown };
  if (w.Capacitor) return true;
  const proto = window.location.protocol;
  if (proto === 'capacitor:' || proto === 'file:') return true;
  // Capacitor androidScheme=https，本地资源服务器无端口
  if (window.location.hostname === 'localhost' && !window.location.port) return true;
  // 线上热更新静态包（/app/ 下 .html）
  if (basePath() === '/app') return true;
  return false;
}

/** 把应用路径解析为可加载的 URL */
export function appHref(path: string): string {
  const hashIdx = path.indexOf('#');
  const hash = hashIdx >= 0 ? path.slice(hashIdx) : '';
  let rest = hashIdx >= 0 ? path.slice(0, hashIdx) : path;
  const qIdx = rest.indexOf('?');
  const query = qIdx >= 0 ? rest.slice(qIdx) : '';
  let pathname = qIdx >= 0 ? rest.slice(0, qIdx) : rest;

  if (!pathname.startsWith('/')) pathname = '/' + pathname;

  const base = basePath();

  if (!isStaticHost()) {
    return pathname + query + hash;
  }

  // 静态包
  if (pathname === '/' || pathname === '') {
    return (base || '') + '/index.html' + query + hash;
  }
  if (pathname.endsWith('.html')) {
    return base + pathname + query + hash;
  }
  // /settings/models → /settings/models.html
  return base + pathname + '.html' + query + hash;
}

/** 跳转到应用内页面 */
export function appNavigate(path: string): void {
  if (typeof window === 'undefined') return;
  window.location.href = appHref(path);
}

/** 替换当前页（不留历史） */
export function appReplace(path: string): void {
  if (typeof window === 'undefined') return;
  window.location.replace(appHref(path));
}

export default appNavigate;
