# 版本变更日志

## v9.3.0 — 移动学习能力（随身采集 / 手写笔记 / 多设备接续）+ 区域赛初赛提交材料

### 新增 — 随身采集（`/capture`，`backend/api/capture.py`）
- 手机拍摄板书/讲义/笔记/错题 → RapidOCR（PP-OCRv6）+ 视觉模型兜底识别 → AI 结构化（标题/摘要/知识点）→ 落盘 `uploads/captures/` → `rag_kb.add_document` 入知识库
- 端点：`POST /api/capture/ingest`、`GET /list`、`GET /{id}`、`GET /{id}/image`、`POST /{id}/review`、`DELETE /{id}`
- 前端 `/capture` 页：`capture="environment"` 调起后置摄像头（CSP 禁用 getUserMedia）、相册选择、类型选择（板书/讲义/笔记/错题）、识别结果展示、待复习挂载
- 数据表：`ai_rag_knowledge.capture_items`

### 新增 — 手写笔记（`/notes`，`backend/api/notes.py`）
- 触控手写笔迹（归一化 0-100 矢量点阵，可回放/撤销/导出 PNG）+ 可选 OCR 文本 + 关联讲解资源 + 入知识库
- 组件 `frontend/components/notes/HandwritingPad.tsx`（Pointer Events 画板，五色笔/粗细/撤销/清屏）
- 端点：`POST /api/notes`、`GET /list`、`GET /{id}`、`PUT /{id}`、`POST /{id}/review`、`DELETE /{id}`
- 数据表：`ai_rag_knowledge.handwriting_notes`

### 新增 — 多设备接续（`/api/sync`，`services/sync_service.py`）
- 最后学习位置 + 待复习清单（去重、上限 50 条）云端同步，`device_id` 标识来源设备
- 工作台 `ContinueBar`：「继续上次学习」一键接力 + 待复习角标（自定义条目 + SM-2 到期错题同面板）
- 前端 `frontend/lib/sync.ts`：防抖上报（500ms）+ `userScopedKey` 本地缓存兜底
- 端点：`GET/PUT /api/sync/state`、`POST /api/sync/review`、`DELETE /api/sync/review/{id}`
- 数据表：`ai_profiles.learning_state`

### 新增 — 区域赛初赛提交材料（`提交材料/`）
- 项目计划书（项目概述/技术方案/项目计划，团队核心算法 LEAR 仅作概述级披露）
- Beta 版程序（脱敏源代码 zip + Android APK + 运行说明，安全自检：无 .env/私钥）
- 展示视频素材与录制流水线（MuMu 录屏 + TTS 旁白 + 字幕）

### 修复
- `app/settings/models/page.tsx`：`useBundledUi` 动作函数在回调中调用触发 `react-hooks/rules-of-hooks` Error，阻断 `next build`（改为导入别名 `switchToBundledUi`）
- README 标题笔误「个性化学习学习资源系统」→「个性化学习资源系统」，品牌统一为「启智（QIZHI.AI）」

## v9.2.0 — 前端界面重构（暗黑复古科技主题 + 昼夜双主题）+ 品牌更名「启智」

### 重构 — 前端整体换肤
- **视觉体系**：参照暗黑复古科技风格重建 —— 纯黑画布 + 琥珀橙 CRT 磷光强调色（夜间 `#FFB020` / 白天 `#B85C00`）+ 细线直角卡片 + 等宽终端字体（Chakra Petch / JetBrains Mono / Noto Sans SC）
- **签名元素**：故障字效（glitch）标题、终端状态窗（`SYSTEM.STATUS = ...`）、编号区块标题（01/02/03 + 细线）、绿色跑马灯横幅、二进制装饰、HUD 准星四角、网格 + 扫描线 + 二进制雨背景（`BackgroundEffects` 重写）
- **登录页**：双栏布局（品牌终端展示 + 认证卡片）、像素风 Logo、编号表单、底部跑马灯（`LoginContent` 重排）
- **主题系统**：`styles/globals.css` 双套 CSS 变量（`data-theme="dark|light"`）；Tailwind `white/black/purple/cyan/green/emerald/teal/lime` 色类映射到 `rgb(var(--x-rgb)/<alpha-value>)` 通道，2000+ 处旧类名与硬编码色值（`#6643FF`/`#1a1a27` 等 22 个文件）自动适配双主题
- **夜间/白天切换**：右上角硬件拨杆开关（`ThemeToggle`，登录页/仪表盘/教师端/测评页），`localStorage`（`qizhi-theme`）记忆偏好，首屏内联脚本防闪烁，默认跟随系统偏好
- **组件**：新增 `ThemeToggle`、`Marquee`；`FloatingMenu`、`TeacherDashboard` 顶栏、测评页头部同步换肤

