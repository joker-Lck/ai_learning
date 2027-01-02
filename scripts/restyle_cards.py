import re

path = r'F:\项目\ai教学辅助系统\frontend\components\WorkSpaceSection.tsx'
src = open(path, encoding='utf-8').read()

# ─────────────────────────────────────────────
# 1) LatestAssessmentCard 渲染段（从 if (loading) 到函数结束）
# ─────────────────────────────────────────────
new_lac_render = '''  if (loading) {
    return (
      <div>
        <h2 className="block-title mb-5">学习评估</h2>
        <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05] flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--ink-3)]" />
        </div>
      </div>
    );
  }

  if (!data?.has_data) {
    return (
      <div>
        <h2 className="block-title mb-5">学习评估</h2>
        <div className="p-8 rounded-xl bg-[var(--panel)] border border-white/[0.05]">
          <div className="stat-label">STATUS</div>
          <div className="stat-value mb-2">暂无数据</div>
          <p className="text-sm text-[var(--ink-3)] mb-6">添加课程表、成绩或进行问答后自动生成评估</p>
          <button onClick={() => onNavigateModule('profile')} className="btn-ghost px-6 py-2.5 text-[13px]">
            去添加数据
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between mb-5">
        <h2 className="block-title">学习评估</h2>
        <span className="block-more">实时更新</span>
      </div>

      <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05]">
        {/* 等级 + 分数 —— 样图数字排版 */}
        <div className="flex items-end gap-8 mb-6">
          <div>
            <div className="stat-label">GRADE</div>
            <div className="stat-value">{grade || '—'}</div>
          </div>
          <div>
            <div className="stat-label">SCORE</div>
            <div className="stat-value">{data.avg_score}<span>/5.0</span></div>
          </div>
        </div>
        <div className="stat-delta mb-6">
          {data.stats.qa_count} 次问答 · {data.stats.course_count} 门课程 · {data.stats.grade_count} 条成绩 · {data.stats.error_count} 道错题
        </div>

        {/* 维度 —— 虚线表格行 */}
        <div className="mb-5">
          {Object.entries(data.dimensions).map(([key, val]) => (
            <div key={key} className="flex items-center py-2.5" style={{ borderTop: '1.4px dashed rgba(26,24,20,0.35)' }}>
              <span className="text-[13px] text-[var(--ink-2)] flex-1">{dimLabels[key] || key}</span>
              <div className="w-28 h-[5px] mx-4 overflow-hidden rounded-full" style={{ background: 'rgba(26,24,20,0.1)' }}>
                <div className="h-full rounded-full" style={{ width: `${(Number(val) / 5) * 100}%`, background: '#1a1814' }} />
              </div>
              <span className="text-[13px] font-bold text-[var(--ink)] w-6 text-right">{val}</span>
            </div>
          ))}
        </div>

        {/* 薄弱 —— 描边胶囊 */}
        {data.weak_points.length > 0 && (
          <div className="flex items-center gap-2 mb-4">
            <span className="stat-label" style={{ marginBottom: 0 }}>WEAK</span>
            {data.weak_points.map((wp, i) => (
              <span key={i} className="inline-block px-3 py-1 rounded-full text-[11px]" style={{ border: '1.3px solid rgba(26,24,20,0.45)', color: 'var(--ink)' }}>{wp}</span>
            ))}
          </div>
        )}

        <p className="text-[13px] text-[var(--ink-3)] leading-relaxed">{data.summary}</p>
      </div>
    </div>
  );
}
'''

m = re.search(r'(function LatestAssessmentCard.*?)(  if \(loading\) \{.*?\n\}\n)', src, re.S)
assert m, 'LAC render not found'
src = src[:m.start(2)] + new_lac_render + src[m.end(2):]

# ─────────────────────────────────────────────
# 2) DashboardRadarChart 渲染段
# ─────────────────────────────────────────────
new_radar_render = '''  return (
    <div className="p-6 rounded-xl bg-[var(--panel)] border border-white/[0.05]">
      <div className="flex items-baseline justify-between mb-4">
        <div className="flex items-center gap-3">
          <h3 className="block-title">学习能力画像</h3>
          {aiScores && <span className="block-more">AI 评定</span>}
        </div>
        <button
          onClick={handleEvaluate}
          disabled={evaluating}
          className="btn-ghost px-4 py-1.5 text-[11px]"
        >
          {evaluating ? '评定中...' : 'AI 评定'}
        </button>
      </div>
      {/* 自绘 SVG 雷达图 —— 墨色单色（样图质感） */}
      <div className="w-full" style={{ height: 210 }}>
        <svg viewBox="0 0 220 210" width="100%" height="100%" role="img" aria-label="学习能力雷达图">
          {(() => {
            const cx = 110, cy = 105, R = 72, n = Math.max(data.length, 3);
            const pt = (i: number, r: number) => {
              const a = (Math.PI * 2 * i) / n - Math.PI / 2;
              return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
            };
            const ring = (r: number) =>
              Array.from({ length: n }, (_, i) => pt(i, r).join(',')).join(' ');
            const poly = data.map((d, i) => pt(i, (Math.max(0, Math.min(5, (d.value ?? 0))) / 5) * R).join(',')).join(' ');
            return (
              <>
                {[0.25, 0.5, 0.75, 1].map((k) => (
                  <polygon key={k} points={ring(R * k)} fill="none" stroke="rgba(26,24,20,0.18)" strokeWidth="1" />
                ))}
                {Array.from({ length: n }, (_, i) => {
                  const [x, y] = pt(i, R);
                  return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(26,24,20,0.14)" strokeWidth="1" />;
                })}
                <polygon points={poly} fill="rgba(26,24,20,0.12)" stroke="#1a1814" strokeWidth="1.5" />
                {data.map((d, i) => {
                  const [x, y] = pt(i, (Math.max(0, Math.min(5, (d.value ?? 0))) / 5) * R);
                  const [lx, ly] = pt(i, R + 18);
                  return (
                    <g key={d.dimension}>
                      <circle cx={x} cy={y} r="2.5" fill="#1a1814" />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize="8"
                        fill="rgba(26,24,20,0.55)"
                      >
                        {d.dimension}
                      </text>
                    </g>
                  );
                })}
              </>
            );
          })()}
        </svg>
      </div>
      {/* 维度 —— 虚线行 */}
      <div className="mt-3">
        {data.map(d => (
          <div key={d.dimension} className="flex items-center py-2" style={{ borderTop: '1.4px dashed rgba(26,24,20,0.35)' }}>
            <span className="text-[12.5px] text-[var(--ink-2)] flex-1">{d.dimension}</span>
            <span className="text-[13px] font-bold text-[var(--ink)]">{d.value ?? 0}</span>
          </div>
        ))}
      </div>
    </div>
  );
});
'''

m2 = re.search(r'(const DashboardRadarChart = memo\(function DashboardRadarChart.*?)(  return \(\n    <div className="p-5 rounded-xl.*?\n  \);\n\}\);)', src, re.S)
assert m2, 'radar render not found'
src = src[:m2.start(2)] + new_radar_render + src[m2.end(2):]

open(path, 'w', encoding='utf-8', newline='').write(src)
print('both renders replaced, length', len(src))
