/**
 * 统一用户会话模型 — 所有端（Web / PWA / 移动壳 / 教师端 / 学生端）共用
 *
 * 约定：
 * - 唯一存储键：localStorage['user_info']（AppUser JSON）
 * - 唯一令牌键：localStorage['auth_token']
 * - 游客标记：localStorage['is_guest']
 * - 角色归一：user → student；仅 student / teacher / admin / guest
 */

export type UserRole = 'student' | 'teacher' | 'admin' | 'guest';

export interface AppUser {
  id: number;
  username: string;
  role: UserRole;
  /** 显示名，缺省为 username */
  displayName: string;
  email?: string;
}

const USER_KEY = 'user_info';
const TOKEN_KEY = 'auth_token';
const GUEST_KEY = 'is_guest';

/** 角色归一 */
export function normalizeRole(raw: unknown): UserRole {
  const r = String(raw || '').toLowerCase();
  if (r === 'teacher') return 'teacher';
  if (r === 'admin') return 'admin';
  if (r === 'guest') return 'guest';
  // 存量 'user' / 空 / 其它 → student
  return 'student';
}

/** 构造标准 AppUser（自动补 displayName、归一 role） */
export function makeAppUser(raw: {
  id?: number | string;
  username?: string;
  role?: string;
  email?: string;
  displayName?: string;
} | null | undefined): AppUser {
  const username = String(raw?.username || '用户');
  const role = normalizeRole(raw?.role);
  const displayName = String(raw?.displayName || username).trim() || username;
  return {
    id: Number(raw?.id) || 0,
    username,
    role,
    displayName,
    ...(raw?.email ? { email: String(raw.email) } : {}),
  };
}

/** 角色中文名（展示统一） */
export function roleLabel(role: UserRole | string | undefined): string {
  switch (normalizeRole(role)) {
    case 'teacher': return '教师';
    case 'admin': return '管理员';
    case 'guest': return '游客';
    default: return '学生';
  }
}

/** 读取当前用户（已归一；无则 null） */
export function readUser(): AppUser | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return makeAppUser(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** 写入用户信息（唯一入口，保证各端字段一致） */
export function writeUser(raw: {
  id?: number | string;
  username?: string;
  role?: string;
  email?: string;
  displayName?: string;
}): AppUser {
  const user = makeAppUser(raw);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

/** 清除用户信息（不负责各业务缓存） */
export function clearUser(): void {
  localStorage.removeItem(USER_KEY);
}

/** 是否游客 */
export function isGuest(): boolean {
  return localStorage.getItem(GUEST_KEY) === 'true' || readUser()?.role === 'guest';
}

/** 是否教师 / 管理员 */
export function isTeacher(): boolean {
  const u = readUser();
  return u?.role === 'teacher' || u?.role === 'admin';
}

/** 是否学生 */
export function isStudent(): boolean {
  const u = readUser();
  return u?.role === 'student';
}

/** 用户名（缓存 key 用；无则 default） */
export function getUsername(): string {
  return readUser()?.username || 'default';
}

/** 展示名（问候语、角标等） */
export function getDisplayName(fallback = '同学'): string {
  const u = readUser();
  return u?.displayName || u?.username || fallback;
}

/** 头像首字母 */
export function getAvatarLetter(fallback = 'U'): string {
  const u = readUser();
  const s = u?.displayName || u?.username || fallback;
  return s.charAt(0).toUpperCase();
}

/** 按用户隔离的 localStorage key */
export function userScopedKey(prefix: string, suffix = ''): string {
  return `${prefix}_${getUsername()}${suffix}`;
}

/** 令牌 */
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/**
 * 退出登录：统一清理令牌、用户信息与按用户隔离的缓存
 */
export function clearSession(): void {
  const username = getUsername();
  clearUser();
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(GUEST_KEY);
  localStorage.removeItem('session_start');

  if (username && username !== 'default') {
    const exact = [
      `activity_logs_${username}`,
      `generated_resources_${username}`,
      `profile_${username}`,
      `radar_ai_scores_${username}`,
      `onboarding_done_${username}`,
    ];
    for (const k of exact) localStorage.removeItem(k);

    // courses_xxx / grades_xxx 前缀缓存
    const doomed: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(`courses_${username}_`) || k.startsWith(`grades_${username}_`))) {
        doomed.push(k);
      }
    }
    for (const k of doomed) localStorage.removeItem(k);
  }
}

/** 从 JWT 解析用户（用于 restore 兜底） */
export function userFromToken(token: string | null | undefined): AppUser | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1] ?? ''));
    return makeAppUser({
      id: payload.user_id ?? payload.id ?? 0,
      username: payload.username || payload.sub || '用户',
      role: payload.role,
    });
  } catch {
    return null;
  }
}

/** 恢复会话：优先本地 user_info，缺则从 JWT 还原，并写回归一后的结构 */
export function restoreSession(): AppUser | null {
  if (isGuest()) {
    return writeUser({ id: 0, username: '游客', role: 'guest', displayName: '游客' });
  }
  const token = getToken();
  if (!token) return null;

  const fromStore = readUser();
  const fromJwt = userFromToken(token);
  const merged = makeAppUser({
    id: fromStore?.id ?? fromJwt?.id ?? 0,
    username: fromStore?.username ?? fromJwt?.username ?? '用户',
    role: fromStore?.role ?? fromJwt?.role,
    email: fromStore?.email,
    displayName: fromStore?.displayName ?? fromJwt?.displayName,
  });
  return writeUser(merged);
}

export const UserSession = {
  normalizeRole,
  makeAppUser,
  roleLabel,
  readUser,
  writeUser,
  clearUser,
  isGuest,
  isTeacher,
  isStudent,
  getUsername,
  getDisplayName,
  getAvatarLetter,
  userScopedKey,
  getToken,
  setToken,
  clearSession,
  userFromToken,
  restoreSession,
};

export default UserSession;
