path = r'F:\项目\ai教学辅助系统\config\model_slots.yaml'
src = open(path, encoding='utf-8').read()
for slot in ['llm:', 'llm_fast:', 'llm_deep:']:
    old = slot + '\n    provider: mimo-cloud\n    model: "mimo-v2.5-pro"'
    new = slot + '\n    provider: local\n    model: "mimo-v2.6:latest"'
    assert old in src, slot
    src = src.replace(old, new)
open(path, 'w', encoding='utf-8', newline='').write(src)
print('llm slots -> local mimo-v2.6')
