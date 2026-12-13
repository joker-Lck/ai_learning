# -*- coding: utf-8 -*-
"""Inspect and repair asset refs in published mobile_app HTML/CSS."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(r"F:\项目\ai教学辅助系统")
DEST = ROOT / "data" / "mobile_app"


def rel_prefix(html_path: Path) -> str:
    rel = html_path.relative_to(DEST)
    depth = len(rel.parts) - 1
    return "../" * depth if depth else "./"


def fix_html(html_path: Path) -> bool:
    text = html_path.read_text(encoding="utf-8")
    orig = text
    prefix = rel_prefix(html_path)

    def to_rel(m: re.Match) -> str:
        attr, url = m.group(1), m.group(2)
        # already correct relative to root via ../ or ./ at right depth
        if url.startswith("http") or url.startswith("data:") or url.startswith("#"):
            return m.group(0)
        # strip leading ./ ../ or / then re-prefix
        cleaned = re.sub(r"^(?:\./|\.\./|/)+", "", url)
        # only rewrite known app-owned assets
        if cleaned.startswith(("_next/", "fonts/", "img/")) or cleaned in {
            "ui-version.js",
            "manifest.json",
            "sw.js",
            "offline.html",
            "favicon.ico",
            "favicon-16.png",
            "favicon-32.png",
            "icon-96.png",
            "icon-192.png",
            "icon-512.png",
            "icon-maskable-512.png",
            "apple-touch-icon.png",
        } or cleaned.startswith("favicon") or cleaned.startswith("icon") or cleaned.startswith("apple-touch"):
            return f'{attr}="{prefix}{cleaned}"'
        return m.group(0)

    text = re.sub(r'(src|href)="([^"]+)"', to_rel, text)

    # Next.js inline flight data (self.__next_f.push) contains ./_next/... strings
    # that resolve against the HTML URL — must rewrite for nested pages too.
    if prefix != "./":
        text = text.replace('"./_next/', '"' + prefix + '_next/')
        text = text.replace('\\"./_next/', '\\"' + prefix + '_next/')
        text = text.replace("'./_next/", "'" + prefix + "_next/")
        text = text.replace('"./ui-version.js"', '"' + prefix + 'ui-version.js"')
        text = text.replace('\\"./ui-version.js\\"', '\\"' + prefix + 'ui-version.js\\"')

    # Fix botched previous rewrite like: src="../ui-version.js defer=
    text = text.replace('src="../ui-version.js defer="', 'src="../ui-version.js" defer="')
    text = text.replace('src="./ui-version.js defer="', 'src="./ui-version.js" defer="')
    text = re.sub(r'src="(\.\./|./)?ui-version\.js defer=', r'src="\1ui-version.js" defer=', text)

    if text != orig:
        html_path.write_text(text, encoding="utf-8")
        return True
    return False


def fix_css(css_path: Path) -> bool:
    text = css_path.read_text(encoding="utf-8")
    orig = text
    # CSS at _next/static/css/*.css -> fonts at mobile_app/fonts
    for old in (
        "url(/fonts/",
        "url('/fonts/",
        'url("/fonts/',
        "url(./fonts/",
        "url(/app/fonts/",
        "url('/app/fonts/",
        'url("/app/fonts/',
    ):
        text = text.replace(old, "url(../../../fonts/")
    # normalize quote variants that became url('../../../fonts/ already
    text = text.replace("url('../../../fonts/", "url(../../../fonts/")
    text = text.replace('url("../../../fonts/', "url(../../../fonts/")
    if text != orig:
        css_path.write_text(text, encoding="utf-8")
        return True
    return False


def fix_webpack(chunk_path: Path) -> bool:
    """Webpack runtime hardcodes publicPath './_next/' which breaks nested routes.
    Make it derive from the script's own URL so /app/settings/* resolves correctly."""
    text = chunk_path.read_text(encoding="utf-8")
    orig = text
    # u.p="./_next/" -> u.p=new URL('../../',document.currentScript.src).pathname
    text = text.replace('u.p="./_next/"', 'u.p=new URL("../../",document.currentScript&&document.currentScript.src||location.href).pathname')
    text = text.replace("u.p='./_next/'", 'u.p=new URL("../../",document.currentScript&&document.currentScript.src||location.href).pathname')
    if text != orig:
        chunk_path.write_text(text, encoding="utf-8")
        return True
    return False


def verify() -> None:
    print("=== verify ===")
    for rel in ["settings/models.html", "index.html", "dashboard.html"]:
        p = DEST / rel
        if not p.exists():
            print(rel, "MISSING")
            continue
        text = p.read_text(encoding="utf-8")
        refs = re.findall(r'(?:src|href)="([^"]+)"', text)
        bad = []
        for r in refs:
            if r.startswith(("http", "data:", "#", "//")):
                continue
            target = (p.parent / r).resolve()
            if not target.exists():
                bad.append((r, str(target)))
        print(rel, "refs", len(refs), "bad", len(bad))
        for r, t in bad:
            print("  BAD", r, "->", t)

    css_files = list((DEST / "_next").rglob("*.css"))
    for c in css_files:
        t = c.read_text(encoding="utf-8")
        fonts = re.findall(r"url\(([^)]+)\)", t)
        print("css", c.name, "urls", fonts[:6])


def main() -> int:
    changed = 0
    for html in DEST.rglob("*.html"):
        if fix_html(html):
            print("html", html.relative_to(DEST))
            changed += 1
    for css in DEST.rglob("*.css"):
        if fix_css(css):
            print("css", css.relative_to(DEST))
            changed += 1

    for js in (DEST / "_next" / "static" / "chunks").glob("webpack-*.js"):
        if fix_webpack(js):
            print("webpack", js.name)
            changed += 1
    print("changed", changed)
    verify()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
