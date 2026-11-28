"""把 experiments/corpus_textbook 的教材语料快速导入 RAG 知识库。

与 import_corpus_to_rag.py 的区别：不调用大模型。
检索索引本身是用正文建的（index_document_chunks），AI 抽取的知识点只是
附带元数据；而教材 .md 的标题/加粗术语本来就是准确的知识点，不需要再抽一遍。
全书 84 个文件走这条路只需几十秒，而不是一小时。
"""
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

CORPUS = ROOT / "experiments" / "corpus_textbook"


def knowledge_points_from_md(text: str) -> list[str]:
    """从 Markdown 标题和加粗术语抽取知识点（确定性，不调用模型）"""
    points: list[str] = []
    for line in text.splitlines():
        line = line.strip()
        m = re.match(r"^#{1,4}\s+(.+)$", line)
        if m:
            name = re.sub(r"[#*`]", "", m.group(1)).strip()
            name = re.sub(r"^\d+(\.\d+)*\s*", "", name).strip()
            if 2 <= len(name) <= 40 and name not in points:
                points.append(name)
    for m in re.finditer(r"\*\*([^*]{2,30})\*\*", text):
        name = m.group(1).strip()
        if 2 <= len(name) <= 30 and name not in points and not re.search(r"[。？！，,.;:]", name):
            points.append(name)
    return points[:20]


def summary_from_md(text: str) -> str:
    """取正文首段作为摘要（去掉标题和公式块）"""
    body = []
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("#") or s.startswith("$$") or s.startswith("\\") or s.startswith("|"):
            continue
        s = re.sub(r"\$\$.*?\$\$", " ", s)
        s = re.sub(r"\$[^$]*\$", " ", s).strip()
        if len(s) > 12:
            body.append(s)
        if sum(len(x) for x in body) > 180:
            break
    return " ".join(body)[:200]


def existing_titles() -> set[str]:
    """查出知识库里已有的标题，避免重复导入"""
    try:
        import pymysql

        conn = pymysql.connect(
            host="127.0.0.1", port=3306, user="root", password="123456",
            database="ai_rag_knowledge", charset="utf8mb4",
        )
        try:
            with conn.cursor() as cur:
                cur.execute("SELECT title FROM knowledge_documents")
                return {r[0] for r in cur.fetchall() if r[0]}
        finally:
            conn.close()
    except Exception as e:
        print(f"[warn] 读取已有标题失败（为避免重复已中止）: {e}")
        raise


def main():
    t0 = time.time()
    files = sorted(CORPUS.rglob("*.md"))
    done = existing_titles()
    print(f"共 {len(files)} 个 .md 文件，知识库已有 {len(done)} 个，开始导入...")

    from data.rag_knowledge_base import rag_kb

    ok = skip = fail = 0
    for i, p in enumerate(files, 1):
        title = p.stem
        if title in done:
            skip += 1
            continue
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
            if len(text.strip()) < 40:
                skip += 1
                continue
            subject = p.parent.name if p.parent != CORPUS else "综合"
            doc_id = rag_kb.add_document(
                title=title,
                subject=subject,
                file_path=str(p.relative_to(ROOT)),
                file_type="md",
                content_text=text,
                knowledge_points=knowledge_points_from_md(text),
                ai_summary=summary_from_md(text),
                uploaded_by=1,
                file_size=len(text.encode("utf-8")),
            )
            if doc_id:
                ok += 1
                if i % 10 == 0:
                    print(f"  [{i}/{len(files)}] ok={ok} skip={skip} fail={fail}  {title[:38]}")
            else:
                fail += 1
                print(f"  [FAIL] {title[:50]} -> add_document 返回空")
        except Exception as e:
            fail += 1
            print(f"  [ERR ] {title[:50]} -> {type(e).__name__}: {str(e)[:70]}")

    print(f"\n导入完成：成功 {ok} / 跳过 {skip} / 失败 {fail} / 共 {len(files)}，耗时 {time.time()-t0:.1f}s")


if __name__ == "__main__":
    main()
