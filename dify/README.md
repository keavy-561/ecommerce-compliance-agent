# Dify Workflow 接入

本目录包含可供导入的 compliance.yml 模板和本地规则。导入前检查工作区插件和 DSL 兼容性，模板不含任何密钥或实际知识库 ID。默认未填写应用密钥时使用 Node 编排，并非已发布的云端 Workflow。

1. 仅将 policies 中的18 个正式 Markdown 上传至美国站知识库，保留文件名。mock 不上传。文档需启用并完成索引。
2. 在工作室导入 compliance.yml，选择两个 LLM 节点的可用模型和供应商，确认知识检索节点已绑定正确的知识库，核对检索方式和分段元数据。默认 Top K 3，关闭重排。模板中按文件名选取完整的规则快照，只有命中的规则进入判断提示词。
3. 用 product_title、product_description、product_category、market（US）测试。检查成功输出的 facts、chunks、judgement 三个字段（建议通过保留原名，建议拦截统一加 block_ 前缀，人工复核统一加 review_ 前缀，仅修改输出名，保留变量来源），可为 JSON 字符串。chunks 每项须含 content 和 metadata.document_id、metadata.segment_id。知识库返回的内容须匹配原文，不要拼接额外说明。异常分支输出 error_route=REVIEW。节点中的规则和提示词为生成时快照，修改本地文件后需手动同步工作流。
4. 发布为 Workflow，复制应用 API Key 至本机 .env 的 DIFY_WORKFLOW_KEY。保留 DIFY_API_KEY 和 DIFY_DATASET_ID。重启后关闭模拟测试，提交商品，在导出结果中核对 workflow_run_id、policy_version、errors 和各条引用。密钥只用于服务端请求。
5. 服务端通过 POST /v1/workflows/run 阻塞执行，重新读取知识库分段校验。工作流的建议不直接执行。若校验失败或模型异常，最终转人工。工作流应用和知识库密钥不可混用。清空 DIFY_WORKFLOW_KEY 并重启可切回本地编排。

新版导入后重新选择两个模型和知识库。更新现有画布时同步两个提示词和 match_rules.py，节点输出 chunks/context/status 均为 String。若 context 等于 []，连接独立结束节点，输出 match_status（匹配节点 status）及 match_facts（提取查询 facts）。其他情况继续判断。未知文件名返回 POLICY_GAP，空结果返回 NO_MATCH，后端对照原文线索判断有无漏召回。仅故障分支使用 error_route=REVIEW，后端标 TECHNICAL_ERROR。旧发布版仅返回 error_route 时无法倒推空结果。
知识库仅上传 policies 下的 18 个 Markdown，按编号去重，文件名必须保留。新规则未同步前本地命中但云端缺失时进入复核。
