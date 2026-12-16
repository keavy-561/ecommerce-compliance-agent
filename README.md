# 商品合规审核台 · v0.7

在 Windows 上用 Node.js 24 或更新版本。将 config.example 复制为 .env，填入本机密钥。已有 .env 的用户只需追加缺少的字段。双击 start.cmd 或运行 node server.js，访问 http://127.0.0.1:8731/ 。仅供本机使用，不要公开转发端口。

## 审核路径

- 默认由 Node 调度两次云端模型调用，中间经过 Dify 知识库检索。LLM_API_KEY 未配置时使用本地词典初筛并转人工。DIFY_DATASET_ID 和 DIFY_API_KEY 同时为空则只检索本地政策。
- 设置 DIFY_WORKFLOW_KEY 后，正式审核交给已发布的 Dify Workflow，仍需知识库凭据以校验原文。异常转 REVIEW，不静默重试其他模型。POC 勾选时使用 Node 调度与本地模拟规则。参见 [导入模板与接口约定](dify/README.md)。
- 模型只给建议。服务端检查政策编号、政策正文、商品证据、例外状态和决策。仅 RS-02 支持满足条件时建议拦截。仅处理美国站文本，图片仅本地预览。检索查询和审核文本依配置发往云端，调用可能计费。
- 工作台支持单条、批量、导出与人工反馈。审核结果写入 SQLite，默认位于项目上级 compliance-data/reviews.sqlite，可用 DB_PATH 指定路径。保护数据库和导出的原文。反馈保留历史，页面显示最近一次。策略草稿仅限当前浏览器会话，尚未发布或同步。
- 正式规则在 dify/policies，模拟规则在 dify/mock。旧版 rules.json、mock.json 和 Dify-TXT 仅为快照。规则变更后同步更新云端文档和工作流的规则匹配节点，并重启本机服务。

## 离线评测

在效果分析页下载 JSON 模板。为独立测试集填写 dataset、model、policy_version，以及 samples 数组中的唯一字符串 id、title、category、description、人工 expected、预测 predicted。三种标签为 PASS、REVIEW、BLOCK。导入前由操作者确认标注来源，系统不会自动把人工反馈作为标准答案。默认只评分已生成预测（最多 2000 条、2 MB）。可主动选择当前 Agent 重跑，最多 50 条，不发送人工答案，覆盖预测及版本字段。异常中止不保存不完整分数，已调用部分可能计费。

POST /evaluation 接收上述对象及 human_labeled=true。GET /evaluation 返回最新一轮，GET /evaluation/runs 返回最近 100 轮摘要。仅相同样本、内容及标签指纹可直接比较。二分类以 REVIEW 或 BLOCK 为需关注，另报三分类完全一致率。人工标注集由使用者提供。离线运行不进入业务审核统计。

## 验证

运行 node test.js、node cloud-test.js、node p0-test.js 做本地模拟测试，不读取 .env。运行 node --env-file=.env dify-cloud.js --compare 比较四条查询在 Top K 3/5 和重排开关下的表现，需联网及对应模型权限。DIFY_TOP_K 取 1–10，默认 3。DIFY_RERANK=true 启用通义 qwen3-rerank，默认关闭。分段每页 100 条，最多 20 页，检查去重、文档归属、召回分段和五项正文。异常时转人工。