### 更名
- 品牌：灵犀 → **启智**（`QIZHI.AI`，含二进制装饰与全部文档）

### 修复
- 生产 CSP `script-src` 缺 `'unsafe-inline'` 拦截 Next.js 内联 flight 脚本，导致页面无法水合/交互（`next.config.js`）
- PPT 主题预设色数据（`lib/api.ts`）与界面主题色解耦，保持字面色值

## v9.1.0 — 教师 AI 出题/组卷 + 主观题批改（手写识别 + RAG 评分）

### 新增 — 教师 AI 出题 / 组卷
- **AI 组卷引擎** (`services/exam_paper_service.py`)
  - 组卷流程：RAG 知识库取材（题目贴合教材）→ 题库复用（每题型 ≤50%，`question_bank`）→ LLM 生成剩余题 → 分值折算（按题型权重，合计=总分）
  - 题型：选择(multiple_choice)/判断(judge)/填空(fill_blank)/简答(short_answer=主观题，带参考答案+评分要点)
  - 试卷 CRUD、预览编辑、发布到班级（含截止时间）；LLM 失败自动兜底模板题
  - 导出可打印 DOCX 试卷（试题卷 + 答案解析分页，`services/exam_docx_service.py` → `exports/`）
- **教师端 UI** `frontend/components/teacher/ExamPaperView.tsx`：生成试卷 → 预览编辑 → 保存/导出/发布（3 Tab：生成试卷 / 我的试卷 / 发布管理）

### 新增 — 主观题批改
- **手写识别** (`services/handwriting_ocr_service.py`)：enhanced_vision 手写增强预处理 → **RapidOCR/PP-OCRv6（onnxruntime）** 主力识别 → 置信度<0.55 或无文本时切 MiMo 视觉模型手写专用 prompt 兜底 → 择优返回（text/confidence/engine/segments/low_confidence）。新增依赖 `rapidocr` + `onnxruntime`
- **AI 批改** (`services/grading_service.py`)：客观题自动判分；主观题 = RAG 知识库检索评分依据（`_rag_evidence`）+ LLM 评分（分数+评语+知识点命中/缺失+改进建议），LLM 失败关键词覆盖兜底
- **教师复核改分**（最终成绩以教师为准）+ **班级批改报告**（得分分布 / 逐题统计 / 共性薄弱知识点 / 成绩排名）
- **教师端 UI** `frontend/components/teacher/GradingView.tsx`：作业 → 提交 → 批改工作台（手写图预览/OCR 校正/AI 评分卡/RAG 依据/复核）+ 班级报告
- **学生端 UI** `frontend/components/teacher/ClassAssignmentsView.tsx`（ProfileModule「班级作业」tab）：查看作业 → 文本/手写图作答 → 交卷

### 数据库（ai_assessments 库新增 5 表）
- `exam_papers` / `exam_questions`（reference_answer 参考答案 + scoring_points 评分要点）/ `exam_assignments`（发布到班级）/ `exam_submissions` / `exam_answers`（手写图路径 + ocr_text/confidence/engine + ai_score + teacher_score + rag_evidence + knowledge_hits + grade_status）
- 修复：`question_bank` 原被错放进 `ai_profiles`（导致题库复用失效），已迁回 `ai_assessments`
- 建表：`python scripts/migrate_to_mysql.py --schema`（幂等）

### API（`backend/api/exam.py`，`/api/exam`，26 端点）
- 老师端：组卷/试卷 CRUD/导出/发布、提交列表、上传手写图+自动 OCR、单题/整卷 AI 批改、教师复核、班级报告
- 学生端：我的作业、取题（脱敏不含答案）、提交作答（文本+手写图）

### 依赖
- 新增 `rapidocr>=1.3.0`、`onnxruntime>=1.17.0`

---

## v9.0.0 — 存储/向量/检索三层升级（MySQL + Milvus + BGE-M3）

### 架构迁移
- **SQLite → MySQL 8.0**
  - 9 个独立 `.db` 文件 → 9 个 MySQL Schema（表结构一一对应）
  - 新增 `data/dbapi.py`：sqlite3 兼容层（PyMySQL），保留 `?` 占位符 / `Row` / `lastrowid` / PRAGMA 接口
  - 迁移脚本 `scripts/migrate_to_mysql.py`（`--schema` / `--data`）
  - 数据库连接池（按 Schema 池化复用，`MYSQL_POOL_SIZE`）
