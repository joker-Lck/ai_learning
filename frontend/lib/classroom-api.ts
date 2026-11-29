/**
 * 沉浸式互动课堂 API 客户端 — 自包含 fetch 封装（不动 lib/api.ts 单例）
 * SSE 用 fetch + ReadableStream 解析（同 api.generateResourcesStream 模式）
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

export type SceneType = 'slide' | 'discussion' | 'quiz' | 'whiteboard' | 'interactive' | 'roundtable';

export interface WhiteboardAction {
  op: 'clear' | 'text' | 'line' | 'rect' | 'circle' | 'arrow' | 'path' | 'formula';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  r?: number;
  text?: string;
  color?: string;
  size?: number;
  points?: number[][];
  delay_ms?: number;
}

export interface StudentLine {
  speaker: string;
  persona?: string;
  avatar?: string;
  text: string;
  question?: string;
}

export interface QuizOption {
  key: string;
  text: string;
}

export interface InteractiveWidget {
  kind: 'pendulum' | 'wave' | 'sorting' | 'graph3d' | 'html';
  params: Record<string, number>;
  caption: string;
  srcdoc?: string;
}

export interface ClassroomScene {
  type: SceneType;
  narration: string;
  duration_sec: number;
  title?: string;
  bullets?: string[];
  teacher_line?: string;
  lines?: StudentLine[];
  question?: string;
  options?: QuizOption[];
  answer?: string;
  explanation?: string;
  caption?: string;
  diagram?: {
    kind: 'flowchart' | 'formula' | 'sketch';
    nodes: { id: string; label: string; x: number; y: number }[];
    edges: { from: string; to: string; label?: string }[];
    formulas: string[];
  };
  actions?: WhiteboardAction[];
  widget?: InteractiveWidget;
  topic?: string;
  turns?: { speaker: string; text: string }[];
}

export interface ClassroomSession {
  id: number;
  user_id: number;
  title: string;
  subject: string;
  topic: string;
  mode: string;
  status: string;
  scenes: ClassroomScene[];
  interactions?: InteractionItem[];
  created_at?: string;
  updated_at?: string;
}

export interface InteractionItem {
  id: number;
  scene_idx: number;
  question: string;
  answer: string;
  created_at: string;
}

export interface ChatMsg {
  id: string;
  speaker: string;
  avatar: string;
  persona?: string;
  text: string;
  question?: string;
  role: 'teacher' | 'student' | 'user';
  ts: number;
}

export interface BaseResp<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
}

export type PlayEventType =
  | 'scene_start'
  | 'chat'
  | 'whiteboard'
  | 'quiz'
  | 'interactive'
  | 'narration'
  | 'scene_end'
  | 'session_end';

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

async function request<T>(endpoint: string, options: { method?: string; body?: unknown; timeout?: number } = {}): Promise<BaseResp<T>> {
  const { method = 'GET', body, timeout = 180000 } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers: authHeaders(),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, message: (json as { detail?: string }).detail || json.message || `请求失败 (${res.status})` };
    }
    return json as BaseResp<T>;
  } catch (err) {
    const msg = (err as Error).name === 'AbortError' ? '请求超时' : ((err as Error).message || '网络错误');
    return { success: false, message: msg };
  } finally {
    clearTimeout(timer);
  }
}

export interface PlayHandlers {
  onEvent: (event: PlayEventType, data: Record<string, unknown>) => void;
  onError?: (err: Error) => void;
  onComplete?: () => void;
}

export const classroomApi = {
  /** 生成沉浸式课堂脚本并创建会话 */
  generate(params: {
    topic: string;
    subject?: string;
    grade?: string;
    duration_minutes?: number;
    mode?: 'standard' | 'deep_interactive';
  }) {
    return request<{ id: number; scenes: ClassroomScene[]; script?: unknown; scene_count?: number; fallback_used?: boolean }>(
      '/classroom/generate',
      { method: 'POST', body: params, timeout: 300000 },
    );
  },

  /** 我的课堂会话列表 */
  listSessions() {
    return request<{ sessions: Array<Omit<ClassroomSession, 'scenes'>> }>('/classroom/sessions');
  },

  /** 会话全量 JSON */
  getSession(id: number) {
    return request<ClassroomSession>(`/classroom/sessions/${id}`);
  },

  /** 课堂中提问 */
  ask(id: number, question: string, sceneIdx?: number) {
    return request<{ question: string; answer: string; scene_idx: number; speaker: string; avatar: string }>(
      `/classroom/sessions/${id}/ask`,
      { method: 'POST', body: { question, scene_idx: sceneIdx }, timeout: 120000 },
    );
  },

  /** 教师旁白音频 URL（需带 token 的场景用 fetchAudio） */
  audioUrl(id: number, sceneIdx: number) {
    return `${API_BASE}/classroom/sessions/${id}/scenes/${sceneIdx}/audio`;
  },

  /** 取旁白音频 Blob，失败返回 null（静音降级） */
  async fetchAudio(id: number, sceneIdx: number): Promise<Blob | null> {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      const res = await fetch(`${API_BASE}/classroom/sessions/${id}/scenes/${sceneIdx}/audio`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      return blob.size > 0 ? blob : null;
    } catch {
      return null;
    }
  },

  /**
   * SSE 播放事件流（fetch + ReadableStream 解析）
   * event: scene_start/chat/whiteboard/quiz/interactive/narration/scene_end/session_end
   */
  playSession(id: number, fromIdx: number, handlers: PlayHandlers): AbortController {
    const controller = new AbortController();
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;

    (async () => {
      try {
        const res = await fetch(`${API_BASE}/classroom/sessions/${id}/play?from_idx=${fromIdx}`, {
          method: 'GET',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error((errData as { detail?: string }).detail || `播放流失败 (${res.status})`);
        }
        const body = res.body;
        if (!body) throw new Error('Response body is null');

        const reader = body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let eventName = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              eventName = line.slice(7).trim();
            } else if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6)) as Record<string, unknown>;
                const evt = (eventName || String(data.type || 'message')) as PlayEventType;
                handlers.onEvent(evt, data);
                if (evt === 'session_end') handlers.onComplete?.();
              } catch {
                /* skip malformed lines */
              }
              eventName = '';
            } else if (line.trim() === '') {
              eventName = '';
            }
          }
        }
        handlers.onComplete?.();
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          handlers.onError?.(err as Error);
        }
      }
    })();

    return controller;
  },
};

export default classroomApi;
