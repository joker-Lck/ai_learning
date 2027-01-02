"""全功能覆盖检查 v2 —— 跑遍所有功能，要求零报错"""
import json
import os
import random
import struct
import tempfile
import urllib.request
import urllib.error
import uuid
import zlib

BASE = 'http://127.0.0.1:8000/api'
results = []


def q(text):
    return urllib.parse.quote(str(text), safe='')


import urllib.parse


def call(method, path, token=None, body=None, timeout=90):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or '{}')
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {'error': str(e)[:120]}


def check(name, method, path, token=None, body=None, expect=(200, 201), timeout=90):
    st, resp = call(method, path, token, body, timeout)
    ok = st in expect
    if isinstance(resp, dict) and resp.get('success') is False:
        ok = False
    results.append((ok, name, st, str(resp)[:95]))
    return st, resp


def multipart(name, path, token, fields, file_field=None, file_path=None, expect=(200, 201)):
    bound = uuid.uuid4().hex
    body = b''
    for k, v in fields.items():
        body += (f'--{bound}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n').encode()
    if file_field and file_path:
        with open(file_path, 'rb') as f:
            blob = f.read()
        fname = os.path.basename(file_path)
        body += (f'--{bound}\r\nContent-Disposition: form-data; name="{file_field}"; filename="{fname}"\r\nContent-Type: application/octet-stream\r\n\r\n').encode() + blob + b'\r\n'
    body += f'--{bound}--\r\n'.encode()
    req = urllib.request.Request(BASE + path, data=body, method='POST')
    req.add_header('Content-Type', f'multipart/form-data; boundary={bound}')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            st, resp = r.status, json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        st = e.code
        try:
            resp = json.loads(e.read().decode() or '{}')
        except Exception:
            resp = {}
    except Exception as e:
        st, resp = 0, {'error': str(e)[:120]}
    ok = st in expect and not (isinstance(resp, dict) and resp.get('success') is False)
    results.append((ok, name, st, str(resp)[:95]))
    return st, resp


def make_png(path):
    """最小合法 PNG"""
    sig = b'\x89PNG\r\n\x1a\n'
    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', 2, 2, 8, 2, 0, 0, 0)
    raw = b''.join(b'\x00' + b'\x80\x40\x20' * 2 for _ in range(2))
    idat = zlib.compress(raw)
    with open(path, 'wb') as f:
        f.write(sig + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b''))


suffix = random.randint(100000, 999999)
su, tu = f'full_stu_{suffix}', f'full_tea_{suffix}'

# ═══ 1. 认证 ═══
st, r = check('注册-学生', 'POST', '/auth/register', body={'username': su, 'password': 'full123456', 'role': 'student'})
S = (r or {}).get('token')
st, r = check('注册-教师', 'POST', '/auth/register', body={'username': tu, 'password': 'full123456', 'role': 'teacher'})
T = (r or {}).get('token')
check('登录-学生', 'POST', '/auth/login', body={'username': su, 'password': 'full123456'})

# ═══ 2. 画像与学习数据 ═══
check('画像-构建', 'POST', '/agent/build-profile', S, body={'conversation_log': [{'role': 'user', 'content': '我是高一学生，喜欢物理和数学'}], 'basic_info': {'grade_level': '高一', 'major': '理科'}})
check('画像-读取', 'GET', '/agent/get-profile', S)
check('画像-改字段', 'POST', '/agent/update-profile-field', S, body={'field': 'interest_areas', 'value': ['物理', '数学']})
check('课表-保存', 'POST', '/agent/save-course-schedule', S, body={'semester': '2027春', 'courses': [{'name': '数学', 'day': 1, 'period': 1}]})
check('课表-学期列表', 'GET', '/agent/list-semesters', S)
check('课表-读取', 'GET', f'/agent/get-course-schedule?semester={q("2027春")}', S)
check('成绩-保存', 'POST', '/agent/save-grades', S, body={'semester': '2027春', 'grades': [{'course_name': '数学', 'score': 92, 'credits': 4}]})
check('成绩-保存2', 'POST', '/agent/save-grades', S, body={'semester': '2027春', 'grades': [{'subject': '物理', 'score': 88}]})
check('成绩-读取', 'GET', f'/agent/get-grades?semester={q("2027春")}', S)
check('错题-添加', 'POST', '/agent/save-error-note', S, body={'subject': '数学', 'question': '解方程 x^2=4', 'my_answer': '2', 'correct_answer': '±2'})
st, r = check('错题-列表', 'GET', '/agent/get-error-notes', S)
notes = (r or {}).get('data') or []
nid = notes[0].get('id') if notes else None
if nid:
    check('错题-掌握度', 'POST', '/agent/update-error-mastery', S, body={'note_id': nid, 'mastery': True})
