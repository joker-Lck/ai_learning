"""
课件导出服务 — 单元测试
覆盖：slides/scenes 规范化、PPTX 生成产物存在（python-pptx 可读）、
离线 HTML 单文件含嵌入 JSON、MP4 无 ffmpeg 时 ZIP 降级（TTS/ffmpeg 均 mock）。
"""

import io
import json
import zipfile

import pytest

from services.courseware_export_service import (
    courseware_export_service,
    normalize_item,
    normalize_slides,
)


@pytest.fixture
def svc(tmp_path, monkeypatch):
    """导出服务指向临时目录，TTS / ffmpeg 全部 mock。"""
    monkeypatch.setattr(courseware_export_service, "export_dir", str(tmp_path))
    monkeypatch.setattr("services.courseware_export_service._tts", lambda text: b"ID3FAKEMP3DATA")
    monkeypatch.setattr("services.courseware_export_service._find_ffmpeg", lambda: None)
    return courseware_export_service


SAMPLE_SCENES = [
    {
        "type": "slide",
        "title": "学习目标",
        "subtitle": "第一课时",
        "content": ["理解函数定义", "掌握三要素"],
        "narration": "同学们好，开始上课。",
        "notes": "板书课题",
    },
    {
        "type": "quiz",
        "title": "随堂测验",
        "quiz": {
            "question": "1+1=?",
            "options": ["1", "2", "3"],
            "answer": 1,
            "explanation": "基础加法",
        },
    },
    {
        "type": "whiteboard",
        "title": "板书回顾",
        "caption": "函数三要素：定义域、对应关系、值域",
        "diagram": "左圆圈为定义域，箭头指向值域",
        "actions": [
            {"type": "circle", "cx": 100, "cy": 100, "r": 50, "color": "#E8833A"},
            {"type": "line", "x1": 150, "y1": 100, "x2": 300, "y2": 100},
        ],
    },
    {
        "type": "interactive",
        "title": "互动演示",
        "interactive": {"kind": "wave", "params": {"amplitude": 40}, "caption": "观察波动"},
    },
    {
        "type": "roundtable",
        "title": "圆桌讨论",
        "content": ["投币出货是函数吗？", "一个输入多个输出呢？"],
    },
]


# ==================== slides / scenes 规范化 ====================

class TestNormalizeSlides:

    def test_scenes_to_slides_types(self):
        doc = normalize_slides({"title": "函数", "session_scenes": SAMPLE_SCENES})
        assert doc["title"] == "函数"
        slides = doc["slides"]
        assert len(slides) == 5
        assert slides[0]["type"] == "slide"
        assert slides[1]["type"] == "quiz"
        # whiteboard → 要点页
        assert slides[2]["type"] == "slide"
        # interactive → 要点页 + widget 保留
        assert slides[3]["type"] == "slide"
        # roundtable → discussion
        assert slides[4]["type"] == "discussion"

    def test_whiteboard_caption_and_diagram_notes(self):
        doc = normalize_slides({"title": "t", "session_scenes": [SAMPLE_SCENES[2]]})
        s = doc["slides"][0]
        assert any("函数三要素" in b for b in s["content"])
        assert "白板图示" in s["notes"]
        assert "定义域" in s["notes"]
        # actions 保留给 HTML SVG 重放
        assert s["whiteboard"] is not None
        assert len(s["whiteboard"]["actions"]) == 2

    def test_interactive_keeps_widget(self):
        doc = normalize_slides({"title": "t", "session_scenes": [SAMPLE_SCENES[3]]})
        s = doc["slides"][0]
        assert s["interactive"] is not None
        assert s["interactive"]["kind"] == "wave"
        assert s["interactive"]["params"]["amplitude"] == 40
        assert s["interactive"]["caption"] == "观察波动"

    def test_quiz_answer_index(self):
        doc = normalize_slides({"title": "t", "session_scenes": [SAMPLE_SCENES[1]]})
        quiz = doc["slides"][0]["quiz"]
        assert quiz["answer_index"] == 1
        assert quiz["explanation"] == "基础加法"

    def test_quiz_answer_letter_normalized(self):
        item = normalize_item({
            "type": "quiz",
            "quiz": {"question": "q", "options": ["x", "y"], "answer": "B", "explanation": "e"},
        })
        assert item["quiz"]["answer_index"] == 1

    def test_discussion_roundtable_bubbles(self):
        doc = normalize_slides({"title": "t", "session_scenes": [SAMPLE_SCENES[4]]})
        s = doc["slides"][0]
        assert s["type"] == "discussion"
        assert len(s["bubbles"]) == 2

    def test_slides_passthrough(self):
        doc = normalize_slides({
            "title": "直传",
            "slides": [{"title": "A", "content": ["点1"], "type": "slide"}],
        })
        assert doc["slides"][0]["title"] == "A"
        assert doc["slides"][0]["content"] == ["点1"]

    def test_empty_payload(self):
        doc = normalize_slides({"title": "空"})
        assert doc["slides"] == []


# ==================== PPTX ====================

