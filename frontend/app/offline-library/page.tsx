'use client';

import { useEffect, useMemo, useState } from 'react';
import { appNavigate } from '@/lib/app-nav';
import { BookOpen, FileText, ArrowLeft, Search, ListChecks } from 'lucide-react';
import MarkdownRenderer from '@/components/shared/MarkdownRenderer';

type BookItem = {
  id: string;
  title: string;
  chapter: string;
  kind: string;
  file: string;
  preview: string;
};

export default function OfflineLibraryPage() {
  const [items, setItems] = useState<BookItem[]>([]);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'all' | '教材' | '题库'>('all');
  const [open, setOpen] = useState<BookItem | null>(null);
  const [content, setContent] = useState('');

  useEffect(() => {
    fetch('/offline-library/index.json')
      .then((r) => r.json())
      .then((d) => setItems(Array.isArray(d) ? d : []))
      .catch(() => setItems([]));
  }, []);

  const list = useMemo(() => {
    const key = q.trim().toLowerCase();
    return items.filter((it) => {
      if (tab !== 'all' && it.kind !== tab) return false;
      if (!key) return true;
      return (it.title + it.chapter + it.preview).toLowerCase().includes(key);
    });
  }, [items, q, tab]);

  const openBook = async (it: BookItem) => {
    setOpen(it);
    setContent('加载中…');
    try {
      const res = await fetch(`/offline-library/${encodeURIComponent(it.file)}`);
      setContent(await res.text());
    } catch {
      setContent('无法打开该文件');
    }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)', color: 'var(--ink)' }}>
      <div className="max-w-[1100px] mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-5">
          <button
            onClick={() => (open ? setOpen(null) : appNavigate('/dashboard'))}
            className="flex items-center gap-1 px-2.5 py-2 rounded-lg border shrink-0 text-sm"
            style={{ borderColor: 'var(--line)', color: 'var(--ink-2)' }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{open ? '返回列表' : '返回'}</span>
          </button>
          <div className="flex-1 min-w-0">
            <div className="tech-kicker">{'// OFFLINE LIBRARY'}</div>
            <h1 className="text-lg font-bold">离线教材 / 题库</h1>
            <p className="text-xs" style={{ color: 'var(--ink-3)' }}>
              已内置在安装包，无网也能看 · {items.length} 篇
            </p>
          </div>
          <BookOpen className="w-6 h-6 shrink-0" style={{ color: 'var(--accent)' }} />
        </div>

        {!open && (
          <>
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <div className="flex-1 relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: 'var(--ink-4)' }} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="搜索章节 / 题目…"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--panel)', borderColor: 'var(--line)', color: 'var(--ink)' }}
                />
              </div>
              <div className="flex gap-1.5">
                {(['all', '教材', '题库'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`px-3 py-2 rounded-lg text-xs border ${tab === t ? '' : 'opacity-70'}`}
                    style={{
                      borderColor: tab === t ? 'var(--accent)' : 'var(--line)',
                      color: tab === t ? 'var(--on-accent)' : 'var(--ink-2)',
                      background: tab === t ? 'var(--accent)' : 'var(--panel)',
                    }}
                  >
                    {t === 'all' ? '全部' : t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {list.map((it) => (
                <button
                  key={it.id}
                  onClick={() => openBook(it)}
                  className="w-full text-left rounded-lg border p-3 hover:border-[var(--accent)] transition-colors"
                  style={{ background: 'var(--panel)', borderColor: 'var(--line)' }}
                >
                  <div className="flex items-start gap-2">
                    {it.kind === '题库' ? (
                      <ListChecks className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
                    ) : (
                      <FileText className="w-4 h-4 mt-0.5 shrink-0 text-cyan-300" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{it.title}</div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-4)' }}>
                        {it.chapter} · {it.kind}
                      </div>
                      <div className="text-[11px] mt-1 line-clamp-1" style={{ color: 'var(--ink-3)' }}>
                        {it.preview}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
              {!list.length && (
                <div className="text-center text-sm py-10" style={{ color: 'var(--ink-4)' }}>
                  没有匹配内容
                </div>
              )}
            </div>
          </>
        )}

        {open && (
          <div className="rounded-lg border p-4" style={{ background: 'var(--panel)', borderColor: 'var(--line)' }}>
            <div className="mb-3">
              <div className="text-base font-semibold">{open.title}</div>
              <div className="text-[11px]" style={{ color: 'var(--ink-4)' }}>
                {open.chapter} · {open.kind}
              </div>
            </div>
            <MarkdownRenderer content={content} />
          </div>
        )}
      </div>
    </div>
  );
}
