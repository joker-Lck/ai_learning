/**
 * 统一 API 基址 — 支持运行时配置（App 设置里改服务器地址，无需重装）
 *
 * 优先级：
 *   1. localStorage['api_base_url']  — 用户在设置页填写
 *   2. process.env.NEXT_PUBLIC_API_URL — 构建时默认
 *   3. '/api'                        — 同源相对路径（Web 开发）
 */

const STORAGE_KEY = 'api_base_url';

/** 读取当前 API 基址（保证以 /api 结尾或完整 URL） */
export function getApiBase(): string {
  if (typeof localStorage !== 'undefined') {
    try {
      const custom = localStorage.getItem(STORAGE_KEY);
      if (custom && custom.trim()) return normalizeApiBase(custom.trim());
    } catch {}
  }
  return normalizeApiBase(process.env.NEXT_PUBLIC_API_URL || '/api');
}

/** 归一：去掉末尾斜杠，保证路径包含 /api */
export function normalizeApiBase(url: string): string {
  let u = url.trim().replace(/\/+$/, '');
  if (!u) return '/api';
  // 已是相对 /api
  if (u === '/api') return '/api';
  // 以 /api 结尾
  if (u.endsWith('/api')) return u;
  // 主机名/带路径但无 /api
  if (/^https?:\/\//i.test(u)) return `${u}/api`;
  // 相对路径
  if (u.startsWith('/')) return `${u}/api`;
  return `/api`;
}

/** 写入自定义 API 基址；传空字符串恢复默认 */
export function setApiBase(url: string): void {
  if (typeof localStorage === 'undefined') return;
  const trimmed = (url || '').trim();
  if (!trimmed) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, normalizeApiBase(trimmed));
}

/** 构建时默认值（设置页展示用） */
export function getDefaultApiBase(): string {
  return normalizeApiBase(process.env.NEXT_PUBLIC_API_URL || '/api');
}

export default getApiBase;
