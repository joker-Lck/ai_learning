/**
 * 模型插槽设置 API — 自包含 fetch 封装（不修改 frontend/lib/api.ts）
 * token 取 localStorage.getItem('auth_token')
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

export interface ModelSlot {
  slot: string;
  provider?: string;
  model?: string;
  base_url?: string;
  api_key_masked?: string;
  source?: string;
  error?: string;
}

export interface ModelProvider {
  name: string;
  base_url: string;
  api_key_env?: string;
  has_api_key?: boolean;
}

export interface ProviderInput {
  name: string;
  base_url: string;
  api_key_env?: string;
  fallback_api_key_env?: string;
  api_key?: string;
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

/** GET /api/models/slots */
export async function getModelSlots(): Promise<{ success: boolean; data?: { slots?: ModelSlot[] }; message?: string }> {
  return request('/models/slots');
}

/** GET /api/models/providers */
export async function getModelProviders(): Promise<{ success: boolean; data?: { providers?: ModelProvider[] }; message?: string }> {
  return request('/models/providers');
}

/** PUT /api/models/slots/{slot} — 切换 provider/model（热生效） */
export async function updateModelSlot(slot: string, provider: string, model: string): Promise<{ success: boolean; message?: string; data?: any }> {
  return request(`/models/slots/${encodeURIComponent(slot)}`, {
    method: 'PUT',
    body: JSON.stringify({ provider, model }),
  });
}

/** POST /api/models/providers — 新增/更新 provider */
export async function upsertModelProvider(input: ProviderInput): Promise<{ success: boolean; message?: string; data?: any }> {
  return request('/models/providers', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** POST /api/models/reload — 重新加载 config/model_slots.yaml */
export async function reloadModelConfig(): Promise<{ success: boolean; message?: string; data?: any }> {
  return request('/models/reload', { method: 'POST' });
}
