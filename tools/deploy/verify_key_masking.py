# -*- coding: utf-8 -*-
"""Verify masked API key output with auth token."""
import json
import re
import urllib.request

# login for token
data = json.dumps({"username": "admin", "password": "admin123"}).encode()
req = urllib.request.Request(
    "http://101.201.80.167:8000/api/auth/login",
    data=data,
    headers={"Content-Type": "application/json"},
)
r = urllib.request.urlopen(req, timeout=20)
body = json.loads(r.read())
token = body.get("token")
print("login ok:", bool(token))

for path in ["/api/models/slots", "/api/models/providers"]:
    req2 = urllib.request.Request(
        "http://101.201.80.167:8000" + path,
        headers={"Authorization": f"Bearer {token}"},
    )
    r2 = urllib.request.urlopen(req2, timeout=20)
    text = r2.read().decode()
    leaks = re.findall(r"sk-[A-Za-z0-9]{6,}", text)
    masked = re.findall(r"sk-\*+", text)
    print(path)
    print("  raw_leaks:", leaks or "NONE")
    print("  masked_shown:", masked[:3])
    print("  sample:", text[:280])
