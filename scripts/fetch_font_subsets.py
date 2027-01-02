import re, os, urllib.request, ssl, sys

CSS_PATH = os.path.expandvars(r"%TEMP%\zsft2239.css")
OUT_DIR = r"F:\项目\ai教学辅助系统\frontend\public\fonts\chillzhuokai"
os.makedirs(OUT_DIR, exist_ok=True)

with open(CSS_PATH, "r", encoding="utf-8", errors="replace") as f:
    css = f.read()

files = sorted(set(re.findall(r'url\("\./([0-9a-f]+\.woff2)"\)', css)))
print(f"found {len(files)} woff2 subsets", flush=True)

ctx = ssl.create_default_context()
base = "https://fontsapi.zeoseven.com/2239/main/"
ok = 0
for i, name in enumerate(files):
    dst = os.path.join(OUT_DIR, name)
    if os.path.exists(dst) and os.path.getsize(dst) > 200:
        ok += 1
        continue
    try:
        req = urllib.request.Request(base + name, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30, context=ctx) as r:
            data = r.read()
        with open(dst, "wb") as f:
            f.write(data)
        ok += 1
    except Exception as e:
        print(f"FAIL {name}: {e}", flush=True)
    if (i + 1) % 20 == 0:
        print(f"progress {i+1}/{len(files)} ok={ok}", flush=True)

print(f"done ok={ok}/{len(files)}", flush=True)
