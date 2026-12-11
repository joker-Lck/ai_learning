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
    if (custom && custom.trim()) return custom.trim().replace(/\/+$/, '');
  } catch {}
  const env = process.env.NEXT_PUBLIC_API_URL || '/api';
  return env.replace(/\/api\/?$/, '');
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

function remoteUiUrl(apiBase: string): string {
  return `${apiBase}/app/`;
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

    // 已是线上模式：只要能打开就已是最新
    if (isRemoteUi()) {
      if (remote !== current) {
        try { localStorage.setItem(UI_VER_KEY, remote); } catch {}
      }
      return info;
    }

    // 本地模式：服务端版本更新则切到线上界面
    if (remote && remote !== current) {
      try {
        localStorage.setItem(UI_VER_KEY, remote);
        localStorage.setItem(UI_REMOTE_KEY, '1');
      } catch {}
      const url = remoteUiUrl(apiBase);
      if (!opts.silent) {
        // 给提示一帧再跳转
        console.log(`[OTA] 界面更新 ${current} → ${remote}，加载线上界面`);
      }
      window.location.replace(url);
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
    window.location.replace(remoteUiUrl(apiBase));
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
  window.location.replace('/');
}
