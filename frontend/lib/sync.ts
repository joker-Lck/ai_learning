/**
 * 多设备学习状态同步 — 「换台设备接着学」
 *
 * - reportLearningPosition：防抖上报当前学习位置（路由/标题/细粒度位置）
 * - fetchLearningState：拉取云端状态（最后位置 + 待复习 + 到期错题）
 * - 待复习清单增删直接走 api
 *
 * 本地缓存用 userScopedKey 隔离，断网/未登录时也能先恢复上次状态。
 */

import api from './api';
import { userScopedKey } from './user-session';

const CACHE_KEY = 'learning_state';
const DEVICE_KEY = 'device_id';

export interface ReviewItem {
  source?: string;
  ref_id?: number | string | null;
  title?: string;
  kind?: string;
  added_at?: string;
}

export interface LearningState {
  last_route: string;
  last_title: string;
  last_position: Record<string, unknown>;
  review_list: ReviewItem[];
  device_id: string;
  updated_at?: string;
  has_state?: boolean;
  due_error_notes?: { id?: number; title?: string; next_review?: string }[];
}

/** 稳定设备标识（同浏览器/同 App 容器保持不变） */
export function getDeviceId(): string {
  if (typeof localStorage === 'undefined') return 'unknown';
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'unknown';
  }
}

function cacheKey(): string {
  try {
    return userScopedKey(CACHE_KEY);
  } catch {
    return CACHE_KEY;
  }
}

export function readLocalState(): LearningState | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(cacheKey());
    return raw ? (JSON.parse(raw) as LearningState) : null;
  } catch {
    return null;
  }
}

export function writeLocalState(state: Partial<LearningState>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const prev = readLocalState() || {
      last_route: '',
      last_title: '',
      last_position: {},
      review_list: [],
      device_id: getDeviceId(),
    };
    const merged = { ...prev, ...state, device_id: getDeviceId() };
    localStorage.setItem(cacheKey(), JSON.stringify(merged));
  } catch {
    /* 忽略缓存失败 */
  }
}

/** 拉取云端状态并回写本地缓存（先本地后云端的两段式） */
export async function fetchLearningState(): Promise<LearningState | null> {
  const local = readLocalState();
  try {
    const res: any = await api.getLearningState();
    if (res?.success && res.data) {
      const s = res.data as LearningState;
      writeLocalState(s);
      return s;
    }
    return local;
  } catch {
    return local;
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: { route: string; title?: string; position?: unknown } | null = null;

/** 防抖上报学习位置（500ms 内多次调用合并） */
export function reportLearningPosition(
  route: string,
  title?: string,
  position?: unknown,
  opts: { immediate?: boolean } = {},
): void {
  if (!route) return;
  pending = { route, title, position };
  writeLocalState({ last_route: route, last_title: title || '', last_position: (position as Record<string, unknown>) || {} });

  const flush = () => {
    timer = null;
    const p = pending;
    pending = null;
    if (!p) return;
    api
      .reportLearningPosition({
        route: p.route,
        title: p.title || '',
        position: p.position || {},
        device_id: getDeviceId(),
      })
      .catch(() => {
        /* 上报失败静默，本地缓存已更新 */
      });
  };

  if (opts.immediate) {
    if (timer) clearTimeout(timer);
    flush();
    return;
  }
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 500);
}

/** 进入页面时调用：恢复状态 + 上报当前位置 */
export async function syncOnEnter(route: string, title: string): Promise<LearningState | null> {
  reportLearningPosition(route, title);
  return fetchLearningState();
}

export function reviewItemId(item: ReviewItem): string {
  const src = item.source || 'manual';
  return item.ref_id != null ? `${src}:${item.ref_id}` : `${src}:${item.title || ''}`;
}

export async function addReviewItem(item: {
  source?: string;
  ref_id?: number | string | null;
  title: string;
  kind?: string;
}): Promise<void> {
  writeLocalState({
    review_list: [
      { ...item, added_at: new Date().toISOString() },
      ...((readLocalState()?.review_list || []).filter((r) => reviewItemId(r) !== reviewItemId(item as ReviewItem))),
    ].slice(0, 50),
  });
  try {
    await api.addReviewItem(item);
    await fetchLearningState();
  } catch {
    /* 本地已记录 */
  }
}

export async function removeReviewItem(reviewId: string): Promise<void> {
  const local = readLocalState();
  if (local) {
    writeLocalState({
      review_list: local.review_list.filter((r) => reviewItemId(r) !== reviewId),
    });
  }
  try {
    await api.removeReviewItem(reviewId);
    await fetchLearningState();
  } catch {
    /* 本地已移除 */
  }
}
