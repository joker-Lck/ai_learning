/**
 * 移动端界面热更新（OTA）
 *
 * 原理：
 * - 本地安装包内自带一份界面（离线兜底）
 * - 启动时请求 {API}/api/app/version
 * - 服务端有更新版本时，切换到 {API}/app/ 线上界面
 * - 发布新界面只需执行 mobile/publish-ui.js，手机端无需重装
 */

const UI_VER_KEY = 'qizhi_ui_version';
const UI_REMOTE_KEY = 'qizhi_ui_remote';
const UI_OTA_ENABLED_KEY = 'qizhi_ui_ota'; // '1' 开启（默认开启）

export interface UiVersionInfo {
  ui_version: string;
  published_at: string;
  app_version: string;
  bundle_url: string;
  changelog: string;
}

function getApiBaseRaw(): string {
  try {
    const custom = localStorage.getItem('api_base_url');
    if (custom && custom.trim()) return normalizeOrigin(custom.trim());
  } catch {}
  const env = process.env.NEXT_PUBLIC_API_URL || '/api';
  return normalizeOrigin(env);
}

/** 去掉末尾 /api，得到站点根 */
function normalizeOrigin(url: string): string {
  return url.trim().replace(/\/+$/, '').replace(/\/api$/, '');
}

function isNativeShell(): boolean {
  try {
    const w = window as unknown as { Capacitor?: unknown };
    return Boolean(w.Capacitor) || window.location.protocol === 'capacitor:';
  } catch {
    return false;
  }
}

/** 应用内刷新，不跳出到系统浏览器 */
function refreshInPlace(url?: string): void {
  try {
    void clearAppCaches();
  } catch {}
  setTimeout(() => {
    try {
      if (url && !isNativeShell()) {
        window.location.replace(url);
        return;
      }
      // App 内：只刷新当前页，避免跳到外部网页
      window.location.reload();
    } catch {}
  }, 60);
}

async function clearAppCaches() {
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {}
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      // 保留 SW 但让其下次安装新版本；不注销，避免离线壳丢失
      void regs;
    }
  } catch {}
}

function remoteUiUrl(apiBase: string, path?: string, ver?: string): string {
  const origin = normalizeOrigin(apiBase);
  const bust = ver ? `?ui=${encodeURIComponent(ver)}` : '';
  // 保留当前页面，避免跳到 /app/ 登录页
  let p = path;
  if (!p && typeof window !== 'undefined') {
    p = window.location.pathname.replace(/^\/app/, '') || '/';
  }
  if (!p || p === '/') {
    const hasAuth =
      typeof localStorage !== 'undefined' &&
      (localStorage.getItem('auth_token') || localStorage.getItem('is_guest') === 'true');
    p = hasAuth ? '/dashboard.html' : '/index.html';
  }
  if (!p.endsWith('.html') && !p.includes('?')) {
    if (p !== '/' && !p.endsWith('/')) p += '.html';
    if (p === '/') p = '/index.html';
  }
  return `${origin}/app${p.startsWith('/') ? p : '/' + p}${bust}`;
}

export function isOtaEnabled(): boolean {
  try {
    return localStorage.getItem(UI_OTA_ENABLED_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setOtaEnabled(on: boolean): void {
  try {
    localStorage.setItem(UI_OTA_ENABLED_KEY, on ? '1' : '0');
  } catch {}
}

/** 当前界面版本（本地或已切到线上） */
export function getCurrentUiVersion(): string {
  // 以真实构建产物为准，避免 localStorage 显示新版但界面仍是旧文件
  try {
    const w = window as unknown as { __QIZHI_UI_VERSION__?: string };
    if (w.__QIZHI_UI_VERSION__) return w.__QIZHI_UI_VERSION__;
  } catch {}
  try {
    return localStorage.getItem(UI_VER_KEY) || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/** 是否处于线上界面模式 */
export function isRemoteUi(): boolean {
  try {
    return localStorage.getItem(UI_REMOTE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * 检查并应用界面更新
 * @param opts.silent 不弹提示
 * @returns 版本信息
 */
export async function checkUiUpdate(opts: { silent?: boolean } = {}): Promise<UiVersionInfo | null> {
  if (typeof window === 'undefined') return null;
  if (!isOtaEnabled()) return null;

  const apiBase = getApiBaseRaw();
  if (!apiBase || apiBase === '') return null;

  try {
    const res = await fetch(`${apiBase}/api/app/version`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      // 12 秒超时
      signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const info: UiVersionInfo = json?.data || json;
    if (!info?.ui_version) return null;

    const current = getCurrentUiVersion();
    const remote = info.ui_version;

    // 已是线上模式：页面已是新版则只同步 key，避免黑屏刷新
    if (isRemoteUi()) {
      if (remote !== current) {
        let pageVer = ''
        try {
          const w = window as unknown as { __QIZHI_UI_VERSION__?: string }
          pageVer = w.__QIZHI_UI_VERSION__ || ''
        } catch {}
        try {
          localStorage.setItem(UI_VER_KEY, remote)
          localStorage.setItem(UI_REMOTE_KEY, '1')
        } catch {}
        // 只有当前页面确实旧了才刷新
        if (pageVer && pageVer !== remote) {
          console.log(`[OTA] 线上界面 ${current} → ${remote}，刷新`)
          refreshInPlace()
        }
      }
      return info;
    }

    // 本地模式：服务端版本更新则切到线上界面
    if (remote && remote !== current) {
      try {
        localStorage.setItem(UI_VER_KEY, remote);
        localStorage.setItem(UI_REMOTE_KEY, '1');
      } catch {}
      const url = remoteUiUrl(apiBase, undefined, remote);
      if (!opts.silent) {
        console.log(`[OTA] 界面更新 ${current} → ${remote}`);
      }
      // App 内不跳外部网页，只刷新；浏览器环境才切到线上 URL
      refreshInPlace(url);
      return info;
    }

    // 版本相同：记录服务端版本
    if (remote && current === '0.0.0') {
      try { localStorage.setItem(UI_VER_KEY, remote); } catch {}
    }
    return info;
  } catch {
    // 网络失败：保持本地界面
    return null;
  }
}

/** 手动「获取最新界面」 */
export async function pullLatestUi(): Promise<{ ok: boolean; message: string }> {
  const apiBase = getApiBaseRaw();
  try {
    const res = await fetch(`${apiBase}/api/app/version`);
    const json = await res.json();
    const info: UiVersionInfo = json?.data || json;
    if (!info?.ui_version) {
      return { ok: false, message: '服务端未发布界面包' };
    }
    localStorage.setItem(UI_VER_KEY, info.ui_version);
    localStorage.setItem(UI_REMOTE_KEY, '1');
    refreshInPlace(remoteUiUrl(apiBase, undefined, info.ui_version));
    return { ok: true, message: `正在加载界面 ${info.ui_version}` };
  } catch {
    return { ok: false, message: '无法连接服务器，稍后重试' };
  }
}

/** 切回安装包内置界面（离线） */
export function useBundledUi(): void {
  try {
    localStorage.removeItem(UI_REMOTE_KEY);
    localStorage.removeItem(UI_VER_KEY);
  } catch {}
  const hasAuth =
    typeof localStorage !== 'undefined' &&
    (localStorage.getItem('auth_token') || localStorage.getItem('is_guest') === 'true');
  refreshInPlace(hasAuth ? '/dashboard.html' : '/index.html');
}