check('复习-提交', 'POST', '/agent/review-submit', S, body={'note_id': nid or 0, 'is_correct': True})
if nid:
    check('错题-删除', 'POST', '/agent/delete-error-note', S, body={'note_id': nid})
check('计划-生成', 'POST', '/agent/generate-study-plan', S, body={'semester': '2027春', 'plan_type': 'weekly'})
check('计划-列表', 'GET', '/agent/get-study-plans', S)
check('复习-到期', 'GET', '/agent/review-due?limit=5', S)
check('评估-最新', 'GET', '/agent/latest-assessment', S)
check('评估-综合', 'POST', '/agent/assess', S, body={'user_id': 1, 'assessment_type': 'comprehensive'})

# ═══ 3. 资源 ═══
check('资源-列表', 'GET', '/agent/list-resources?limit=5', S)
check('资源-生成', 'POST', '/agent/generate-resources', S, body={'subject': '数学', 'topic': '一次函数', 'resource_types': ['document', 'quiz', 'mindmap'], 'difficulty': '中等'}, timeout=180)
check('资源-导出', 'POST', '/agent/export-resource', S, body={'resource': {'id': 1, 'title': '一次函数总结', 'type': 'document', 'subject': '数学', 'topic': '一次函数', 'content_data': {'sections': [{'title': '定义', 'content': 'y=kx+b'}]}}})
check('推荐-个性化', 'GET', '/agent/learning-recommendations', S)
check('路径-自动', 'GET', '/agent/auto-learning-path', S)
check('路径-规划', 'POST', '/agent/plan-path', S, body={'learning_goal': '一个月掌握一次函数'})

# ═══ 4. 题库完整流 ═══
st, r = check('题-开始', 'POST', '/agent/quiz/start', S, body={'subject': '数学', 'questions': [
    {'question_text': '1+1=?', 'question_type': 'single', 'options': ['2', '3'], 'correct_answer': '2', 'knowledge_point': '加法'},
    {'question_text': '2*3=?', 'question_type': 'single', 'options': ['5', '6'], 'correct_answer': '6', 'knowledge_point': '乘法'},
]})
sess = ((r or {}).get('data') or {}).get('session_id') or 1
check('题-提交1', 'POST', '/agent/quiz/submit', S, body={'session_id': sess, 'question_index': 0, 'question_type': 'single', 'question_text': '1+1=?', 'options': ['2', '3'], 'correct_answer': '2', 'user_answer': '2'})
check('题-提交2', 'POST', '/agent/quiz/submit', S, body={'session_id': sess, 'question_index': 1, 'question_type': 'single', 'question_text': '2*3=?', 'options': ['5', '6'], 'correct_answer': '6', 'user_answer': '5'})
check('题-结束', 'POST', '/agent/quiz/finish', S, body={'session_id': sess})
check('题-历史', 'GET', '/agent/quiz/history?limit=5', S)
check('题-会话详情', 'GET', f'/agent/quiz/session/{sess}', S)
check('题-统计', 'GET', '/agent/quiz/stats', S)
check('题-薄弱', 'GET', '/agent/quiz/weak-topics?limit=5', S)
check('题-自适应出题', 'POST', '/agent/quiz/adaptive', S, body={'subject': '数学', 'count': 2}, timeout=150)

