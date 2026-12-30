# -*- coding: utf-8 -*-
"""生成《项目计划书》docx — 第二十届全国大学生软件创新大赛区域赛初赛提交材料"""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn

OUT = r"F:\项目\ai教学辅助系统\项目计划书.docx"

DARK = RGBColor(0x1F, 0x1F, 0x1F)
NAVY = RGBColor(0x1F, 0x3A, 0x5F)
GRAY = RGBColor(0x59, 0x59, 0x59)


def set_east_asia(style_or_run, ea_font: str):
    """设置东亚字体槽位（中文显示依赖 w:eastAsia）"""
    el = style_or_run._element
    rpr = el.get_or_add_rPr() if hasattr(el, "get_or_add_rPr") else el.rPr
    if rpr is None:
        rpr = el.add_rPr() if hasattr(el, "add_rPr") else None
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = rpr.makeelement(qn("w:rFonts"), {})
        rpr.append(rfonts)
    rfonts.set(qn("w:eastAsia"), ea_font)


def tune_styles(doc: Document):
    body = doc.styles["Normal"]
    body.font.name = "Times New Roman"
    body.font.size = Pt(12)
    body.font.color.rgb = DARK
    set_east_asia(body, "宋体")
    body.paragraph_format.line_spacing = 1.5
    body.paragraph_format.space_after = Pt(6)

    head_cfg = [(1, 16, "黑体"), (2, 14, "黑体"), (3, 12, "黑体")]
    for n, size, ea in head_cfg:
        s = doc.styles[f"Heading {n}"]
        s.font.name = "Times New Roman"
        s.font.size = Pt(size)
        s.font.bold = True
        s.font.color.rgb = NAVY
        set_east_asia(s, ea)
        s.paragraph_format.space_before = Pt(14 - 2 * n)
        s.paragraph_format.space_after = Pt(6)

    t = doc.styles["Title"]
    t.font.name = "Times New Roman"
    t.font.size = Pt(22)
    t.font.bold = True
    t.font.color.rgb = NAVY
    set_east_asia(t, "黑体")


def setup_page(doc: Document):
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.top_margin = sec.bottom_margin = Cm(2.54)
    sec.left_margin = sec.right_margin = Cm(2.8)


def body(doc, text, indent=True, size=12, bold=False, color=DARK):
    p = doc.add_paragraph(style="Normal")
    if indent:
        p.paragraph_format.first_line_indent = Pt(size * 2)
    r = p.add_run(text)
    r.font.size = Pt(size)
    r.font.bold = bold
    r.font.color.rgb = color
    set_east_asia(r, "宋体")
    return p


def bullet(doc, text):
    p = doc.add_paragraph(style="List Bullet")
    r = p.add_run(text)
    r.font.size = Pt(12)
    set_east_asia(r, "宋体")
    return p


def add_table(doc, header, rows, widths=None, font_size=10.5):
    table = doc.add_table(rows=1 + len(rows), cols=len(header))
    table.style = "Light Grid Accent 1"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, name in enumerate(header):
        cell = table.rows[0].cells[i]
        cell.text = ""
        r = cell.paragraphs[0].add_run(name)
        r.bold = True
        r.font.size = Pt(font_size)
        set_east_asia(r, "黑体")
        cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
    for ri, row in enumerate(rows, start=1):
        for ci, val in enumerate(row):
            cell = table.rows[ri].cells[ci]
            cell.text = ""
            r = cell.paragraphs[0].add_run(str(val))
            r.font.size = Pt(font_size)
            set_east_asia(r, "宋体")
    if widths:
        for ri in range(len(rows) + 1):
            for ci, w in enumerate(widths):
                table.rows[ri].cells[ci].width = Cm(w)
    doc.add_paragraph()
    return table


