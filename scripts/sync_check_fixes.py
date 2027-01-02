"""把 refail_check.py 的修正同步进 full_function_check.py"""
path = r'F:\项目\ai教学辅助系统\scripts\full_function_check.py'
src = open(path, encoding='utf-8').read()

# 1) 资源-生成用受支持类型
src = src.replace(
    "body={'subject': '数学', 'topic': '一次函数', 'resource_types': ['summary'], 'difficulty': '中等'}, timeout=150)",
    "body={'subject': '数学', 'topic': '一次函数', 'resource_types': ['document', 'quiz', 'mindmap'], 'difficulty': '中等'}, timeout=180)",
)
# 2) 资源-导出用 type 字段 + 受支持类型
src = src.replace(
    "body={'resource': {'id': 1, 'title': '一次函数总结', 'resource_type': 'summary', 'subject': '数学', 'topic': '一次函数', 'content_data': {'sections': [{'title': '定义', 'content': 'y=kx+b'}]}}})",
    "body={'resource': {'id': 1, 'title': '一次函数总结', 'type': 'document', 'subject': '数学', 'topic': '一次函数', 'content_data': {'sections': [{'title': '定义', 'content': 'y=kx+b'}]}}})",
)
# 3) 教案 PPTX 用对象载荷
src = src.replace(
    "body={'ppt_content': '# 标题\\n内容'}, timeout=120)",
    "body={'ppt_content': {'slides': [{'title': '一次函数', 'bullets': ['定义', '图像']}, {'title': '小结', 'bullets': ['y=kx+b']}]}, 'style': 'modern'}, timeout=120)",
)
# 4) 邀请码顺序：建班后用返回码加入，再重置；退出放加入之后
old_class = """check('教师-建班', 'POST', '/teacher/classes', T, body={'name': f'全功能班{suffix}', 'subject': '数学', 'grade_level': '高一'})
st, r = check('教师-班级列表', 'GET', '/teacher/classes', T)
cls = ((r or {}).get('data') or [None])[0] or {}
cid = cls.get('id') or cls.get('class_id')
inv2 = cls.get('invite_code')
if cid:
    check('教师-学生列表', 'GET', f'/teacher/classes/{cid}/students', T)
    check('教师-重置邀请码', 'POST', f'/teacher/classes/{cid}/reset-code', T)
    check('教师-班级总览', 'GET', f'/teacher/classes/{cid}/overview', T)
check('教师-学生监控', 'GET', '/teacher/students', T)

# ═══ 14. 学生班级 ═══
check('学生-我的班级', 'GET', '/student/my-classes', S)
if inv2:
    check('学生-按码加入', 'POST', '/student/join-class', S, body={'invite_code': inv2})
    check('学生-退出班级', 'POST', f'/student/leave-class/{cid}', S)"""
new_class = """check('教师-建班', 'POST', '/teacher/classes', T, body={'name': f'全功能班{suffix}', 'subject': '数学', 'grade_level': '高一'})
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
    check('教师-重置邀请码', 'POST', f'/teacher/classes/{cid}/reset-code', T)"""
assert old_class in src
src = src.replace(old_class, new_class)

# 5) PBL 里程碑用真实索引（1 起）
old_m = """st, r = call('GET', '/pbl/projects', S)
plist = (r or {}).get('data') or []
if plist:
    pid2 = plist[0].get('id') or plist[0].get('project_id')
    if pid2:
        check('PBL-详情', 'GET', f'/pbl/projects/{pid2}', S)
        check('PBL-消息', 'GET', f'/pbl/projects/{pid2}/messages', S)
        check('PBL-里程碑', 'PUT', f'/pbl/projects/{pid2}/milestones/0', S, body={'status': 'done', 'notes': '完成'})
        check('PBL-评审', 'POST', f'/pbl/projects/{pid2}/review', S, timeout=120)"""
new_m = """st, r = call('GET', '/pbl/projects', S)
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
        check('PBL-评审', 'POST', f'/pbl/projects/{pid2}/review', S, timeout=120)"""
assert old_m in src
src = src.replace(old_m, new_m)

open(path, 'w', encoding='utf-8', newline='').write(src)
print('full_function_check.py synced with fixes')
