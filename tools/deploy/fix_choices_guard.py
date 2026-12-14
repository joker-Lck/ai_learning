# -*- coding: utf-8 -*-
"""Fix empty-choices IndexError in spark_client.py."""
from pathlib import Path

p = Path(r"F:\项目\ai教学辅助系统\services\spark_client.py")
c = p.read_text(encoding="utf-8")

# 1) chat() — guard empty choices
old1 = """            msg = response.choices[0].message
            content = msg.content or ""
            # 推理模型：content 为空或过短时从 reasoning_content 提取"""
new1 = """            if not getattr(response, "choices", None):
                error(f"MiMo 模型无返回结果 (model={model})")
                return "错误: 模型无返回结果，请稍后重试"
            msg = response.choices[0].message
            content = msg.content or ""
            # 推理模型：content 为空或过短时从 reasoning_content 提取"""
if old1 in c:
    c = c.replace(old1, new1, 1)
    print("patched chat() empty-choices guard")
else:
    print("chat() pattern not found")

# 2) chat_with_image() — same guard
old2 = """            msg = response.choices[0].message
            content = msg.content or ""
            if not content and hasattr(msg, 'reasoning_content') and msg.reasoning_content:"""
new2 = """            if not getattr(response, "choices", None):
                error(f"MiMo 视觉模型无返回结果 (model={model})")
                return "错误: 模型无返回结果，请稍后重试"
            msg = response.choices[0].message
            content = msg.content or ""
            if not content and hasattr(msg, 'reasoning_content') and msg.reasoning_content:"""
if old2 in c:
    c = c.replace(old2, new2, 1)
    print("patched chat_with_image() empty-choices guard")
else:
    print("chat_with_image() pattern not found")

# 3) finish_reason access in error message also guarded
c = c.replace(
    'error(f"MiMo 模型返回空内容 (model={model}, finish_reason={response.choices[0].finish_reason})")',
    'error(f"MiMo 模型返回空内容 (model={model}, finish_reason={(response.choices[0].finish_reason if response.choices else \'?\')})")',
)

p.write_text(c, encoding="utf-8")
print("done")