# ═══ 5. 学情分析 ═══
for p in ['/agent/analytics/overview', '/agent/analytics/subject-breakdown', '/agent/analytics/resource-type-breakdown',
          '/agent/analytics/study-trend?days=7', '/agent/analytics/quiz-trend?days=7',
          '/agent/analytics/knowledge-mastery', '/agent/analytics/weekly-report']:
    check('分析-' + p.split('/')[-1].split('?')[0], 'GET', p, S)

# ═══ 6. 画像测评 ═══
check('测评-题目', 'GET', '/agent/profile/assessment-quiz', S)
check('测评-提交', 'POST', '/agent/profile/submit-assessment', S, body={'answers': {1: 'A', 2: 'B'}})

# ═══ 7. 内容源 ═══
check('B站-搜索', 'GET', f'/agent/bilibili/search?keyword={q("数学")}&page=1&page_size=3', S)
check('B站-推荐', 'GET', '/agent/bilibili/recommend?limit=3', S)
check('图书-搜索', 'GET', f'/agent/books/search?keyword={q("数学")}&page=1&page_size=3', S)
check('图书-推荐', 'GET', '/agent/books/recommend?limit=3', S)

# ═══ 8. RAG ═══
tf = tempfile.NamedTemporaryFile(suffix='.txt', delete=False, mode='w', encoding='utf-8')
tf.write('一次函数 y=kx+b 的图像是一条直线。')
tf.close()
multipart('RAG-上传', '/agent/upload-to-rag', S, {'subject': '数学'}, 'files', tf.name)
check('RAG-文档', 'GET', '/agent/rag-documents', S)
check('RAG-检索', 'POST', '/agent/advanced-search', S, body={'query': '一次函数', 'strategy': 'hybrid', 'limit': 3})
multipart('文档-分析', '/agent/analyze-documents', S, {'subject': '数学'}, 'files', tf.name)

# ═══ 9. 导入 ═══
csv_course = tempfile.NamedTemporaryFile(suffix='.csv', delete=False, mode='w', encoding='utf-8-sig')
csv_course.write('课程,星期,节次\n数学,1,1\n语文,2,1\n')
csv_course.close()
csv_grade = tempfile.NamedTemporaryFile(suffix='.csv', delete=False, mode='w', encoding='utf-8-sig')
csv_grade.write('课程,成绩\n数学,90\n物理,85\n')
csv_grade.close()
csv_err = tempfile.NamedTemporaryFile(suffix='.csv', delete=False, mode='w', encoding='utf-8-sig')
csv_err.write('科目,题目,我的答案,正确答案\n数学,1+1=?,3,2\n')
csv_err.close()
multipart('导入-课程表', '/agent/import-courses-from-file', S, {'semester': '2027夏'}, 'file', csv_course.name)
multipart('导入-成绩', '/agent/import-grades-from-file', S, {'semester': '2027夏'}, 'file', csv_grade.name)
multipart('导入-错题', '/agent/import-errors-from-file', S, {}, 'file', csv_err.name)
for f in (tf, csv_course, csv_grade, csv_err):
    os.unlink(f.name)

# ═══ 10. 记忆/账号 ═══
check('记忆-维护', 'POST', '/agent/memory/maintenance', S, body={})
check('改密', 'POST', '/auth/change-password', S, body={'old_password': 'full123456', 'new_password': 'full123457'})
check('改回密码', 'POST', '/auth/change-password', S, body={'old_password': 'full123457', 'new_password': 'full123456'})
check('活动日志', 'GET', '/agent/activity-logs?limit=5', S)
check('工作台统计', 'GET', '/agent/dashboard/stats', S)

