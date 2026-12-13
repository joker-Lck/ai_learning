# -*- coding: utf-8 -*-
"""
自动化自测：API + 构建 + 代码问题扫描
"""
import json
import urllib.request
import urllib.error
from pathlib import Path

BASE = "http://101.201.80.167:8000"
ROOT = Path(r"F:\项目\ai教学辅助系统")
results = []


def http_json(method, path, body=None, token=None, timeout=60):
    url = BASE + path
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            try:
                return resp.status, json.loads(raw)
            except Exception:
                return resp.status, {"raw": raw[:500]}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"raw": raw[:500]}
    except Exception as e:
        return 0, {"error": str(e)}


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("OK  " if cond else "FAIL"), name, detail)


# 1) health
st, j = http_json("GET", "/api/health")
check("health", st == 200 and j.get("status") == "healthy", str(j)[:120])

# 2) login
st, j = http_json("POST", "/api/auth/login", {"username": "admin", "password": "admin123"})
token = (j.get("token") or (j.get("data") or {}).get("token") or "")
check("login admin", st == 200 and token, f"st={st} msg={j.get('message')}")

# 3) me
st, j = http_json("GET", "/api/auth/me", token=token)
check("auth/me", st == 200, f"st={st}")

# 4) register unique user
uname = "autotest_" + str(int(__import__("time").time()) % 100000)
st, j = http_json("POST", "/api/auth/register", {
    "username": uname, "password": "pass12345", "email": "t@example.com", "role": "student"
})
check("register", st == 200, f"st={st} msg={j.get('message')}")

# 5) tutor
st, j = http_json("POST", "/api/agent/tutor", {
    "question": "什么是函数？一句话", "subject": "数学", "preferred_format": "concise"
}, token=token, timeout=180)
check("tutor", st == 200, f"st={st} keys={list(j.keys())[:6]}")

# 6) plan path
st, j = http_json("POST", "/api/agent/plan-path", {"learning_goal": "学好概率论"}, token=token, timeout=180)
check("plan-path", st == 200 and j.get("success") is not False, f"st={st} msg={j.get('message')}")

# 7) profile
st, j = http_json("GET", "/api/agent/get-profile", token=token)
check("get-profile", st == 200, f"st={st}")

# 8) resources
st, j = http_json("POST", "/api/agent/generate-resources", {
    "subject": "数学", "topic": "导数", "resource_types": ["document"], "difficulty": "medium"
}, token=token, timeout=180)
check("generate-resources", st == 200, f"st={st} msg={j.get('message')}")

# 9) quiz adaptive
st, j = http_json("POST", "/api/agent/quiz/adaptive", {"subject": "数学", "count": 3}, token=token, timeout=180)
check("quiz-adaptive", st == 200, f"st={st} msg={j.get('message')}")

# 10) app version / release
st, j = http_json("GET", "/api/app/version")
check("app/version", st == 200, str(j)[:100])
st, j = http_json("GET", "/api/app/release")
check("app/release", st == 200, str(j)[:100])

# 11) UI version file
st, j = http_json("GET", "/app/ui-version.js")
check("ui-version.js", st == 200 and "QIZHI_UI" in str(j.get("raw", j)), str(j)[:80])

print("\n=== SUMMARY ===")
fails = [r for r in results if not r[1]]
print(f"passed {len(results)-len(fails)}/{len(results)}")
for name, ok, detail in fails:
    print("FAIL", name, detail)
