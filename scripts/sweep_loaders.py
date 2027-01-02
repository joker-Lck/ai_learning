"""页面级加载态统一替换为 PaperLoader"""
import re
import glob

ROOT = r'F:\项目\ai教学辅助系统\frontend'

# 目标：模块 + 独立页 + 工作台 + 教师端（页面级加载出现处）
TARGETS = (
    glob.glob(ROOT + r'\components\modules\**\*.tsx', recursive=True)
    + glob.glob(ROOT + r'\components\teacher\*.tsx')
    + glob.glob(ROOT + r'\components\pbl\*.tsx')
    + glob.glob(ROOT + r'\components\exam\*.tsx')
    + glob.glob(ROOT + r'\components\classroom\*.tsx')
    + glob.glob(ROOT + r'\components\WorkSpaceSection.tsx')
    + glob.glob(ROOT + r'\app\**\*.tsx', recursive=True)
)

IMP = "import PaperLoader from '@/components/shared/PaperLoader';"

re_big = re.compile(r'<Loader2\s+className="w-8 h-8[^"]*"\s*/>')
re_text = re.compile(r'<div[^>]*>\s*加载中\.\.\.\s*</div>')
re_text2 = re.compile(r'<div[^>]*>\s*加载中…\s*</div>')

changed = []
for f in TARGETS:
    src = open(f, encoding='utf-8').read()
    orig = src
    src = re_big.sub('<PaperLoader />', src)
    src = re_text.sub('<PaperLoader label="加载中" />', src)
    src = re_text2.sub('<PaperLoader label="加载中" />', src)
    if src != orig:
        if 'PaperLoader' in src and IMP not in src:
            # 在最后一个 import 行后插入
            m = list(re.finditer(r"^import .*$", src, re.M))
            if m:
                pos = m[-1].end()
                src = src[:pos] + '\n' + IMP + src[pos:]
        open(f, 'w', encoding='utf-8', newline='').write(src)
        changed.append(f.split('frontend')[-1])

print(f'changed {len(changed)} files:')
for c in changed:
    print(' ', c)
