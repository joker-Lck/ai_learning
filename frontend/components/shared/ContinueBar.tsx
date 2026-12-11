'use client';

/**
 * ContinueBar — 多设备接续条「换台设备接着学」
 *
 * 展示云端同步回来的最后学习位置与待复习清单；手机上采集/记笔记后，
 * Web 端打开工作台即可继续。数据来源：/api/sync/state（本地缓存兜底）。
 */

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookMarked, ListChecks, X } from 'lucide-react';
import {
  LearningState,
  ReviewItem,
  fetchLearningState,
  removeReviewItem,
  reviewItemId,
} from '@/lib/sync';

const ROUTE_LABELS: Record<string, string> = {
  '/capture': '随身采集',
  '/notes': '手写笔记',
  '/exam': '班级考试',
  '/classroom': '沉浸式课堂',
  '/learning-path': '学习路径',
  '/resources': '学习资源',
  '/tutor': '智能辅导',
  '/pbl': 'PBL 项目学习',
};

export default function ContinueBar() {
  const router = useRouter();
  const [state, setState] = useState<LearningState | null>(null);
  const [showReview, setShowReview] = useState(false);

  const load = useCallback(async () => {
    const s = await fetchLearningState();
    setState(s);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!state) return null;

  const { last_route, last_title, review_list = [], due_error_notes = [] } = state;
  const reviewCount = review_list.length + (due_error_notes?.length || 0);
  const routeLabel = ROUTE_LABELS[last_route] || (last_route ? '上次页面' : '');
  const showContinue = !!last_route && last_route !== '/dashboard';

  if (!showContinue && reviewCount === 0) return null;

  return (
    <div className="mb-5">
      <div
        className="rounded-xl border overflow-hidden"
        style={{ borderColor: 'var(--line)', background: 'var(--panel)' }}
      >
        <div className="flex items-center gap-3 px-4 py-2.5 flex-wrap">
          {showContinue && (
            <button
              onClick={() => router.push(last_route)}
              className="flex items-center gap-2 text-xs group"
              style={{ color: 'var(--ink-2)' }}
            >
              <BookMarked className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>
                继续上次学习
                <span className="mx-1.5 opacity-40">·</span>
                <span style={{ color: 'var(--accent)' }}>{last_title || routeLabel}</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 opacity-50 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}

          <div className="flex-1" />

          {reviewCount > 0 && (
            <button
              onClick={() => setShowReview((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px]"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <ListChecks className="w-3.5 h-3.5" />
              待复习 {reviewCount}
            </button>
          )}
        </div>

        {showReview && reviewCount > 0 && (
          <div className="px-4 pb-3 space-y-1.5 border-t" style={{ borderColor: 'var(--line)' }}>
            {review_list.map((it: ReviewItem) => {
              const rid = reviewItemId(it);
              return (
                <div
                  key={rid}
                  className="flex items-center gap-2 py-1.5 text-xs"
                  style={{ color: 'var(--ink-2)' }}
                >
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px]"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {it.source === 'capture' ? '采集' : it.source === 'note' ? '笔记' : '手动'}
                  </span>
                  <span className="flex-1 truncate">{it.title}</span>
                  <button
                    onClick={async () => {
                      await removeReviewItem(rid);
                      load();
                    }}
                    className="opacity-50 hover:opacity-100"
                    aria-label="移出待复习"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
            {due_error_notes.map((n) => (
              <div key={`err-${n.id}`} className="flex items-center gap-2 py-1.5 text-xs" style={{ color: 'var(--ink-2)' }}>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px]"
                  style={{ background: 'rgba(255,92,92,0.15)', color: '#ff8a8a' }}
                >
                  错题
                </span>
                <span className="flex-1 truncate">{n.title}</span>
                <button
                  onClick={() => router.push('/dashboard?module=quiz&mode=review', { scroll: false })}
                  className="text-[10px]"
                  style={{ color: 'var(--accent)' }}
                >
                  去复习
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
