'use client';

import { motion } from 'framer-motion';
import type { ModuleType } from '@/components/modules/types';
import { appNavigate } from '@/lib/app-nav';

/* ═══════════════════════════════════════════
   工作台侧边栏 —— 样图同款：手绘图标 + 三组板块
   ═══════════════════════════════════════════ */

/* 手绘线稿图标（与样图一致，feTurbulence 毛边由全局滤镜提供） */
const icons = {
  grid: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-b)">
      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  ),
  star: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-a)">
      <path d="M12 2 L15 9 L22 9 L16.5 14 L18.5 21 L12 17 L5.5 21 L7.5 14 L2 9 L9 9 Z" />
    </svg>
  ),
  pathA: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-f)">
      <path d="M4 20 C4 20, 8 4, 12 4 C16 4, 20 20, 20 20" /><path d="M8 14 L16 14" /><circle cx="12" cy="4" r="1.6" />
    </svg>
  ),
  clip: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-b)">
      <rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8 L16 8" /><path d="M8 12 L14 12" /><path d="M8 16 L12 16" />
    </svg>
  ),
  bars: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-a)">
      <path d="M4 20 L4 10" /><path d="M10 20 L10 4" /><path d="M16 20 L16 13" /><path d="M21 20 L21 7" />
    </svg>
  ),
  screen: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-f)">
      <rect x="3" y="4" width="18" height="12" rx="2" /><path d="M7 20 L17 20" /><path d="M12 16 L12 20" /><path d="M7 9 L10 12 L17 7" />
    </svg>
  ),
  doc: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-b)">
      <path d="M5 4 L19 4 L19 20 L5 20 Z" /><path d="M9 8 L15 8" /><path d="M9 12 L15 12" /><path d="M9 16 L13 16" />
    </svg>
  ),
  clock: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-a)">
      <circle cx="12" cy="12" r="9" /><path d="M12 7 L12 12 L16 14" />
    </svg>
  ),
  book: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-f)">
      <path d="M4 19.5 C4 19.5, 4 5, 4 5 C4 4, 5 3, 6 3 L18 3 C19 3, 20 4, 20 5 L20 19.5 C20 19.5, 13 16, 12 16 C11 16, 4 19.5, 4 19.5 Z" />
      <path d="M12 3 L12 16" />
    </svg>
  ),
  pen: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-b)">
      <path d="M4 20 L4 16 L16 4 L20 8 L8 20 Z" /><path d="M14 6 L18 10" />
    </svg>
  ),
  camera: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-a)">
      <rect x="3" y="7" width="18" height="13" rx="2" /><circle cx="12" cy="13.5" r="3.5" /><path d="M8 7 L9 4 L15 4 L16 7" />
    </svg>
  ),
  flask: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" filter="url(#sk-f)">
      <path d="M9 3 L9 10 L4 20 L20 20 L15 10 L15 3" /><path d="M8 3 L16 3" /><path d="M6.5 15 L17.5 15" />
    </svg>
  ),
} as const;

interface NavItem {
  label: string;
  icon: keyof typeof icons;
  moduleId?: ModuleType;
  href?: string;
}

const groups: Array<{ title: string; items: NavItem[] }> = [
  {
    title: '功能',
    items: [
      { label: '学习仪表盘', icon: 'grid', href: '/dashboard' },
      { label: 'AI 智能辅导', icon: 'star', moduleId: 'tutor' },
      { label: '学习路径', icon: 'pathA', moduleId: 'path' },
      { label: '题库测评', icon: 'clip', moduleId: 'quiz' },
      { label: '学习画像', icon: 'bars', moduleId: 'profile' },
      { label: '学习评估', icon: 'screen', moduleId: 'assessment' },
    ],
  },
  {
    title: '分析与协作',
    items: [
      { label: '学情分析', icon: 'bars', moduleId: 'analytics' },
      { label: '智慧课堂', icon: 'screen', href: '/classroom' },
      { label: '笔记工坊', icon: 'doc', href: '/notes' },
      { label: 'PBL 项目', icon: 'clock', href: '/pbl' },
      { label: '班级考试', icon: 'clip', href: '/exam' },
      { label: '学习小组', icon: 'star', moduleId: 'collaboration' },
    ],
  },
  {
    title: '资源',
    items: [
      { label: '知识库', icon: 'book', moduleId: 'rag' },
      { label: '资源生成', icon: 'star', moduleId: 'resources' },
      { label: '离线资源库', icon: 'pen', href: '/offline-library' },
      { label: '随身采集', icon: 'camera', href: '/capture' },
    ],
  },
];

interface WorkbenchSidebarProps {
  activeModule?: ModuleType | null;
  onNavigateModule: (moduleId: ModuleType) => void;
  /** 移动端抽屉开合；桌面端侧栏常驻不受影响 */
  open?: boolean;
  onClose?: () => void;
}

export default function WorkbenchSidebar({ activeModule, onNavigateModule, open = false, onClose }: WorkbenchSidebarProps) {
  return (
    <>
      {/* 移动端遮罩：点按关闭 */}
      {open && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          style={{ background: 'rgba(26,24,20,0.35)' }}
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`
          fixed lg:relative inset-y-0 left-0 z-50
          w-[264px] lg:w-[196px] xl:w-[212px] flex-shrink-0
          overflow-y-auto py-8 px-4 sketch-rail
          flex flex-col
          transition-transform duration-300 ease-out
          ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
        style={{ background: 'var(--bg)' }}
        aria-label="功能导航"
      >
        {groups.map((g, gi) => (
          <div key={g.title} className={gi > 0 ? 'mt-2' : ''}>
            {gi > 0 && <div className="my-5 border-t border-dashed" style={{ borderColor: 'rgba(26,24,20,0.35)' }} />}
            <div className="text-[9.5px] tracking-[0.22em] uppercase mb-4" style={{ color: 'var(--ink-4)', fontFamily: "'Helvetica Neue', Arial, sans-serif" }}>
              {g.title}
            </div>
            {g.items.map((item, i) => {
              const active = !!item.moduleId && item.moduleId === activeModule;
              return (
                <motion.button
                  key={item.label}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03, duration: 0.28 }}
                  onClick={() => {
                    if (item.href) appNavigate(item.href);
                    else if (item.moduleId) onNavigateModule(item.moduleId);
                    onClose?.();
                  }}
                  className="w-full flex items-center gap-3 py-[9px] text-[14.5px] transition-opacity duration-150"
                  style={{
                    color: 'var(--ink)',
                    opacity: active ? 1 : 0.55,
                    fontWeight: active ? 700 : 400,
                    fontFamily: "'Helvetica Neue', 'PingFang SC', sans-serif",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.opacity = active ? '1' : '0.55'; }}
                >
                  <span className="w-[26px] h-[26px] flex-shrink-0 flex items-center justify-center">
                    <span className="w-[22px] h-[22px] block">{icons[item.icon]}</span>
                  </span>
                  <span className="truncate">{item.label}</span>
                </motion.button>
              );
            })}
          </div>
        ))}
      </aside>
    </>
  );
}