def build():
    doc = Document()
    setup_page(doc)
    tune_styles(doc)

    # ═══════════ 封面 ═══════════
    for _ in range(3):
        doc.add_paragraph()
    t = doc.add_paragraph("第二十届全国大学生软件创新大赛", style="Title")
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = sub.add_run("区域赛初赛 · 项目计划书")
    r.font.size = Pt(18)
    r.font.bold = True
    r.font.color.rgb = NAVY
    set_east_asia(r, "黑体")

    doc.add_paragraph()
    info = [
        ("作品名称", "启智——基于多智能体的 AI 个性化学习资源系统"),
        ("赛题方向", "AI 赋能学习生产力——面向移动终端的场景创新"),
        ("参赛学校", "无锡学院"),
        ("团队名称", "启智工坊"),
        ("参赛成员", "陆丞凯、王超然、孙启涛、徐禛涛"),
        ("指导教师", "徐焕宇"),
        ("提交日期", "＿＿＿＿年＿＿月＿＿日"),
    ]
    for k, v in info:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r1 = p.add_run(f"{k}：")
        r1.font.size = Pt(14)
        r1.font.bold = True
        set_east_asia(r1, "黑体")
        r2 = p.add_run(v)
        r2.font.size = Pt(14)
        set_east_asia(r2, "宋体")
    doc.add_page_break()

    # ═══════════ 一、项目概述 ═══════════
    doc.add_paragraph("一、项目概述", style="Heading 1")

    doc.add_paragraph("1.1 项目背景", style="Heading 2")
    body(doc, "大学生的学习活动贯穿课堂听记、资料阅读、自主学习、交流研讨、复习备考与成果创作。在这些过程中，学生需要处理课件、录音、文档、图像、手写等多模态内容，并在手机、平板、电脑之间持续切换场景。赛题指出的核心问题是：如何让分散的信息得到有效利用，让记录服务于理解，让知识积累支持实践与创造。")
    body(doc, "结合团队调研，当前高校学习场景存在七类典型痛点：")
    for item in [
        "学习资源千篇一律：同一份课件、同一套习题面对不同基础的学生，缺乏个性化供给；",
        "记录与理解脱节：课堂板书、讲义、错题拍完即沉睡在相册里，难以转化为可检索、可复用的知识；",
        "记录方式割裂：语音、图像、手写各存一处，缺少与讲解内容、个人笔记之间的关联；",
        "缺乏个性化学习路径：学生难以判断「当前水平在哪里、下一步学什么」；",
        "答疑受教师时间约束：课后疑问无法得到及时、连续、可追溯的反馈；",
        "教师出题批改耗时费力：组卷、批改手写主观题、统计薄弱点占用了大量教学时间；",
        "AI 回答存在幻觉：通用大模型直接面向教学场景时，缺乏知识依据与引用溯源。",
    ]:
        bullet(doc, item)

    doc.add_paragraph("1.2 项目目的", style="Heading 2")
    body(doc, "本作品「启智」面向上述痛点，构建一个面向移动终端场景的 AI 学习生产力平台，服务学生与教师双角色，核心目标是：")
    for item in [
        "让「随手记录」变成「随手沉淀」：支持手机拍摄板书/讲义/错题、触控手写笔记，AI 自动识别、结构化并进入个人知识库；",
        "让知识「持续积累、灵活调用」：基于 RAG 混合检索，回答「以前学过什么、相关内容在哪里、哪些积累可用于当前问题」；",
        "让学习「有反馈、可接力」：智能辅导、自适应练习、学情分析与多设备接续，帮助学生在不同场景之间顺畅继续学习；",
        "让教师「减负增效」：AI 出题/组卷、手写主观题自动批改与班级报告，最终成绩以教师复核为准；",
        "让 AI「可信可查」：以知识库约束生成，提供事实核查与引用溯源，降低幻觉对教学的影响。",
    ]:
        bullet(doc, item)
    body(doc, "作品形态为「Web 平台 + Android/iOS 双端应用（Capacitor/PWA）」，聚焦赛题「面向移动终端的场景创新」，突出随身采集、触控手写、即时交互与多设备协同能力。")

    doc.add_paragraph("1.3 创新点", style="Heading 2")
    body(doc, "创新点一：LEAR——团队提出的面向教育场景的可信检索增强生成方法（核心算法）。通用 RAG 直接用于教学场景时，存在教材知识结构被切碎、AI 回答出现「伪忠实」幻觉、评估缺少学习成效维度等问题；LEAR 面向教育领域语料与学生学情特点设计，提升检索质量、回答可信度与学习成效评估能力。内部评测（26 万字符教材、329 个教学语义单元、164 条学生风格查询）表明：检索质量较主流基线显著提升（Recall/MRR/nDCG 提升约 8~29 个百分点），幻觉识别与学习增益评估模块均通过专项验证，全部相关改动通过 113 项既有测试与 5 项专项测试回归。机制设计与实验分析将另行以学术论文发表，本计划书不展开细节。", indent=False)
    body(doc, "创新点二：面向移动终端的「随身采集→知识沉淀」闭环。学生用手机调起后置摄像头拍摄板书/讲义/错题，作品完成「拍摄 → 手写/印刷识别（RapidOCR 主力 + 视觉模型兜底）→ AI 结构化（标题/摘要/知识点）→ 写入个人知识库」的完整链路，采集内容经知识库检索体系供后续辅导与复习直接命中。区别于「拍照存相册」或「通用文件上传」，记录真正服务于后续的理解与复习。", indent=False)
    body(doc, "创新点三：触控手写笔记与手写主观题批改。手写笔迹以归一化矢量存储（可回放、可再编辑），支持触控笔/手指书写，识别文本与笔迹一并入知识库，并可关联正在学习的讲解内容形成对照。教师端则支持学生手写作答照片的自动识别与 AI 评分（结合知识库评分依据），教师复核后形成最终成绩。", indent=False)
    body(doc, "创新点四：多设备接续的「换台设备接着学」。系统同步最后学习位置与待复习清单（含按遗忘曲线到期的错题），工作台首屏呈现「继续上次学习」入口。手机上拍下的板书、记下的笔记，在电脑/平板登录同一账号后即可继续使用，减少场景切换带来的组织与恢复成本。", indent=False)
    body(doc, "创新点五：多智能体协同的个性化学习引擎。画像师、讲师、导师、辅导员、评估师与协调器六角色经消息总线协同，结合 9 维学生画像，生成 7 种类型的学习资源并规划学习路径，使供给从「通用内容」转向「因人而异」。", indent=False)
    body(doc, "创新点六：端云协同的多模型路由。文本推理由本地大模型承担（可离线、低成本），视觉理解、图像生成、语音合成等多模态能力由云端 MiMo 系列模型承担，按任务特性分工，兼顾效果、成本与部署灵活性。", indent=False)

    # ═══════════ 二、技术方案 ═══════════
    doc.add_page_break()
    doc.add_paragraph("二、技术方案", style="Heading 1")

    doc.add_paragraph("2.1 总体架构", style="Heading 2")
    body(doc, "系统采用分层架构，自上而下分为用户层、接入层、智能服务层、AI 能力层与数据层，各层职责清晰、可独立演进：")
    add_table(
        doc,
        ["层次", "组成", "职责"],
        [
            ["用户层", "Web 前端（Next.js 14）、Android/iOS 应用（Capacitor）、PWA", "双角色工作台、移动采集/手写、全功能小屏适配"],
            ["接入层", "FastAPI（REST + SSE 流式）、JWT 鉴权、限流、CORS", "统一 API 网关、认证授权、流式输出"],
            ["智能服务层", "6 智能体 + 消息总线 + 协调器，50+ 领域服务", "画像/资源/路径/辅导/评估编排，出题批改、采集识别、状态同步"],
            ["AI 能力层", "多模型路由：本地 LLM（文本）+ MiMo 云端（视觉/图像/TTS）+ BGE-M3 向量", "推理、多模态理解与生成、语音合成、文本向量化"],
            ["数据层", "MySQL 9 个 Schema 30+ 表、Milvus 向量库、BM25 全文索引、文件存储", "业务数据、向量检索、知识库、采集/笔记存档"],
        ],
        widths=[2.6, 6.2, 6.7],
    )
    body(doc, "工程上采用前后端分离、Docker/本机双部署：Windows 提供一键启动器与安装包（PyInstaller + NSIS），移动端直连部署好的服务器后端做真机联调；移动应用通过静态导出同步与 Capacitor 打包，与 Web 共用一套代码，保证多端一致。")

    doc.add_paragraph("2.2 功能概述", style="Heading 2")
    body(doc, "作品服务学生与教师双角色，功能矩阵如下。学生端覆盖「记录—理解—练习—评估—创造」的学习全流程；教师端覆盖「班级—学情—出题—批改—教研」的教学全流程。")
    body(doc, "（一）学生端核心功能", bold=True, indent=False)
    add_table(
        doc,
        ["模块", "功能要点"],
        [
            ["首页工作台", "学习数据总览、今日建议（薄弱点/复习/规划/策略）、继续学习、6 维能力雷达、SM-2 待复习提醒、协同动态、新手引导"],
            ["学生画像", "9 维度动态画像；课程表/成绩/错题本/学习计划管理；课表、成绩、错题文件智能导入（OCR + 多模态识别）"],
            ["学习资源生成", "7 种资源类型按画像个性化生成（文档/思维导图/测题/视频脚本/动画/代码案例/阅读材料），SSE 流式 5 阶段进度"],
            ["视频资源", "B 站视频搜索与分类浏览（WBI 签名 API、封面代理），观看行为计入学情分析"],
            ["图书资源", "国家图书馆 + 鸠摩搜书精选书库检索、分类浏览、外部链接跳转，查阅行为计入学情"],
            ["学习路径与规划", "知识点前置依赖、进度实时跟踪、路径可视化、一键生成配套资源；周计划/备考计划/自定义计划"],
            ["智能辅导", "24/7 多轮对话答疑，记忆增强 + 知识库检索，支持分步讲解、Mermaid 图解、代码示例、引用溯源"],
            ["在线做题", "3 种练习模式，AI 自适应出题、错题重练、薄弱点专练、做题统计与 SM-2 间隔重复复习"],
            ["学情分析", "5 维度数据统计、趋势图表、学习周报自动生成"],
            ["效果评估", "多维度学习效果评估报告，可视化展示与改进建议"],
            ["知识库管理", "TXT/MD/PDF/DOCX/PPTX/XLSX/CSV 上传（单文件 20MB），混合检索（关键词 + 语义 + 融合排序 + 15 种高级策略）"],
            ["沉浸式课堂", "AI 师生情景化讲授（SSE 场景播放）、白板动画演示、互动模拟器（物理/波形/排序/三维线框）、课堂提问、旁白音频"],
            ["PBL 项目式学习", "项目创建、里程碑推进、AI 导师对话（SSE 陪跑）、任务面板、结项 AI 评审报告"],
            ["班级作业/考试", "查看班级作业，在线作答（文本 + 手写照片交卷），自动 OCR 识别可修正后提交"],
            ["协同学习", "学习小组创建/加入、资源共享、学习动态、同伴互评、小组进度对比"],
        ],
        widths=[3.2, 12.3],
    )
    body(doc, "（二）移动与多端能力（赛题重点）", bold=True, indent=False)
    add_table(
        doc,
        ["模块", "功能要点"],
        [
            ["随身采集", "手机调起后置摄像头拍摄板书/讲义/笔记/错题 → 手写/印刷识别（RapidOCR 主力 + 视觉模型兜底）→ AI 结构化（标题/摘要/知识点）→ 自动入个人知识库 → 可挂待复习清单"],
            ["手写笔记", "触控笔/手指手写（归一化矢量笔迹，可回放/撤销/导出 PNG），识别文本与笔迹一并入库，可关联讲解资源形成对照"],
            ["多设备接续", "最后学习位置 + 待复习清单云端同步（含到期错题），工作台「继续上次学习」一键接力；本地缓存断网可恢复"],
            ["双端应用", "Android / iOS 安装包（Capacitor）+ PWA（可添加到主屏幕、离线壳），与 Web 功能一致、小屏适配"],
            ["课件导出", "学习成果导出 PPTX / 离线 HTML / MP4，便于分享与存档"],
        ],
        widths=[3.2, 12.3],
    )
    body(doc, "（三）教师端功能", bold=True, indent=False)
    add_table(
        doc,
        ["模块", "功能要点"],
        [
            ["班级管理", "创建班级、6 位邀请码管理（复制/重置/关闭入班）、学生名单与移除"],
            ["学情查看", "学生列表 + 11 维度下钻详情；班级学情聚合统计与学生排行"],
            ["8 大教学模块", "学情画像、教学资源、教学路径、教学辅导、班级评估、题库测验、教学知识库、班级评估报告，覆盖「看学情 → 定教学」闭环"],
            ["AI 出题/组卷", "知识库取材 + 题库复用（≤50%）+ LLM 生成 + 分值折算；4 种题型（选择/判断/填空/简答）；预览编辑、试卷管理、导出可打印 DOCX、一键发布到班级"],
            ["批改主观题", "手写识别 → 知识库检索评分依据 → AI 评分（分数/评语/知识点命中缺失/改进建议）→ 教师复核改分（最终分以教师为准）；客观题自动判分；班级批改报告（得分分布/逐题统计/薄弱知识点/排名）"],
            ["教案与课件", "AI 生成教案与配套 PPT（多风格模板），导出 PPTX / DOCX"],
        ],
        widths=[3.2, 12.3],
    )
    body(doc, "（四）平台支撑能力", bold=True, indent=False)
    add_table(
        doc,
        ["类别", "能力"],
        [
            ["多智能体引擎", "画像师/讲师/导师/辅导员/评估师/协调器六角色 + 消息总线编排，支撑资源生成、路径规划、辅导评估的协同"],
            ["记忆系统", "四层记忆模型（短期/情景/语义/实体）+ 艾宾浩斯遗忘曲线 + 冲突消解 + 自学习闭环（反馈→经验筛选→知识库增量更新）"],
            ["可信生成", "知识库约束生成 + 忠实性校验 + 引用溯源三重防幻觉；敏感词内容安全（8 类词库）"],
            ["模型插槽", "LLM / 视觉 / TTS / OCR 等模型热切换（换模型不改代码），支持本地模型与云端模型混部"],
            ["评估体系", "RAGAS 检索评估（Faithfulness/Context Precision/Recall/Answer Relevancy/Factual Correctness）+ 学习增益评估协议"],
            ["安全与工程", "JWT 鉴权、角色权限、限流、输入校验、上传管控、防目录穿越；198 项自动化测试；Docker / Windows 一键启动与安装包"],
        ],
        widths=[3.2, 12.3],
    )

    doc.add_paragraph("2.3 关键技术", style="Heading 2")
    body(doc, "（1）多智能体协同架构。画像师（Profile）、讲师（Resource）、导师（Path）、辅导员（Tutor）、评估师（Assessment）与协调器（Coordinator）通过消息总线（发布/订阅 + 请求/响应）协作，支持并行派发与结果综合；任务以事件驱动方式编排，便于按场景组合能力。", indent=False)
    body(doc, "（2）端云协同的多模型路由。文本推理走本地部署的开源大模型（OpenAI 兼容接口，可切换 Ollama/云端），视觉理解、图像生成与语音合成调用 MiMo 云端接口；按任务类型选择模型，兼顾效果、成本与弱网可用性。", indent=False)
    body(doc, "（3）混合检索系统（RAG）。知识入库采用 BGE-M3 1024 维向量（GPU，失败自动降级 TF-IDF+SVD）+ Milvus 向量索引 + BM25 全文索引；检索端实现 15 种策略（向量/全文/混合/HyDE/RAG-Fusion/Graph/Multi-Hop/ReAct/结构化分块等）与 RRF 融合排序，兼顾查全与查准。在此工程基础之上，团队进一步提出面向教育场景的可信检索增强方法 LEAR（团队核心算法，机制与实验细节以学术论文另行发表），显著提升教育语料上的检索质量与回答可信度。", indent=False)
    body(doc, "（4）手写识别与智能批改。手写增强预处理后由 RapidOCR（PP-OCRv6）主力识别，置信度不足时切换视觉模型手写专用提示词二次识别、择优返回；主观题评分以知识库检索结果作为评分依据，经大模型评分（分数/评语/知识点命中/改进建议）后由教师复核定分。", indent=False)
    body(doc, "（5）记忆与画像系统。四层记忆模型（短期/情景/语义/实体）支持遗忘曲线与冲突消解，辅导对话可持续读写；学生画像含 9 个维度（知识基础、认知风格、学习目标、技能水平、学习偏好、优势、薄弱环节、动机、专业年级），支持规则评估与 AI 评定两种模式。", indent=False)
    body(doc, "（6）防幻觉三重防护。回答生成前进行知识库检索约束，生成后执行忠实性校验与引用标注，敏感词库（127 条）做内容安全过滤，保证教学场景下的可信度。", indent=False)
    body(doc, "（7）移动采集与多设备接续。移动端以 Capacitor 打包（Android/iOS）并提供 PWA；采集入口调起后置摄像头即拍即传；学习位置与待复习清单经 REST 同步，前端防抖上报并缓存本地，断网可恢复、联网自动合并。", indent=False)

    doc.add_paragraph("2.4 其他技术", style="Heading 2")
    add_table(
        doc,
        ["类别", "选型与说明"],
        [
            ["后端", "Python 3.14 + FastAPI 0.110+，Pydantic 校验，SSE 流式输出，限流与请求上下文追踪"],
            ["前端", "Next.js 14（App Router）+ TypeScript + Tailwind，暗色/亮色双主题，小屏适配"],
            ["移动", "Capacitor 6 双端工程 + PWA（Service Worker/离线壳）+ 运行时可配置 API 地址"],
            ["存储", "MySQL 8.0（9 个 Schema，dbapi 兼容层），Milvus Lite 向量库，文件存储（采集/笔记/作答图片）"],
            ["安全", "JWT（HS256，24h）、角色鉴权、上传类型与大小校验、防目录穿越、内容安全过滤"],
            ["质量", "198 个自动化测试（单元+集成），ruff/pre-commit，RAGAS 检索评估（Faithfulness 等 5 指标）"],
            ["部署", "Docker Compose、Windows 一键启动器 + PyInstaller/NSIS 安装包、服务器部署真机联调"],
        ],
        widths=[2.6, 12.9],
    )

    # ═══════════ 三、项目计划 ═══════════
    doc.add_page_break()
    doc.add_paragraph("三、项目计划", style="Heading 1")

    doc.add_paragraph("3.1 可行性分析", style="Heading 2")
    body(doc, "技术可行性。作品已完成 v9.2.0 全功能原型并通过 198 项自动化测试，关键链路（多智能体编排、混合检索、手写识别批改、移动采集与多设备接续）均已实现并可演示，技术风险已大量前置释放。团队核心算法 LEAR 已完成离线评测与模块级回归验证（机制与实验细节以学术论文另行发表）。核心依赖均为成熟开源或商用接口（FastAPI/Next.js/MySQL/Milvus/BGE-M3/RapidOCR），无自研算子级难点。", indent=False)
    body(doc, "应用可行性。作品面向高校真实教学场景：学生端解决「记录—理解—复习—创造」的连续性问题，教师端解决出题批改的效率问题，两者通过班级/作业/知识库形成闭环。移动采集与多设备接续直接对应课堂、图书馆、通勤等高频场景，具备持续使用价值。", indent=False)
    body(doc, "经济可行性。全部技术栈可免费或低成本获取：本地大模型承担文本推理以降低调用成本，云端多模态能力按量付费；部署支持单机与 Docker 两种形态，适合课程试点与小范围推广，边际成本可控。", indent=False)
    body(doc, "风险与对策。①大模型输出不稳定 → 以知识库约束 + 兜底策略（模板题、关键词兜底、识别失败降级）保障可用性；②手写识别准确率受字迹影响 → 置信度阈值 + 视觉模型二次识别 + 人工可修正（识别文本可编辑）；③移动端网络不稳定 → 本地缓存学习状态、API 地址运行时可配置；④数据安全 → 本地化部署选项、鉴权与脱敏、提交包安全清理。", indent=False)

    doc.add_paragraph("3.2 排期规划", style="Heading 2")
    body(doc, "总体按「基础平台 → 教学闭环 → 移动场景 → 竞赛冲刺 → 全国赛拓展」五阶段推进。前三个阶段已完成，当前处于区域赛冲刺阶段，整体进度约 75%。")
    add_table(
        doc,
        ["阶段", "时间", "目标", "主要交付物"],
        [
            ["一、需求与原型", "已完成", "场景调研、竞品分析、架构设计", "需求规格、原型、架构文档"],
            ["二、平台核心", "已完成", "多智能体引擎、RAG 知识库、画像/辅导/资源/评估", "v8.x 版本、Web 平台、测试集"],
            ["三、教学与移动闭环", "已完成", "教师出题批改、随身采集、手写笔记、多设备接续", "v9.0-v9.2、Android/iOS 包、198 测试"],
            ["四、区域赛冲刺", "第 1-2 周", "语音采集补强、演示动线打磨、安全与文档收尾", "录音转写入库、展示视频、答辩稿"],
            ["五、区域赛决赛备战", "第 3-4 周", "试点反馈、体验打磨、答辩演练", "试用反馈记录、答辩 PPT 与演示脚本"],
            ["六、全国赛拓展", "第 5-8 周", "离线采集队列、多语言学习、端侧推理试点", "v10 版本、可推广部署方案"],
        ],
        widths=[3.4, 2.2, 5.2, 4.7],
    )
    body(doc, "里程碑说明：阶段四「语音采集补强」用于补全赛题方向一中「语音、图像、手写记录方式协同」的最后一块短板；阶段六聚焦推广与复用潜力（离线、多语言、端侧推理），呼应赛题「能够持续使用、具有推广与复用潜力」的要求。")

    # ═══════════ 小结 ═══════════
    doc.add_paragraph("小结", style="Heading 1")
    body(doc, "「启智」以多智能体协同与多模型路由为底座，以知识库为可信中枢（含团队核心算法 LEAR），围绕赛题「面向移动终端的场景创新」构建了「随身采集 → 识结构化沉淀 → 多端接力学习 → 教师批改反馈」的完整闭环。作品已具备可运行、可演示、可测试的工程形态，排期清晰、风险可控，具备区域赛至全国赛的持续演进空间。")

    doc.save(OUT)
    print("saved:", OUT)


if __name__ == "__main__":
    build()
