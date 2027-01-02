import re

path = r'F:\项目\ai教学辅助系统\frontend\components\WorkSpaceSection.tsx'
src = open(path, encoding='utf-8').read()

# 雷达图高度 210 -> 172
src = src.replace('style={{ height: 210 }}', 'style={{ height: 172 }}', 1)

# 维度 9 行虚线 -> 紧凑三列网格
m = re.search(r'      \{/\* 维度 —— 虚线行 \*/\}\n      <div className="mt-3">.*?\n      </div>', src, re.S)
assert m, 'dims block not found'
new = '''      {/* 维度 —— 紧凑三列 */}
      <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-1.5">
        {data.map(d => (
          <div key={d.dimension} className="flex items-baseline justify-between gap-2" style={{ borderTop: '1.4px dashed rgba(26,24,20,0.35)', paddingTop: 6 }}>
            <span className="text-[11px] text-[var(--ink-3)] truncate">{d.dimension}</span>
            <span className="text-[12px] font-bold text-[var(--ink)]">{d.value ?? 0}</span>
          </div>
        ))}
      </div>'''
src = src[:m.start()] + new + src[m.end():]

open(path, 'w', encoding='utf-8', newline='').write(src)
print('radar compacted')