- **FAISS → Milvus（Milvus Lite）**
  - `VectorIndexManager` 改用 `pymilvus.MilvusClient`，本地文件 `~/.milvus/ai_learning.db`
  - 支持原生向量删除；按规模自动选 FLAT / IVF_FLAT / HNSW 索引
  - `MILVUS_URI` / `MILVUS_TOKEN` 可切换到 Milvus Server / Zilliz Cloud
- **嵌入模型 → BGE-M3（BAAI/bge-m3）**
  - 1024 维，GPU 加速（RTX 5080 / CUDA）
  - TF-IDF 回退仅在模型加载失败时启用（修复 fit() 抢跑导致的回退误触发）

### 新增 — 检索能力
- **BM25 + Softmax 检索模块** (`data/bm25_softmax.py`)
  - `BM25Index`：增量倒排索引（`postings: term→docs`），增删 O(tokens)
  - `softmax()`：数值稳定 Softmax，`temperature` 控制分布尖锐度
  - `BM25SoftmaxRetriever`：分词(jieba) → BM25 → Softmax 概率化 → Top-K
  - `fuse_probabilities()`：多路分数 Softmax 后加权融合
- **BM25 × 向量混合检索** (`search_hybrid_bm25_vector`)
  - Softmax 概率融合，默认权重 **BM25 0.8 / 向量 0.2**
  - 策略路由：`bm25` / `bm25_vector` / `knn` / `ann` / `hybrid` / `auto`
  - `auto` 策略默认走 BM25 优先混合（短查询 <15 字走 HyDE）
- **MySQL FULLTEXT + ngram 解析器**：替换 SQLite FTS5，原生支持中文

### 性能优化
- 语义缓存全覆盖（BM25 / FULLTEXT / 向量 / 混合），按策略命名空间隔离
- 缓存 key 含查询指纹，防止不同查询命中同一缓存
- 健康连接复用，减少 MySQL 握手开销
- 混合检索合并查库（3 次 → 2 次）
- 文档增删同步维护 BM25 / Milvus 双索引

### 文档
- `docs/database.md` 重写为 MySQL 架构
- `docs/retrieval.md` 补充 BM25+Softmax 与混合检索策略
- `README.md` 架构图 / 技术栈 / 环境变量同步更新

### 验证
- 单元测试 79 passed
- 服务实测：BGE-M3 语义检索区分度良好（cos 0.56–0.71）
- 全策略 API 实测通过（8000 端口，MySQL + Milvus 健康）

---


## v8.7.0 — RAGAS 评估框架（取代旧检索评测）

