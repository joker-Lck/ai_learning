/**
 * 版本检测：APK 安装包 + 界面热更新
 * 规则：
 *  - 小更新：可「稍后」继续使用
 *  - 大版本 / 落后过多 / force 标记：必须更新
 */
export interface ApkRelease {
  version: string;
  version_code: number;
  apk_url: string;
  size: string;
  notes: string;
  published_at: string;
  /** 服务端标记必须更新 */
  force?: boolean;
}

const APK_VER_KEY = 'qizhi_apk_version';
const SKIP_KEY = 'qizhi_update_skip';

/**
 * 已安装 APK 版本：
 *  1. 只认 Android 壳注入的 window.__APK_VERSION__（真实 versionName）
 *  2. 旧壳拿不到 → 按 1.0.0 处理，保证能弹出更新提示
 *  3. 不信任 localStorage：历史版本曾在下载前提前写入，会误判为已安装
 */
export function getInstalledApkVersion(): string {
  try {
    // 清掉历史误写的版本记录（下载前写入的脏数据）
    if (localStorage.getItem(APK_VER_KEY)) {
      localStorage.removeItem(APK_VER_KEY);
    }
    const injected = (window as any).__APK_VERSION__;
    if (typeof injected === 'string' && /^[\d.]+$/.test(injected)) return injected;
  } catch {}
  return '1.0.0';
}

export function parseVersion(v: string): number[] {
  return String(v || '0.0.0')
    .split('.')
    .map((x) => parseInt(x, 10) || 0);
}

/** a 是否比 b 新 */
export function isNewerVersion(a: string, b: string): boolean {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

/** 版本落后多少个 patch/minor 粗略刻度 */
export function versionLag(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  // a 落后 b 多少
  const majorDiff = (pb[0] || 0) - (pa[0] || 0);
  const minorDiff = (pb[1] || 0) - (pa[1] || 0);
  const patchDiff = (pb[2] || 0) - (pa[2] || 0);
  return majorDiff * 100 + minorDiff * 10 + patchDiff;
}

function siteOrigin(): string {
  try {
    const custom = localStorage.getItem('api_base_url');
    if (custom?.trim()) return custom.trim().replace(/\/+$/, '').replace(/\/api$/, '');
  } catch {}
  return (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/api\/?$/, '');
}

export async function fetchApkRelease(): Promise<ApkRelease | null> {
  const origin = siteOrigin();
  try {
    const res = await fetch(`${origin}/api/app/release`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined,
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data as ApkRelease) || null;
  } catch {
    return null;
  }
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  /** 必须更新（无法稍后） */
  required: boolean;
  release: ApkRelease | null;
  installed: string;
  reason: string;
}

export async function checkApkUpdate(): Promise<UpdateCheckResult> {
  const installed = getInstalledApkVersion();
  const none = { hasUpdate: false, required: false, release: null, installed, reason: '' };
  const release = await fetchApkRelease();
  if (!release?.version) return none;

  const hasUpdate = isNewerVersion(release.version, installed);
  if (!hasUpdate && !release.force) return none;

  const lag = versionLag(installed, release.version);
  const major = (parseVersion(release.version)[0] || 0) > (parseVersion(installed)[0] || 0);
  const required = Boolean(release.force) || major || lag >= 10;

  const reason = release.force
    ? '此为重要更新，需安装后使用'
    : major
    ? '大版本升级，需要安装'
    : required
    ? '版本过旧，请更新后继续'
    : '';

  return { hasUpdate: true, required, release, installed, reason };
}

/** 计算 APK 完整下载地址 */
export function getDownloadUrl(release: ApkRelease): string {
  let url = release.apk_url || '';
  try {
    if (url.startsWith('/')) {
      url = siteOrigin() + url;
    } else if (url && !/^https?:\/\//i.test(url)) {
      url = siteOrigin() + '/' + url.replace(/^\/+/, '');
    }
  } catch {}
  return url;
}

export function downloadAndInstall(release: ApkRelease): void {
  try {
    // 不提前写入版本号——只有 Android 壳注入的 __APK_VERSION__ 才是已安装凭据
    localStorage.removeItem(SKIP_KEY);
  } catch {}
  // 先询问「允许安装未知应用」权限（Android 壳弹系统式询问框）
  try {
    const bridge = (window as any).AndroidInstall;
    if (bridge && typeof bridge.canInstall === 'function' && !bridge.canInstall()) {
      bridge.requestPermission();
      // 授权后壳层会自动继续安装，此处不直接下载，避免下载完装不了
      return;
    }
  } catch {}
  // 相对路径补全为服务器绝对地址，避免变成 https://localhost/...
  let url = release.apk_url || '';
  try {
    if (url.startsWith('/')) {
      url = siteOrigin() + url;
    } else if (url && !/^https?:\/\//i.test(url)) {
      url = siteOrigin() + '/' + url.replace(/^\/+/, '');
    }
  } catch {}
  if (typeof window !== 'undefined' && url) {
    // 优先走 WebView 的 DownloadListener（Android 壳接管下载并拉起安装）
    try {
      window.location.href = url;
      return;
    } catch {}
    // 兜底：新标签下载
    const w = window.open(url, '_blank', 'noopener,noreferrer');
    if (!w) {
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = 'qizhi.apk';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch {}
    }
  }
}

export function skipThisVersion(version: string): void {
  try {
    localStorage.setItem(SKIP_KEY, version);
  } catch {}
}

export function getSkippedVersion(): string {
  try {
    return localStorage.getItem(SKIP_KEY) || '';
  } catch {
    return '';
  }
}