# ═══ 11. 同步 ═══
check('同步-状态', 'GET', '/sync/state', S)
check('同步-上报', 'PUT', '/sync/state', S, body={'route': '/dashboard', 'title': '工作台', 'position': 0, 'device_id': 'pc1'})
st, r = check('同步-加复习', 'POST', '/sync/review', S, body={'title': '一次函数', 'kind': 'knowledge'})
item = ((r or {}).get('data') or {}).get('item') or {}
rid2 = item.get('id') or item.get('review_id')
if rid2:
    check('同步-删复习', 'DELETE', f'/sync/review/{rid2}', S)

# ═══ 12. 协作 ═══
check('协作-我的小组', 'GET', '/collaboration/my-groups', S)
st, r = check('协作-建组', 'POST', '/collaboration/create-group', S, body={'name': f'学习小组{suffix}', 'description': '测试', 'subject': '数学'})
gd = (r or {}).get('data') or {}
gid = gd.get('group_id') or gd.get('id')
inv = gd.get('invite_code')
if gid:
    check('协作-组详情', 'GET', f'/collaboration/group/{gid}', S)
    check('协作-动态', 'GET', f'/collaboration/activities/{gid}', S)
    check('协作-共享资源', 'GET', f'/collaboration/shared-resources/{gid}', S)
    check('协作-成员统计', 'GET', f'/collaboration/learning-stats/{gid}', S)
if inv:
    check('协作-加入', 'POST', '/collaboration/join-group', T, body={'invite_code': inv})

# ═══ 13. 教师端 ═══
check('教师-建班', 'POST', '/teacher/classes', T, body={'name': f'全功能班{suffix}', 'subject': '数学', 'grade_level': '高一'})
st, r = check('教师-班级列表', 'GET', '/teacher/classes', T)
cls = ((r or {}).get('data') or [None])[0] or {}
cid = cls.get('id') or cls.get('class_id')
inv2 = cls.get('invite_code')
if cid:
    check('教师-学生列表', 'GET', f'/teacher/classes/{cid}/students', T)
    check('教师-班级总览', 'GET', f'/teacher/classes/{cid}/overview', T)
check('教师-学生监控', 'GET', '/teacher/students', T)

# ═══ 14. 学生班级（先用建班邀请码加入，再重置） ═══
check('学生-我的班级', 'GET', '/student/my-classes', S)
if inv2:
    check('学生-按码加入', 'POST', '/student/join-class', S, body={'invite_code': inv2})
    check('学生-退出班级', 'POST', f'/student/leave-class/{cid}', S)
if cid:
    check('教师-重置邀请码', 'POST', f'/teacher/classes/{cid}/reset-code', T)

# ═══ 15. 教案 PPT ═══
check('教案-生成', 'POST', '/lesson/generate', S, body={'subject': '数学', 'topic': '一次函数', 'grade': '高一', 'duration': 45}, timeout=180)
check('教案-风格', 'GET', '/lesson/styles', S)
check('教案-导出PPTX', 'POST', '/lesson/export/pptx', S, body={'ppt_content': {'slides': [{'title': '一次函数', 'bullets': ['定义', '图像']}, {'title': '小结', 'bullets': ['y=kx+b']}]}, 'style': 'modern'}, timeout=120)
check('教案-导出DOCX', 'POST', '/lesson/export/docx', S, body={'lesson_plan': {'title': '一次函数', 'objectives': ['理解定义']}}, timeout=120)

# ═══ 16. 考试（教师） ═══
check('组卷-AI', 'POST', '/exam/papers/generate', T, body={'subject': '数学', 'grade': '高一', 'topic': '一次函数', 'difficulty': '中等'}, timeout=180)
st, r = check('试卷-保存', 'POST', '/exam/papers', T, body={'title': f'测试卷{suffix}', 'subject': '数学', 'paper_type': 'quiz', 'questions': [{'question_text': '1+1', 'question_type': 'single', 'options': ['2', '3'], 'correct_answer': '2', 'score': 10}]})
pd = (r or {}).get('data') or {}
pid = pd.get('id') or pd.get('paper_id')
check('试卷-列表', 'GET', '/exam/papers', T)
if pid:
    check('试卷-详情', 'GET', f'/exam/papers/{pid}', T)
    check('试卷-导出', 'POST', f'/exam/papers/{pid}/export', T, timeout=120)