### 新增
- **RAGAS 评估框架** (`services/ragas_evaluator.py`)
  - 基于 [RAGAS](https://github.com/explodinggradients/ragas) 的 EduRAG 端到端评估
  - 指标：Faithfulness / Context Precision / Context Recall / Answer Relevancy / Factual Correctness
  - 评估 LLM：MiMo（OpenAI 兼容，无 Key 时离线回退）；向量：本地 embedding 服务
  - API：`/api/agent/eval-rag/{datasets,samples,run,history,compare}`
  - 新增依赖 `ragas>=0.4.0`
  - 评估结果持久化至 `retrieval_eval.eval_runs`

### 移除
- **旧检索评测** (`services/retrieval_evaluator.py`)
  - NDCG@k / MRR / Recall@k 已由 RAGAS 指标取代
  - 旧接口 `/eval-retrieval/*` 改为 `/eval-rag/*`

### 兼容性
- 兼容 langchain-community ≥ 0.4（VertexAI 移除 shim）
- ragas 0.4 `evaluate()` 与 `metrics.collections` 双 API 兼容
- 评估 LLM 输出按 prompt 内嵌 JSON Schema 生成，支持 `$ref`/`$defs`

### 验证
- E2E：创建数据集 → 3 样本 → 评估 → 5 指标入库 ✓
  - faithfulness=1.0 / context_precision=1.0 / context_recall=1.0 / answer_relevancy=0.773 / factual_correctness=1.0
- 单元测试：`tests/unit/test_ragas_evaluator.py` 15 passed ✓

---

## v8.6.0 (2026-07-28) — AI 算法增强层（8 大算法模块）

### 新增 — 大模型输入前处理
- **QueryProcessor** — 查询预处理层：意图识别（6种）、实体识别（学科术语词典）、指代消解、拼写纠错、策略建议
- **PromptPersonalizer** — 个性化 Prompt 调度器：根据认知风格选择回答结构、根据知识水平调整难度用语、根据薄弱点注入重点提醒、根据意图调整 temperature
- **ContextCompressor** — 智能上下文压缩：滑动窗口 + 规则摘要，超出 token 预算时自动压缩旧对话为关键词列表

### 新增 — 大模型输出后处理
- **AnswerQualityScorer** — 答案质量快速评分：5 维度（完整性/结构化/相关性/置信度/有据性）纯规则评估，毫秒级完成，低分才触发 LLM 反思，节省 80%+ LLM 调用
- **CitationAnstrator** — 答案引用标注：Jaccard 相似度匹配，自动标注哪些内容来自知识库、哪些来自 LLM 生成

### 新增 — 独立算法模块
- **BayesianKnowledgeTracer** — 贝叶斯知识追踪（BKT）：概率论建模每个知识点的掌握概率，区分题型猜对概率，与做题系统联动实时更新
- **AdaptiveDifficultyEngine** — 自适应难度引擎：三区模型（补救/巩固/拓展），基于 BKT 掌握概率动态分配题量
- **AdaptivePathPlanner** — 自适应路径排序：基于知识图谱拓扑 + 掌握度动态调整学习步骤优先级

### 集成点
- `tutor_agent.py`：QueryProcessor 入口预处理、ContextCompressor 上下文压缩、PromptPersonalizer 个性化生成、AnswerQualityScorer 质量评分、CitationAnnotator 引用标注
- `agent.py` quiz_submit：BKT 知识追踪实时更新
- `agent.py` quiz_adaptive：AdaptiveDifficultyEngine 自适应出题 prompt
- `path_agent.py`：AdaptivePathPlanner 路径动态重排

---

## v8.5.0 (2026-07-28) — 间隔重复系统、题库复用与模块精简

### 新增 — SM-2 间隔重复系统
- **错题复习调度**：基于 SM-2 算法的遗忘曲线间隔重复
  - `error_notes` 表新增字段：`review_count`、`last_review`、`next_review`、`ease_factor`、`review_interval`
  - 新错题自动设置 `next_review = 明天`
  - 做对延长间隔（1→3→7→17→42天），做错重置为1天
- **新增端点**：
  - `POST /review-submit` — 提交复习结果，更新间隔重复调度
  - `GET /review-due` — 基于 `next_review` 查询待复习错题（替代原有 `created_at` 算法）
- **首页待复习提醒**：工作台显示待复习错题数量，点击直接进入复习模式
- **数据库迁移脚本**：`scripts/migrate_error_notes_sr.py`

### 新增 — 题库复用
- **question_bank 表**：AI 出过的题自动存入题库，后续出题可复用
- **智能混合出题**：题库最多占 60%，剩余由 AI 生成，确保用户总能遇到新题
- **题库去重**：同一学科下相同题目文本不重复存入
- **使用次数追踪**：优先取使用次数少的题，平衡题库消耗

### 新增 — 做题答错自动保存错题本
- 在线做题答错的题目自动保存到错题本（去重）
- 从 quiz_sessions 获取学科信息，自动填充错题字段

### 新增 — 错题巩固功能
- 错题本中可选择学科和题量，直接进入做题模式重做错题
- 做题模块"错题重练"模式改为从错题本直接取题（不再 AI 重新生成）
- 支持从错题本 URL 参数自动进入复习模式

### 新增 — 做题实时计分板
- 做题过程中实时显示已答数、正确数、错误数、正确率
- 正确率颜色随分数变化（≥80% 绿色、≥60% 黄色、<60% 红色）

### 新增 — 流式路径生成
- 学习路径生成改为 SSE 流式输出（打印机效果）
- 生成过程中实时显示 AI 输出内容

### 优化 — 语音输入错误提示
- 语音输入失败时显示可见的错误提示（麦克风权限、浏览器不支持等）
- 错误提示 5 秒后自动消失

### 移除 — 学生画像精简
- 移除学生画像中的"成绩"Tab（成绩数据保留，仅移除 UI 入口）
- 移除学生画像中的"错题本"Tab（错题数据保留，仅移除 UI 入口）
- 学生画像现在只保留"画像"和"课程表"两个 Tab
- 移除番茄钟功能

---

## v8.4.0 (2026-07-27) — 学习行为追踪与模块合并

### 新增 — 学习行为追踪
- **视频浏览记录**：点击视频时自动记录标题、标签、分类到活动日志
- **图书浏览记录**：点击国图/鸠摩链接时记录标题、标签、来源
- **工作台活动流**：新增「视频学习」和「图书查阅」活动类型展示
- **数据存储**：localStorage 存储，按用户名隔离，最多保留 100 条

### 优化 — 学习路径与规划合并
- **去掉 Tab 切换**：学习路径和规划合并为单一页面
- **一键同时生成**：输入学习目标后同时生成路径和规划
- **统一输入框**：支持快捷预设（周计划/备考/新技能）

### 优化 — 脚本重命名
- `scripts/init_databases_v7.2.py` → `scripts/init_databases.py`，移除版本号
- 同步更新 README、CI workflow、deployment 文档、测试、setup.bat、launcher.py 中的所有引用

### 优化 — 学习资源模块三标签页
- AI 资源生成 — 多智能体生成 7 种类型资源
- 视频资源 — Bilibili 学习视频搜索与推荐（带 WBI 签名真实搜索）
- 图书资源 — 国家图书馆 + 鸠摩搜书图书搜索

---

## v8.3.0 (2026-07-27) — 图书资源整合（国家图书馆 + 鸠摩搜书）

### 新增 — 图书资源模块
- **BookResourceModule 组件**
  - 精选图书数据库：人工智能、NLP、大模型、计算机科学、数据分析、前端开发 6 大分类
  - 图书卡片展示：封面、标题、作者、出版社、年份、简介、标签
  - 外部链接跳转：国家数字图书馆 + 鸠摩搜书
  - 分类浏览和关键词搜索
- **后端 API**
  - `GET /api/agent/books/search` — 图书搜索（标题/作者/标签模糊匹配）
  - `GET /api/agent/books/recommend` — 推荐图书（按分类筛选）
  - `GET /api/agent/books/cover` — 封面图片代理（支持豆瓣 CDN）
- **前端 API 客户端**
  - `searchBooks()` — 搜索图书
  - `getBookRecommend()` — 获取推荐图书
- **学习资源模块三标签页**
  - AI 资源生成 — 多智能体生成 7 种类型资源
  - 视频资源 — Bilibili 学习视频搜索与推荐
  - 图书资源 — 国家图书馆 + 鸠摩搜书图书搜索

---

## v8.2.0 (2026-07-27) — Bilibili 视频资源整合

### 新增 — 学习资源模块升级
- **模块重命名**：「资源生成」统一更名为「学习资源」
- **标签页设计**：学习资源模块分为「AI 资源生成」和「视频资源」两个标签页
- **Bilibili 视频搜索**
  - 后端 `/api/agent/bilibili/search` 接口，基于精选视频库匹配
  - 关键词智能匹配：自动识别学科分类（深度学习/Python/RAG/前端等）
  - 返回视频标题、封面、简介、播放量、弹幕数、时长等完整信息
- **Bilibili 推荐视频**
  - 后端 `/api/agent/bilibili/recommend` 接口，支持按分类筛选
  - 分类体系：深度学习、Python、RAG与Agent、计算机视觉、前端开发、数据分析
  - 页面加载时自动获取推荐视频
- **视频卡片 UI**
  - 响应式网格布局（1~4列自适应）
  - 封面图片通过后端代理加载，解决跨域问题
  - 播放量、弹幕数、发布时间统计展示
  - 悬停播放按钮动画效果
- **封面图片代理**
  - `/api/agent/bilibili/cover` 接口，代理 Bilibili CDN 图片
  - 安全校验：仅允许 hdslb.com/bilibili.com 域名
  - 24 小时缓存策略
- **热门搜索标签**：预置 Python教程、机器学习、深度学习等快捷搜索

### 优化 — 文档更新
- 全部文档和 README 中「资源生成」统一更新为「学习资源」
- 系统标题更新为「基于多智能体的个性化学习辅助系统」

---

## v8.1.0 (2026-07-19) — 用户体验全面升级

### 新增 — 学习规划师与智能提醒
- **今日建议升级为专业学习规划师**
  - 多维度薄弱点分析：成绩（<60/75 分级）、错题（掌握率+错误原因）、画像 weak_points
  - 遗忘曲线复习推荐：超过 7 天未复习的知识点自动提醒
  - 学习计划检查：无计划时主动建议制定
  - 认知风格策略：视觉/听觉/动觉类型个性化学习方法推荐
  - 分类标签：薄弱（红）、复习（橙）、规划（蓝）、策略（紫）
  - `GET /api/agent/learning-recommendations` 返回结构化建议（含 category/action/detail/priority）
- **智能提醒系统**
  - `GET /api/agent/review-due` — 基于遗忘曲线（1/3/7/14/30 天间隔）返回待复习错题
  - `GET /api/agent/review-reminder` — 综合提醒卡片（错题复习 + 学习计划检查）
  - 前端 `ReviewReminderCard` 组件，红色脉冲点标记紧急项

### 新增 — 数据可视化与智能推荐
- **成绩趋势折线图**（Recharts LineChart）
  - 成绩 Tab 新增多科目趋势图，按考试日期排序
  - 最多展示 5 个科目，暗色主题，Tooltip 交互
- **资源类型智能推荐**
  - `getRecommendedTypes()` 根据学科关键词自动选择资源类型
  - 编程→代码+文档+题库，数学→文档+题库+思维导图，等等
  - 输入学科后自动勾选，用户仍可手动修改

### 新增 — 交互体验优化
- **AI 追问按钮**
  - TutorModule 最后一条 AI 回答下方显示 3 个追问按钮
  - "能再解释一下吗" / "举个例子说明" / "换个角度讲解"
  - 点击自动填入输入框
- **新用户引导流程**
  - 首次访问显示引导遮罩（3 步：构建画像→导入数据→生成资源）
  - 每步可点击跳转对应模块，"跳过引导"按钮
  - localStorage 记录完成状态，不重复显示
- **学习路径→学习资源联动**
  - PathModule 路径结果底部新增"为这条路径生成配套资源"按钮
  - 点击跳转资源模块并预填学习目标

### 新增 — 番茄钟计时器
- **PomodoroTimer 组件**
  - 圆形进度条 + 开始/暂停/重置
  - 可设置面板：专注时长（15/25/30/45/60 分钟 + 自定义输入）+ 休息时长（3/5/10/15 分钟 + 自定义输入）
  - 今日累计学习时长（localStorage 按日持久化）
  - 已完成番茄数统计
  - 设置面板默认折叠，点击"设置"展开

### 新增 — 错题录入优化
- **两步式极简表单**
  - 默认只显示：学科 + 题目 + 添加按钮（一行三元素）
  - "补充详情（可选）"折叠区：章节、标签、我的答案、正确答案、错误原因
  - 已填详情时折叠按钮显示紫色圆点提示
- **拍照识别入口优化**
  - 错题上传按钮改为"拍照/上传识别"，显示 Camera 图标

### 新增 — 工作台布局重构
- **今日建议横置**
  - 原右侧栏 SuggestionCard 替换 StatCards（学习记录/兴趣领域/生成资源/薄弱待补）
  - 改为横向 4 宫格布局（grid-cols-4），带分类边框颜色
  - 右侧栏精简为：雷达图 + 番茄钟 + 学习提醒

### 修复
- **协同学习数据库连接失败**
  - `data/collaboration_db.py` 导入函数名拼写错误：`get_assessment_db_path` → `get_assessments_db_path`

### 变更文件
- `services/tutor_agent.py` — 重写 `get_learning_recommendations`，新增 `_analyze_weaknesses`
- `backend/api/agent.py` — 新增 `/review-due`、`/review-reminder` 端点
- `frontend/components/WorkSpaceSection.tsx` — 新增 PomodoroTimer、ReviewReminderCard、OnboardingGuide；SuggestionCard 横置
- `frontend/components/modules/ProfileModule.tsx` — 两步式错题表单、成绩趋势折线图、Camera 图标
- `frontend/components/modules/ResourcesModule.tsx` — 资源类型智能推荐
- `frontend/components/modules/TutorModule.tsx` — AI 追问按钮
- `frontend/components/modules/PathModule.tsx` — 学习资源联动按钮
- `frontend/components/DashboardContent.tsx` — PathModule 传递 onNavigateModule
- `mobile/app/(tabs)/index.tsx` — 今日建议分类标签
- `data/collaboration_db.py` — 修复函数名拼写

---

## v8.0.0 (2026-07-17) — 检索系统全面升级 + 协同学习

### 新增 — P0 高收益优化
- **语义缓存** (`SemanticCache`)
  - 基于向量相似度的缓存匹配（阈值 0.92）
  - 相似问题直接复用缓存结果，减少 API 调用
  - 集成到 `hybrid_search()` 方法
- **检索评测指标** (`services/retrieval_evaluator.py`)
  - NDCG@k、MRR、Recall@k 三个标准指标
  - 支持创建评测数据集、标注查询、运行评测、策略对比
  - SQLite 持久化评测结果
- **Multi-Hop 可视化**
  - 推理链路展示（跳数标签 + 关系 + 置信度）
  - Mermaid 知识关联图谱渲染
  - 新增 `POST /api/agent/multi-hop-search` 端点
- **Milvus 索引升级**
  - 按文档量自动选择：<10K → FlatIP，10K-100K → IVFFlat，>100K → HNSW
  - `_maybe_upgrade_index()` 自动升级
  - `index_type` / `index_info` 属性监控

### 新增 — P1 体验提升
- **Self-RAG 检索决策** (`services/self_rag.py`)
  - `retrieval_gate()`: 前置判断是否需要检索
  - `strategy_router()`: 按题型自动选择策略
  - `result_verifier()`: 后置校验检索质量
- **ReAct 推理-检索交替** (`multi_hop_retriever.react_retrieve()`)
  - 推理→检索→推理 交替执行
  - LLM 判断信息充分性，精准检索
  - 适配推导题、多步骤答疑
- **智能路由**（按题型自动分发）
  - 代码题 → hybrid，概念题 → HyDE，推导题 → ReAct，应用题 → Graph
- **Agent 协作实时可视化**
  - 状态追踪器 + SSE 推送
  - 事件类型：task_start / agent_thinking / task_complete
  - `GET /api/agent/agent-status/{session_id}` 轮询
  - `GET /api/agent/agent-status-stream/{session_id}` SSE 流

### 新增 — P2 锦上添花
- **命题级分块** (`document_parser.split_into_propositions()`)
  - LLM 将段落拆解为独立事实命题
  - 原子事实独立向量化，检索精度更高
- **知识图谱自动构建** (`multi_hop_retriever.build_knowledge_graph()`)
  - LLM-based NER + 关系抽取
  - 规则 + LLM 结果合并去重
  - 文档上传时异步构建
- **Reflector 增强**
  - `pairwise_compare()`: 多候选答案两两比较
  - `generate_and_select_best()`: 生成 2-4 条候选 + 选最优
- **协同学习小组** (`services/collaboration_service.py`)
  - 5 张新表：study_groups, group_members, shared_resources, learning_activities_feed, peer_reviews
  - 12 个 API 端点：小组管理、资源共享、学习动态、互评、进度对比
- **增强视觉识别** (`services/enhanced_vision_service.py`)
  - 图像预处理（自动旋转/放大/对比度/锐度/去噪）
  - 多策略 OCR 融合（通用 OCR + 结构化提取 + 专用 prompt）
  - 课表/错题/成绩单专用识别接口
  - 置信度评估 + 自动降级

### 变更
- `services/tutor_agent.py` — 集成 Self-RAG 三层决策
- `services/advanced_retrieval_service.py` — 新增 `react` 策略
- `services/agent_coordinator.py` — 新增状态追踪和 SSE 推送
- `services/student_data_service.py` — 图像识别升级为增强视觉服务
- `backend/main.py` — 注册 collaboration_router

### 新增文件
- `services/self_rag.py` — Self-RAG 检索决策器
- `services/retrieval_evaluator.py` — 检索评测模块
- `services/enhanced_vision_service.py` — 增强视觉识别服务
- `services/collaboration_service.py` — 协同学习小组服务
- `data/collaboration_db.py` — 协同学习数据库操作
- `backend/api/collaboration.py` — 协同学习 API

## v7.5.1 (2026-07-16)

### 变更
- **Embedding 服务改造**：从 MiMo Embedding API 改为本地 TF-IDF + SVD 方案
  - 移除 `sentence-transformers` 依赖，新增 `jieba`、`scikit-learn` 依赖
  - 向量维度从固定 768 维改为动态计算（50-200 维）
  - 启动时自动加载教育领域语料库训练模型
  - 纯本地实现，无需外部 API 和网络下载
- **API Key 更新**：MiMo API Key 已更新
- **文档更新**：更新所有技术文档中的向量化说明

### 新增
- `data/corpus/education_corpus.txt` — 教育领域语料库（82条）
- `backend/main.py` — 启动时自动训练 embedding 模型

## v7.5.0 (2026-07)

### 新增
- 学习能力雷达图（6维度评估）
  - 首页工作台右侧边栏迷你版（200px）+ 「AI 评定」按钮
  - 学生画像页面顶部完整版（280px + 分数标签），自动同步 AI 评分
  - 6维度：知识基础、学习目标、记忆能力、自控力、专注度、学习深度
  - 两种评估模式：规则评估（默认）+ AI 评定（MiMo 综合分析）
  - 评分缓存：localStorage 24小时有效，两页面共享
  - 使用 Recharts RadarChart，紫色主题，domain [0,5]
- AI 画像评定
  - `POST /api/agent/evaluate-profile`：MiMo 综合分析画像+使用数据
  - 评定记录持久化到 `profile_evaluations` 表
  - 参考数据：资源数、活动数、记忆统计
- 新增数据库表：`profile_evaluations`（ai_memory.db）
  - 字段：user_id, 6维度分数, reasoning, resource_count, activity_count
  - 按用户和时间索引
- 企业级改造
  - 测试覆盖：45个单元测试（core/database/services），全部通过
  - CI/CD：GitHub Actions 流水线（Lint + Test Python 3.10/3.11/3.12 + Type Check）
  - RBAC权限：4级角色（admin>teacher>student>guest），细粒度权限控制
  - 配置管理：pydantic-settings 环境隔离（dev/staging/prod）
  - 代码规范：Ruff linter + pre-commit hooks + coverage 配置
  - 依赖管理：pyproject.toml 主依赖+dev依赖分离

### 改进
- 启动脚本路径修复：所有 .bat 文件正确解析到项目根目录
- setup.bat 更新：MIMO_API_KEY 引用，安装 pydantic-settings
- 工作台背景：使用 DashboardBackground 线条装饰（与 Hero 页一致）
- 雷达图统一：共享计算函数 `lib/radar.ts`，消除两页面评分不一致

## v7.4.0 (2026-07)

### 新增
- 反思验证器（Reflector）
  - 答案质量评分（0-10分，四维度评估）
  - 证据链完整性检查
  - 低分自动触发二次检索重新生成（最多2次重试）
- 多跳推理检索（Multi-Hop Retriever）
  - 逻辑图构建（实体-关系三元组）
  - 2-5跳深度推理探索
  - 证据链验证与置信度计算
  - 第12种检索策略：`multi_hop`
- 自学习闭环（Self-Learning Loop）
  - 用户反馈收集（点赞/点踩/评分/评论）
  - 高质量经验筛选（评分≥4，置信度≥0.7）
  - 数据增强（QA变体生成）
  - RAG知识库增量更新
- 新增API端点
  - `POST /api/agent/feedback` — 提交反馈
  - `GET /api/agent/learning-stats` — 自学习统计
  - `POST /api/agent/trigger-learning` — 手动触发学习循环
- 新增数据库表
  - `knowledge_entity_graph`（ai_rag_knowledge.db）— 知识实体关系图
  - `user_feedback`（ai_memory.db）— 用户反馈
  - `learning_experiences`（ai_memory.db）— 自学习经验

### 改进
- TutorAgent 集成反思验证器，自动评估答案质量
- 辅导回答返回 interaction_id 用于反馈追踪
- 所有文档统一为 MiMo AI（移除讯飞星火/Spark/Kimi引用）
- 前端框架文档修正为 Next.js 14 App Router + React 18

## v7.3.0 (2026-07)

### 新增
- 移动端 App（React Native + Expo）
  - 工作台仪表盘
  - 学生画像模块（含雷达图）
  - 学习资源模块（7 种类型）
  - 学习路径模块
  - 智能辅导模块（SSE 流式）
  - 效果评估模块
  - 知识库模块
- 完整文档体系（docs/ 目录）
  - 系统架构设计
  - API 接口参考
  - 数据库设计
  - 多智能体系统设计
  - 检索算法详解
  - 记忆系统设计
  - 安全机制说明
  - 部署指南
  - 移动端开发指南

---

## v7.2.0 (2026-06)

### 新增
- 8 种自定义异常类，分层异常处理
- 数据访问对象层（DAO：ResourceDAO + ActivityDAO）
- 12 个 Pydantic 请求模型
- 敏感词外部配置（125 词）

### 改进
- JWT 密钥缺失时启动失败（不再静默降级）
- 核心端点改用 Pydantic 模型 + DAO 层
- 敏感词支持外部 JSON 配置热更新

---

## v7.1.0 (2026-05)

### 新增
- 无限长时记忆架构（四层记忆模型）
- 艾宾浩斯遗忘曲线衰减机制
- 记忆增强问答
- 知识图谱实体关系

### 改进
- 辅导智能体集成记忆增强
- 情景记忆按重要性衰减

---

## v7.0.0 (2026-04)

### 新增
- 多智能体协同架构（6 个专业智能体）
- 事件驱动消息总线（14 种消息类型）
- 协商决策机制
- 7 种学习资源类型
- 9 维度学生画像
- 混合检索系统（KNN + ANN + RRF）
- 11 种高级检索策略（2023-2026 前沿算法）
- 防幻觉三重保障
- 流式输出（SSE）
- 多数据库架构（9 个独立 SQLite）
- 单页面导航系统
