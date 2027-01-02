import re

path = r'F:\项目\ai教学辅助系统\frontend\components\WorkSpaceSection.tsx'
prologue_path = r'F:\项目\ai教学辅助系统\scripts\header_prologue.txt'

with open(prologue_path, encoding='utf-8') as f:
    prologue = f.read()

with open(path, encoding='utf-8') as f:
    src = f.read()

# 当前文件里残缺的 Header：从 function Header( 到 interface AssessmentData 之前
m = re.search(r'function Header\(.*?\ninterface AssessmentData', src, re.S)
assert m, 'broken Header not found'

# 取出现有 return 块（新样式），从 "  return (" 开始到函数闭合 "}" ）
seg = m.group(0)
ri = seg.find('  return (\n    <header')
assert ri >= 0, 'new return block not found'
new_return = seg[ri:seg.rfind('}') + 1]  # 到最后一个 }（函数闭合）

fixed = prologue.rstrip() + '\n\n' + new_return + '\n\ninterface AssessmentData'
src = src[:m.start()] + fixed + src[m.end():]

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(src)
print('fixed, length', len(src))
