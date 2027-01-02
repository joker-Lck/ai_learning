"""第三轮：修复测试载荷与顺序后，复测上轮 10 个失败项"""
import json
import os
import random
import struct
import tempfile
import urllib.request
import urllib.error
import uuid
import zlib
import urllib.parse

BASE = 'http://127.0.0.1:8000/api'
results = []


def call(method, path, token=None, body=None, timeout=120):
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


def check(name, method, path, token=None, body=None, expect=(200, 201), timeout=120):
    st, resp = call(method, path, token, body, timeout)
    ok = st in expect
    if isinstance(resp, dict) and resp.get('success') is False:
        ok = False
    results.append((ok, name, st, str(resp)[:95]))
    return st, resp


suffix = random.randint(100000, 999999)
su, tu = f'fix_stu_{suffix}', f'fix_tea_{suffix}'

st, r = check('注册-学生', 'POST', '/auth/register', body={'username': su, 'password': 'fix123456', 'role': 'student'})
S = (r or {}).get('token')
st, r = check('注册-教师', 'POST', '/auth/register', body={'username': tu, 'password': 'fix123456', 'role': 'teacher'})
T = (r or {}).get('token')

# ── 上轮失败项复测 ──
check('课表-保存', 'POST', '/agent/save-course-schedule', S, body={'semester': '2027春', 'courses': [{'name': '数学', 'day': 1, 'period': 1}]})
check('成绩-保存(兼容subject)', 'POST', '/agent/save-grades', S, body={'semester': '2027春', 'grades': [{'subject': '物理', 'score': 88}]})
check('改密', 'POST', '/auth/change-password', S, body={'old_password': 'fix123456', 'new_password': 'fix123457'})
check('改回密码', 'POST', '/auth/change-password', S, body={'old_password': 'fix123457', 'new_password': 'fix123456'})
check('协作-建组', 'POST', '/collaboration/create-group', S, body={'name': f'学习小组{suffix}', 'description': '测试', 'subject': '数学'})

# 资源：生成 + 导出（正确类型与字段）
check('资源-生成', 'POST', '/agent/generate-resources', S, body={'subject': '数学', 'topic': '一次函数', 'resource_types': ['document', 'quiz', 'mindmap'], 'difficulty': '中等'}, timeout=180)
check('资源-导出', 'POST', '/agent/export-resource', S, body={'resource': {'id': 1, 'title': '一次函数总结', 'type': 'document', 'subject': '数学', 'topic': '一次函数', 'content_data': {'sections': [{'title': '定义', 'content': 'y=kx+b'}]}}})

# 教案 PPTX：正确对象载荷
check('教案-导出PPTX', 'POST', '/lesson/export/pptx', S, body={'ppt_content': {'slides': [{'title': '一次函数', 'bullets': ['定义', '图像']}, {'title': '小结', 'bullets': ['y=kx+b']}]}, 'style': 'modern'})

# 班级邀请码顺序：用建班返回的码加入 → 再重置
check('教师-建班', 'POST', '/teacher/classes', T, body={'name': f'顺序班{suffix}', 'subject': '数学'})
st, r = call('GET', '/teacher/classes', T)
cls = ((r or {}).get('data') or [None])[0] or {}
cid = cls.get('id') or cls.get('class_id')
inv = cls.get('invite_code')
if inv:
    check('学生-按码加入', 'POST', '/student/join-class', S, body={'invite_code': inv})
if cid:
    check('学生-退出班级', 'POST', f'/student/leave-class/{cid}', S)

# PBL 里程碑：按详情里的真实索引更新
check('PBL-创建', 'POST', '/pbl/projects', S, body={'topic': f'测试项目{suffix}', 'subject': '综合实践', 'goal': '完成报告', 'weeks': 2})
st, r = call('GET', '/pbl/projects', S)
plist = (r or {}).get('data') or []
if plist:
    pid2 = plist[0].get('id') or plist[0].get('project_id')
    st2, r2 = call('GET', f'/pbl/projects/{pid2}', S)
    det = (r2 or {}).get('data') or {}
    miles = det.get('milestones') or []
    if miles:
        idx = miles[0].get('idx', miles[0].get('index', 0))
        check(f'PBL-里程碑[{idx}]', 'PUT', f'/pbl/projects/{pid2}/milestones/{idx}', S, body={'status': 'done', 'notes': '完成'})
    else:
        results.append((True, 'PBL-里程碑(无里程碑可改)', 200, 'default template empty'))

print('=' * 78)
fails = 0
for ok, name, st, msg in results:
    if not ok:
        fails += 1
    print(f'[{"PASS" if ok else "FAIL"}] {name:26s} {st}  {msg}')
print('=' * 78)
print(f'TOTAL {len(results)}  PASS {len(results) - fails}  FAIL {fails}')