class TestPptxExport:

    def test_pptx_file_generated_and_readable(self, svc):
        result = svc.export_pptx("函数的概念", normalize_slides(
            {"title": "函数的概念", "session_scenes": SAMPLE_SCENES}
        )["slides"])
        assert result["success"] is True
        path = result["file_path"]
        assert path.endswith("_课件.pptx")

        from pptx import Presentation
        prs = Presentation(path)
        # 封面 + 5 页内容
        assert len(list(prs.slides)) == 6

    def test_teacher_version_notes_have_answer(self, svc):
        doc = normalize_slides({"title": "T", "session_scenes": [SAMPLE_SCENES[1]]})
        result = svc.export_pptx("T", doc["slides"], student_version=False)
        assert result["success"]
        from pptx import Presentation
        prs = Presentation(result["file_path"])
        notes = list(prs.slides)[1].notes_slide.notes_text_frame.text
        assert "答案" in notes
        assert "解析" in notes

    def test_student_version_hides_answer(self, svc):
        doc = normalize_slides({"title": "S", "session_scenes": [SAMPLE_SCENES[1]]})
        result = svc.export_pptx("S", doc["slides"], student_version=True)
        assert result["success"]
        from pptx import Presentation
        prs = Presentation(result["file_path"])
        notes = list(prs.slides)[1].notes_slide.notes_text_frame.text
        assert "答案" not in notes
        assert "解析" not in notes


# ==================== 离线 HTML ====================

class TestHtmlExport:

    def test_html_single_file_with_embedded_json(self, svc):
        doc = normalize_slides({"title": "函数的概念", "session_scenes": SAMPLE_SCENES})
        result = svc.export_html("函数的概念", doc["slides"], with_narration=True)
        assert result["success"] is True
        assert result["file_path"].endswith("_课件.html")

        with open(result["file_path"], encoding="utf-8") as f:
            html = f.read()

        assert html.lstrip().startswith("<!DOCTYPE html>")
        assert "</html>" in html
        # 嵌入 JSON
        assert 'id="courseware-data"' in html
        assert '"slides"' in html
        # 解析出嵌入的 JSON 并校验内容
        start = html.index('type="application/json">') + len('type="application/json">')
        end = html.index("</script>", start)
        data = json.loads(html[start:end].replace("<\\/", "</"))
        assert data["title"] == "函数的概念"
        assert len(data["slides"]) == 5
        # TTS 成功时内联 base64 音频
        assert any(s.get("audio_b64") for s in data["slides"])
        # 播放器与模拟器 JS 内联
        assert "simPendulum" in html and "simGraph3d" in html
        assert "ArrowLeft" in html
        # 白板 SVG 重放支持
        assert "wb-path" in html

    def test_html_without_tts_still_exports(self, svc, monkeypatch):
        monkeypatch.setattr("services.courseware_export_service._tts", lambda text: None)
        doc = normalize_slides({"title": "无配音", "session_scenes": SAMPLE_SCENES})
        result = svc.export_html("无配音", doc["slides"], with_narration=True)
        assert result["success"] is True
        with open(result["file_path"], encoding="utf-8") as f:
            html = f.read()
        assert "<!DOCTYPE html>" in html
        start = html.index('type="application/json">') + len('type="application/json">')
        end = html.index("</script>", start)
        data = json.loads(html[start:end].replace("<\\/", "</"))
        assert all("audio_b64" not in s for s in data["slides"])


# ==================== MP4（ffmpeg mock 缺失 → ZIP 降级） ====================

class TestMp4Export:

    def test_mp4_fallback_zip(self, svc):
        doc = normalize_slides({"title": "视频课件", "session_scenes": SAMPLE_SCENES})
        result = svc.export_mp4("视频课件", doc["slides"], with_narration=True)
        assert result["success"] is False
        assert "ffmpeg" in result["message"]
        assert result["degraded"] is True
        zpath = result["file_path"]
        assert zpath.endswith(".zip")
        with zipfile.ZipFile(zpath) as zf:
            names = zf.namelist()
            pngs = [n for n in names if n.endswith(".png")]
            assert len(pngs) == 5
            assert "manifest.txt" in names
            # PNG 帧可读
            from PIL import Image
            with zf.open(pngs[0]) as fp:
                img = Image.open(io.BytesIO(fp.read()))
                assert img.size == (1920, 1080)


# ==================== 编排入口 ====================

class TestExportOrchestrator:

    def test_export_html_records_shape(self, svc, monkeypatch):
        monkeypatch.setattr(svc, "save_export_record", lambda uid, t, f, p: 42)
        out = svc.export({
            "title": "入口测试",
            "format": "html",
            "session_scenes": [SAMPLE_SCENES[0]],
        }, user_id=7)
        assert out["success"] is True
        assert out["export_id"] == 42
        assert out["download_url"] == "/api/courseware/42/download?format=html"

    def test_export_rejects_bad_format(self, svc):
        out = svc.export({"title": "x", "format": "pdf", "session_scenes": [SAMPLE_SCENES[0]]})
        assert out["success"] is False

    def test_export_empty_slides(self, svc):
        out = svc.export({"title": "x", "format": "pptx", "slides": []})
        assert out["success"] is False