if pid and cid:
    st, r = check('试卷-发布', 'POST', f'/exam/papers/{pid}/assign', T, body={'class_id': cid, 'title': f'作业{suffix}'})
    aid = ((r or {}).get('data') or {}).get('id') or ((r or {}).get('data') or {}).get('assignment_id')
    if aid:
        check('作业-详情', 'GET', f'/exam/assignments/{aid}', T)
        check('作业-答卷列表', 'GET', f'/exam/assignments/{aid}/submissions', T)
        check('作业-关闭', 'POST', f'/exam/assignments/{aid}/close', T)
check('作业-列表', 'GET', '/exam/assignments', T)
check('作业-我的', 'GET', '/exam/my-assignments', S)

# ═══ 17. 课堂 ═══
check('课堂-生成', 'POST', '/classroom/generate', S, body={'topic': '一次函数', 'subject': '数学', 'grade': '高一', 'duration_minutes': 10}, timeout=180)
check('课堂-会话列表', 'GET', '/classroom/sessions', S)

# ═══ 18. PBL ═══
check('PBL-创建', 'POST', '/pbl/projects', S, body={'topic': '校园节水调查', 'subject': '综合实践', 'goal': '完成调研报告', 'weeks': 2})
check('PBL-列表', 'GET', '/pbl/projects', S)
st, r = call('GET', '/pbl/projects', S)
plist = (r or {}).get('data') or []
if plist:
    pid2 = plist[0].get('id') or plist[0].get('project_id')
    if pid2:
        st2, r2 = call('GET', f'/pbl/projects/{pid2}', S)
        det = (r2 or {}).get('data') or {}
        miles = det.get('milestones') or []
        check('PBL-详情', 'GET', f'/pbl/projects/{pid2}', S)
        check('PBL-消息', 'GET', f'/pbl/projects/{pid2}/messages', S)
        if miles:
            midx = miles[0].get('idx', miles[0].get('index', 1))
            check(f'PBL-里程碑[{midx}]', 'PUT', f'/pbl/projects/{pid2}/milestones/{midx}', S, body={'status': 'done', 'notes': '完成'})
        check('PBL-评审', 'POST', f'/pbl/projects/{pid2}/review', S, timeout=120)

# ═══ 19. 笔记 / 采集 ═══
png = os.path.join(tempfile.gettempdir(), f'smoke_{suffix}.png')
make_png(png)
multipart('笔记-新建', '/notes', S, {'title': '测试笔记', 'note_text': '内容', 'strokes': '[]', 'knowledge_points': '[]', 'pin_review': 'false'}, 'file', png)
check('笔记-列表', 'GET', '/notes/list?limit=5', S)
multipart('采集-入库', '/capture/ingest', S, {'kind': 'board', 'title': '板书', 'subject': '数学', 'pin_review': 'false'}, 'file', png)
check('采集-列表', 'GET', '/capture/list?limit=5', S)
os.unlink(png)

# ═══ 20. 课件 / 模型 / 版本 ═══
check('课件-导出', 'POST', '/courseware/export', S, body={'title': '课件', 'format': 'pptx', 'slides': [{'title': '第一页', 'bullets': ['要点一']}]}, timeout=120)
check('课件-记录', 'GET', '/courseware/exports', S)
check('模型-槽位', 'GET', '/models/slots', S)
check('模型-Provider', 'GET', '/models/providers', S)
check('模型-重载', 'POST', '/models/reload', S, body={})
check('版本-UI', 'GET', '/app/version')
check('版本-APK', 'GET', '/app/release')

# ═══ 汇总 ═══
print('=' * 78)
fails = 0
for ok, name, st, msg in results:
    if not ok:
        fails += 1
    print(f'[{"PASS" if ok else "FAIL"}] {name:22s} {st}  {msg}')
print('=' * 78)
print(f'TOTAL {len(results)}  PASS {len(results) - fails}  FAIL {fails}')
