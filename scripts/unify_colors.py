import re

path = r'F:\项目\ai教学辅助系统\frontend\tailwind.config.ts'
src = open(path, encoding='utf-8').read()

# 1) 所有 legacy 彩色映射先统一改成墨色通道
src = src.replace("'rgb(var(--accent-rgb) / <alpha-value>)'", "'rgb(var(--white-rgb) / <alpha-value>)'")
src = src.replace("'rgb(var(--accent-2-rgb) / <alpha-value>)'", "'rgb(var(--white-rgb) / <alpha-value>)'")
src = src.replace("'var(--accent-soft)'", "'rgba(26,24,20,0.08)'")
src = src.replace("'var(--accent-soft-2)'", "'rgba(26,24,20,0.14)'")

# 2) 真正的 accent 色族保留荧光黄
src = src.replace(
    """        accent: {
          DEFAULT: 'rgb(var(--white-rgb) / <alpha-value>)',
          2: 'rgb(var(--white-rgb) / <alpha-value>)',
          soft: 'rgba(26,24,20,0.08)',""",
    """        accent: {
          DEFAULT: 'rgb(var(--accent-rgb) / <alpha-value>)',
          2: 'rgb(var(--accent-2-rgb) / <alpha-value>)',
          soft: 'var(--accent-soft)',""",
)

# 3) 补齐代码里还用到的色族：amber/violet/sky/fuchsia/gray/yellow 保留黄
def ink_family(name):
    shades = [50, 100, 200, 300, 400, 500, 600, 700]
    body = ',\n'.join(f"          {s}: 'rgb(var(--white-rgb) / <alpha-value>)'" for s in shades)
    return f"        {name}: {{\n{body},\n        }},\n"

addition = ink_family('amber') + ink_family('violet') + ink_family('sky') + ink_family('fuchsia') + ink_family('gray') + """        yellow: {
          300: '#f2e14c',
          400: '#e3c435',
          500: '#e3c435',
        },
"""
anchor = "        /* 其余彩色系统一收墨，全站单色（样图风格） */"
assert anchor in src
src = src.replace(anchor, addition + anchor, 1)

open(path, 'w', encoding='utf-8', newline='').write(src)
print('all chromatic families unified to ink; accent + yellow kept')
