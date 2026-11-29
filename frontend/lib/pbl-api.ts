/**
 * PBL 项目式学习 API 客户端 — 自包含 fetch 封装
 * token 取 localStorage.getItem('auth_token')，API_BASE 与 api.ts 保持一致
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: authHeaders((options.headers as Record<string, string>) || {}),
  });
  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      if (localStorage.getItem('is_guest') === 'true') {
        throw new Error('游客模式无法使用此功能');
      }
      localStorage.removeItem('auth_token');
    }
    throw new Error('认证已过期，请重新登录');
  }
  const json = await res.json();
  return json as T;
}

// ==================== 类型 ====================

export interface PblApiResponse<T = any> {
  success: boolean;
  message: string;
  error?: string | null;
  data?: T;
}

export interface PblMilestone {
  idx: number;
  title: string;
  objective: string;
  tasks: string[];
  deliverable: string;
  check_criteria: string[];
  estimated_days: number;
  status: 'pending' | 'in_progress' | 'done';
  notes: string;
  deliverable_text: string;
}

export interface PblPlan {
  title: string;
  summary: string;
  goal: string;
  skills_target: string[];
  milestones: PblMilestone[];
  resources_hint: string[];
  meta?: {
    topic?: string;
    subject?: string;
    weeks?: number;
    difficulty?: string;
  };
}

export interface PblMessage {
  id: number;
  project_id: number;
  milestone_idx: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

export interface PblProjectSummary {
  id: number;
  user_id: number;
  title: string;
  subject: string;
  goal: string;
  summary: string;
  status: 'planning' | 'active' | 'done';
  progress: number;
  created_at: string;
  updated_at: string;
}

export interface PblProjectDetail extends PblProjectSummary {
  plan: PblPlan;
  milestones: PblMilestone[];
  review: PblReview | null;
  messages: PblMessage[];
}

export interface PblReviewMilestone {
  idx: number;
  score: number;
  strengths: string[];
  gaps: string[];
}

export interface PblReview {
  overall_score: number;
  per_milestone: PblReviewMilestone[];
  skills_gained: string[];
  suggestions: string[];
  next_steps: string[];
}

export interface CreateProjectPayload {
  topic: string;
  subject?: string;
  goal?: string;
  weeks?: number;
  difficulty?: 'beginner' | 'intermediate' | 'advanced';
}

export interface UpdateMilestonePayload {
  status?: 'pending' | 'in_progress' | 'done';
  notes?: string;
  deliverable_text?: string;
}

// ==================== 接口 ====================

/** 创建项目 POST /api/pbl/projects */
export function createProject(payload: CreateProjectPayload) {
  return request<PblApiResponse<PblProjectDetail>>('/pbl/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** 我的项目列表 GET /api/pbl/projects */
export function listProjects() {
  return request<PblApiResponse<PblProjectSummary[]>>('/pbl/projects');
}

/** 项目详情 GET /api/pbl/projects/{id} */
export function getProject(id: number) {
  return request<PblApiResponse<PblProjectDetail>>(`/pbl/projects/${id}`);
}

/** 更新里程碑 PUT /api/pbl/projects/{id}/milestones/{idx} */
export function updateMilestone(id: number, idx: number, payload: UpdateMilestonePayload) {
  return request<PblApiResponse<{ milestone: PblMilestone; progress: number; status: string; milestones: PblMilestone[] }>>(
    `/pbl/projects/${id}/milestones/${idx}`,
    { method: 'PUT', body: JSON.stringify(payload) },
  );
}

/** 消息列表 GET /api/pbl/projects/{id}/messages?milestone_idx= */
export function getMessages(id: number, milestoneIdx?: number) {
  const q = milestoneIdx === undefined || milestoneIdx === null ? '' : `?milestone_idx=${milestoneIdx}`;
  return request<PblApiResponse<PblMessage[]>>(`/pbl/projects/${id}/messages${q}`);
}

/** 结项评审 POST /api/pbl/projects/{id}/review */
export function generateReview(id: number) {
  return request<PblApiResponse<PblReview>>(`/pbl/projects/${id}/review`, { method: 'POST' });
}

/**
 * AI 导师对话（SSE 流式）POST /api/pbl/projects/{id}/milestones/{idx}/chat
 * onChunk 逐段回调；resolve 完整回复文本
 */
export async function chatMilestoneStream(
  id: number,
  idx: number,
  message: string,
  onChunk: (text: string) => void,
): Promise<string> {
  const token = getToken();
  const res = await fetch(`${API_BASE}/pbl/projects/${id}/milestones/${idx}/chat`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ message }),
  });
  if (!res.ok || !res.body) {
    throw new Error(`导师对话请求失败（${res.status}）`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let full = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      try {
        const evt = JSON.parse(payload);
        if (evt.type === 'chunk' && evt.content) {
          full += evt.content;
          onChunk(evt.content);
        } else if (evt.type === 'done' && typeof evt.content === 'string' && evt.content) {
          full = evt.content;
        } else if (evt.type === 'error') {
          throw new Error(evt.content || '导师对话失败');
        }
      } catch (e) {
        if (e instanceof Error && e.message && !e.message.includes('JSON')) throw e;
      }
    }
  }
  return full;
}
