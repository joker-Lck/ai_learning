"""前端依赖的后端接口自动化可用性检查"""
import json
import urllib.request
import urllib.error

BASE = 'http://127.0.0.1:8000/api'
results = []


def call(method, path, token=None, body=None):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or '{}')
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {'error': str(e)}


def check(name, method, path, token=None, body=None, expect=(200,)):
    st, resp = call(method, path, token, body)
    ok = st in expect or (st == 200 and resp.get('success') in (True, None))
    # 包裹体 success=false 也算失败
    if isinstance(resp, dict) and resp.get('success') is False:
        ok = False
    results.append((ok, name, st, str(resp)[:110]))
    return st, resp


# ── 健康与版本 ──
check('health', 'GET', '/health', expect=(200,))
check('app-version', 'GET', '/app/version', expect=(200,))

# ── 注册/登录 学生 ──
import random
suffix = random.randint(10000, 99999)
su = f'smoke_stu_{suffix}'
tu = f'smoke_tea_{suffix}'
st, resp = check('register-student', 'POST', '/auth/register', body={'username': su, 'password': 'smoke123456', 'role': 'student'}, expect=(200, 201))
stu_token = (resp or {}).get('token') or (resp or {}).get('access_token')
if not stu_token:
    st, resp = call('POST', '/auth/login', body={'username': su, 'password': 'smoke123456'})
    stu_token = (resp or {}).get('token') or (resp or {}).get('access_token')
    results.append((bool(stu_token), 'login-student', st, str(resp)[:110]))

# ── 学生端主要接口 ──
S = stu_token
check('get-profile', 'GET', '/agent/get-profile', S)
check('dashboard-stats', 'GET', '/agent/dashboard/stats', S)
check('activity-logs', 'GET', '/agent/activity-logs?limit=10', S)
check('latest-assessment', 'GET', '/agent/latest-assessment', S)
check('list-semesters', 'GET', '/agent/list-semesters', S)
check('get-error-notes', 'GET', '/agent/get-error-notes', S)
check('get-study-plans', 'GET', '/agent/get-study-plans', S)
check('list-resources', 'GET', '/agent/list-resources?limit=10', S)
check('learning-recommendations', 'GET', '/agent/learning-recommendations', S)
check('auto-learning-path', 'GET', '/agent/auto-learning-path', S)
check('rag-documents', 'GET', '/agent/rag-documents', S)
check('review-due', 'GET', '/agent/review-due?limit=10', S)
check('quiz-stats', 'GET', '/agent/quiz/stats', S)
check('quiz-history', 'GET', '/agent/quiz/history', S)
check('quiz-weak-topics', 'GET', '/agent/quiz/weak-topics', S)
check('analytics-overview', 'GET', '/agent/analytics/overview', S)
check('analytics-subject', 'GET', '/agent/analytics/subject-breakdown', S)
check('analytics-study-trend', 'GET', '/agent/analytics/study-trend?days=7', S)
check('analytics-knowledge', 'GET', '/agent/analytics/knowledge-mastery', S)
check('analytics-weekly', 'GET', '/agent/analytics/weekly-report', S)
check('profile-assessment-quiz', 'GET', '/agent/profile/assessment-quiz', S)
check('bilibili-recommend', 'GET', '/agent/bilibili/recommend?limit=3', S)
check('books-recommend', 'GET', '/agent/books/recommend?limit=3', S)

check('sync-state', 'GET', '/sync/state', S)
check('pbl-projects', 'GET', '/pbl/projects', S)
check('classroom-sessions', 'GET', '/classroom/sessions', S)
check('collab-groups', 'GET', '/collaboration/my-groups', S)
check('notes-list', 'GET', '/notes/list?limit=10', S)
check('capture-list', 'GET', '/capture/list?limit=10', S)
check('my-assignments', 'GET', '/exam/my-assignments', S)
check('my-classes', 'GET', '/student/my-classes', S)
check('courseware-exports', 'GET', '/courseware/exports', S)
check('models-slots', 'GET', '/models/slots', S)
check('models-providers', 'GET', '/models/providers', S)

# 写操作冒烟（不影响数据的关键写）
check('quiz-start', 'POST', '/agent/quiz/start', S, body={'subject': '数学', 'questions': [{'question_text': '1+1=?', 'question_type': 'single', 'options': ['2', '3'], 'correct_answer': '2'}]}, expect=(200, 201))
check('save-error-note', 'POST', '/agent/save-error-note', S, body={'subject': '数学', 'question': '1+1=?', 'my_answer': '3', 'correct_answer': '2'}, expect=(200, 201))

# ── 教师端 ──
st, resp = check('register-teacher', 'POST', '/auth/register', body={'username': tu, 'password': 'smoke123456', 'role': 'teacher'}, expect=(200, 201))
tea_token = (resp or {}).get('token') or (resp or {}).get('access_token')
if not tea_token:
    st, resp = call('POST', '/auth/login', body={'username': tu, 'password': 'smoke123456'})
    tea_token = (resp or {}).get('token') or (resp or {}).get('access_token')
    results.append((bool(tea_token), 'login-teacher', st, str(resp)[:110]))

T = tea_token
check('teacher-classes', 'GET', '/teacher/classes', T)
check('teacher-students', 'GET', '/teacher/students', T)
check('exam-assignments', 'GET', '/exam/assignments', T)
check('lesson-styles', 'GET', '/lesson/styles', T)

st, resp = check('teacher-create-class', 'POST', '/teacher/classes', T, body={'name': f'冒烟测试班{suffix}', 'subject': '数学'}, expect=(200, 201))

# ── 汇总 ──
print('=' * 72)
fails = 0
for ok, name, st, msg in results:
    mark = 'PASS' if ok else 'FAIL'
    if not ok:
        fails += 1
    print(f'[{mark}] {name:28s} {st}  {msg}')
print('=' * 72)
print(f'TOTAL {len(results)}  PASS {len(results) - fails}  FAIL {fails}')
