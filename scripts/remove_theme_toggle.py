import re

files = {
    r'F:\项目\ai教学辅助系统\frontend\components\WorkSpaceSection.tsx': [
        "import ThemeToggle from './shared/ThemeToggle';",
        "          <ThemeToggle />",
    ],
    r'F:\项目\ai教学辅助系统\frontend\components\DashboardContent.tsx': [
        "import ThemeToggle from './shared/ThemeToggle';",
        "                <ThemeToggle />",
    ],
    r'F:\项目\ai教学辅助系统\frontend\components\TeacherDashboard.tsx': [
        "import ThemeToggle from '@/components/shared/ThemeToggle';",
        "              <ThemeToggle />",
    ],
    r'F:\项目\ai教学辅助系统\frontend\components\layout\FloatingMenu.tsx': [
        "import ThemeToggle from '@/components/shared/ThemeToggle';",
        "      <ThemeToggle />",
    ],
    r'F:\项目\ai教学辅助系统\frontend\app\assessment-quiz\page.tsx': [
        "import ThemeToggle from '@/components/shared/ThemeToggle';",
        "        <ThemeToggle />",
    ],
}

for path, marks in files.items():
    src = open(path, encoding='utf-8').read()
    for mk in marks:
        if mk in src:
            src = src.replace(mk, '', 1)
        else:
            print('MISS', path.split('frontend')[-1], repr(mk[:50]))
    src = re.sub(r'\n{3,}', '\n\n', src)
    open(path, 'w', encoding='utf-8', newline='').write(src)
    print('cleaned', path.split('frontend')[-1])
