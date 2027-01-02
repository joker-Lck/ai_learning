import re

path = r'F:\项目\ai教学辅助系统\frontend\app\settings\models\page.tsx'
src = open(path, encoding='utf-8').read()

# 删除外观面板里的主题切换按钮块（保留字体大小）
# 定位：从 "flex gap-3" 的按钮组 到 字体大小 div 之前
m = re.search(r'          <div className="flex gap-3">\n            \{\(\[\[\'dark\'.*?\n          </div>\n          <div className="mt-4">', src, re.S)
assert m, 'theme button block not found'
src = src[:m.start()] + '          <div className="mt-4">' + src[m.end():]

# 头部图标改为固定 Sun（主题已单轨）
src = src.replace(
    '{theme === \'dark\' ? <Moon className="w-4 h-4 text-[var(--accent)]" /> : <Sun className="w-4 h-4 text-[var(--accent)]" />}',
    '<Sun className="w-4 h-4 text-[var(--accent)]" />',
)

# 清理 Moon 导入（若不再使用）
if 'Moon' in src:
    src = re.sub(r'\n\s* Moon,', '', src, count=1)

open(path, 'w', encoding='utf-8', newline='').write(src)
print('settings theme UI cleaned')
