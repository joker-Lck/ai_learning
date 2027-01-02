path = r'F:\项目\ai教学辅助系统\frontend\tailwind.config.ts'
src = open(path, encoding='utf-8').read()

src = src.replace(
    "sans: ['Inter', 'Noto Sans SC', 'Microsoft YaHei', 'sans-serif'],",
    "sans: ['Chill ZhuoKai', 'Georgia', 'Noto Serif SC', 'serif'],",
)
src = src.replace(
    "display: ['Chakra Petch', 'Noto Sans SC', 'sans-serif'],",
    "display: ['Georgia', 'Chill ZhuoKai', 'Songti SC', 'serif'],",
)
src = src.replace(
    "mono: ['JetBrains Mono', 'Fira Code', 'monospace'],",
    "mono: ['Helvetica Neue', 'PingFang SC', 'Arial', 'sans-serif'],",
)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('tailwind fonts updated')
