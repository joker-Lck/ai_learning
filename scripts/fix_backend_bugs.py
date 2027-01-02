# 后端 bug 修复：协作 lastrowid + 课表 UPSERT + 成绩字段容错
path = r'F:\项目\ai教学辅助系统\data\collaboration_db.py'
src = open(path, encoding='utf-8').read()
old = 'group_id = self.cursor.execute("SELECT last_insert_rowid()").fetchone()[0]'
assert old in src, 'last_insert_rowid not found'
src = src.replace(old, 'group_id = self.cursor.lastrowid')
open(path, 'w', encoding='utf-8', newline='').write(src)
print('collab lastrowid fixed')

path2 = r'F:\项目\ai教学辅助系统\services\student_data_service.py'
src = open(path2, encoding='utf-8').read()
old_sql = '''INSERT INTO course_schedules (user_id, semester, courses)
                VALUES (?, ?, ?)
                ON CONFLICT(user_id, semester) DO UPDATE SET courses = excluded.courses, updated_at = CURRENT_TIMESTAMP'''
assert old_sql in src, 'upsert sql not found'
new_sql = '''INSERT INTO course_schedules (user_id, semester, courses)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE courses = VALUES(courses), updated_at = CURRENT_TIMESTAMP'''
src = src.replace(old_sql, new_sql)
old_g = "user_id, semester, g['course_name'],"
assert old_g in src, 'grades field not found'
src = src.replace(old_g, "user_id, semester, g.get('course_name') or g.get('subject') or '',")
open(path2, 'w', encoding='utf-8', newline='').write(src)
print('course upsert + grades field fixed')
