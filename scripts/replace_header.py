import re

path = r'F:\项目\ai教学辅助系统\frontend\components\WorkSpaceSection.tsx'
with open(path, encoding='utf-8') as f:
    src = f.read()

new_header = r'''  return (
    <header className="mb-8">
      {/* 顶栏：字标 + 工具区 */}
      <div className="flex items-center justify-between gap-4 pb-5 mb-8" style={{ borderBottom: '1.5px solid var(--ink)' }}>
        <div className="wordmark min-w-0">
          启智 <em>AI 学习助手</em>
        </div>
        <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0 flex-wrap">
          <ThemeToggle />
          <a
            onClick={() => appNavigate('/settings/models')}
            role="button"
            title="设置"
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full border text-xs tracking-[0.12em] transition-colors duration-200"
            style={{ borderColor: 'rgba(26,24,20,0.32)', color: 'var(--ink-2)', cursor: 'pointer' }}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="mobile-hide-sm">设置</span>
          </a>
          <div
            className="flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-full border"
            style={{ borderColor: 'rgba(26,24,20,0.32)' }}
          >
            <User className="w-3.5 h-3.5" />
            <span className="text-xs tracking-[0.06em] text-[var(--ink-2)] max-w-[72px] sm:max-w-[96px] truncate">{username}</span>
          </div>
          <button
            onClick={() => {
              UserSession.clearSession();
              appNavigate('/');
            }}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full border text-xs tracking-[0.12em] transition-colors duration-200"
            style={{
              borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)',
              color: 'var(--danger)',
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="mobile-hide-sm">退出</span>
          </button>
        </div>
      </div>

      {/* 页头：kicker + 衬线大标题 */}
      <div className="min-w-0 flex-1">
        <div className="page-kicker">
          {`// ${new Date().toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', weekday: 'short' })} · WORKSPACE · UI ${getCurrentUiVersion()}`}
        </div>
        <h1 className="page-title mb-3">{greeting}，{username}</h1>
        <p className="text-sm text-[var(--ink-2)] mb-6">{weak ? `上次你在「${weak}」这里停下的，继续吧？` : '准备好开始今天的学习了吗？'}</p>
        {/* 学习数据状态条 */}
        <div className="inline-flex items-stretch border overflow-hidden" style={{ borderColor: 'rgba(26,24,20,0.32)', borderRadius: 10 }}>
          {[
            { label: 'DAYS', value: String(loginDays), unit: '天' },
            { label: 'TODAY', value: fmt(sessionMinutes), unit: '' },
            { label: 'TOTAL', value: fmt(totalMinutes + sessionMinutes), unit: '' },
          ].map(({ label, value, unit }) => (
            <div key={label} className="px-4 py-2.5 border-l first:border-l-0" style={{ borderColor: 'rgba(26,24,20,0.22)' }}>
              <div className="stat-label" style={{ marginBottom: 6 }}>{label}</div>
              <div className="text-lg font-bold tracking-tight text-[var(--ink)] leading-none">
                {value}<span className="text-[11px] font-normal opacity-45 ml-0.5">{unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}'''

# Header 函数的 return 块整体替换（保留函数签名行与签名体开头）
m = re.search(r'(function Header\(\{ profile, stats \}: \{ profile: ProfileData \| null; stats: DashboardStats \| null \}\) \{)(.*?)(\n\}\n)', src, re.S)
if not m:
    # 兼容参数换行格式
    m = re.search(r'(function Header\([^)]*\) \{)(.*?)(\n\}\n)', src, re.S)
assert m, 'Header function not found'
src = src[:m.start()] + m.group(1) + '\n' + new_header + src[m.end():]

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(src)
print('Header replaced, new length', len(src))
