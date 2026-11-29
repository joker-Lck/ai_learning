/**
 * 课件导出 API — 自包含 fetch 封装（不修改 frontend/lib/api.ts）
 * token 取 localStorage.getItem('auth_token')
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

export interface CoursewareSlide {
  title?: string;
  subtitle?: string;
  content?: string[];
  notes?: string;
  narration?: string;
  type?: 'slide' | 'quiz' | 'discussion' | string;
  quiz?: {
    question?: string;
    options?: string[];
    answer?: string | number;
    explanation?: string;
    answer_index?: number | null;
  };
  interactive?: { kind?: string; params?: Record<string, unknown>; caption?: string };
  whiteboard?: { actions?: any[]; diagram?: string };
  bubbles?: string[];
}

export interface ExportPayload {
  title: string;
  format: 'pptx' | 'html' | 'mp4';
  slides?: CoursewareSlide[] | { title?: string; slides?: CoursewareSlide[] };
  session_scenes?: any[];
  session_id?: number;
  style?: string;
  with_narration?: boolean;
  student_version?: boolean;
}

export interface ExportResult {
  success: boolean;
  message: string;
  export_id?: number | null;
  file_path?: string;
  filename?: string;
  download_url?: string;
  degraded?: boolean;
  [key: string]: unknown;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers as Record<string, string> | undefined) },
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    throw new Error(`请求失败（HTTP ${res.status}）`);
  }
  if (!res.ok) {
    throw new Error(body?.message || body?.detail || `请求失败（HTTP ${res.status}）`);
  }
  return body as T;
}

/** POST /api/courseware/export — 导出 pptx/html/mp4 */
export async function exportCourseware(payload: ExportPayload): Promise<ExportResult> {
  return request<ExportResult>('/courseware/export', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** GET /api/courseware/exports — 我的导出记录 */
export async function listCoursewareExports(): Promise<{ success: boolean; data?: { exports?: any[] }; message?: string }> {
  return request('/courseware/exports');
}

/** 下载 URL（与后端 /api/courseware/{id}/download?format= 对齐） */
export function getCoursewareDownloadUrl(exportId: number, format: string): string {
  return `${API_BASE}/courseware/${exportId}/download?format=${encodeURIComponent(format)}`;
}
