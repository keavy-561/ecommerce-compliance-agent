# 商品合规审核台 · v0.7

在 Windows 上用 Node.js 24 或更新版本。将 config.example 复制为 .env，填入本机密钥。已有 .env 的用户只需追加缺少的字段。双击 start.cmd 或运行 node server.js，访问 http://127.0.0.1:8731/ 。仅供本机使用，不要公开转发端口。

## 审核路径

- 默认由 Node 调度两次云端模型调用，中间经过 Dify 知识库检索。LLM_API_KEY 未配置时使用词典初筛，除限定白名单外转人工。DIFY_DATASET_ID 和 DIFY_API_KEY 同时为空则只检索本地政策。
- 设置 DIFY_WORKFLOW_KEY 后，正式审核交给已发布的 Dify Workflow，仍需知识库凭据以校验原文。异常转 REVIEW，不静默重试其他模型。POC 勾选时使用 Node 调度与本地模拟规则。参见 [导入模板与接口约定](dify/README.md)。
- 模型只给建议。服务端检查政策编号、政策正文、商品证据、例外状态和决策。仅 RS-02 支持满足条件时建议拦截。仅审核美国站。未配置视觉接口时图片仅本地预览。检索查询和审核文本依配置发往云端，调用可能计费。
- 工作台支持单条、批量、导出与人工反馈。审核结果写入 SQLite，默认位于项目上级 compliance-data/reviews.sqlite，可用 DB_PATH 指定路径。保护数据库和导出的原文。反馈保留历史，页面显示最近一次。补充策略保存到 SQLite，支持草稿、关键词测试、审核发布、停用、回滚为草稿。发布仅在本机生效，不能直接拦截。
- 正式规则在 dify/policies，模拟规则在 dify/mock。旧版 rules.json、mock.json 和 Dify-TXT 仅为快照。规则变更后同步更新云端文档和工作流的规则匹配节点，并重启本机服务。

## 离线评测

在效果分析页下载 JSON 模板。为独立测试集填写 dataset、model、policy_version，以及 samples 数组中的唯一字符串 id、title、category、description、人工 expected、预测 predicted。三种标签为 PASS、REVIEW、BLOCK。导入前由操作者确认标注来源，系统不会自动把人工反馈作为标准答案。默认只评分已生成预测（最多 2000 条、2 MB）。可主动选择当前 Agent 重跑，最多 50 条，不发送人工答案，覆盖预测及版本字段。异常中止不保存不完整分数，已调用部分可能计费。

POST /evaluation 接收上述对象及 human_labeled=true。GET /evaluation 返回最新一轮，GET /evaluation/runs 返回最近 100 轮摘要。仅相同样本、内容及标签指纹可直接比较。二分类以 REVIEW 或 BLOCK 为需关注，另报三分类完全一致率。人工标注集由使用者提供。离线运行不进入业务审核统计。

## 验证

运行 node test.js、node cloud-test.js、node p0-test.js 做本地模拟测试，不读取 .env。运行 node --env-file=.env dify-cloud.js --compare 比较四条查询在 Top K 3/5 和重排开关下的表现，需联网及对应模型权限。DIFY_TOP_K 取 1–10，默认 3。DIFY_RERANK=true 启用通义 qwen3-rerank，默认关闭。分段每页 100 条，最多 20 页，检查去重、文档归属、召回分段和五项正文。异常时转人工。
## 治理与数据口径

面向美国站审核员，减少重复查找政策和核对举证的工作。单条或批量输入 → 提取与风险分类 → 关键词或混合检索 → 五项政策分析 → 引用与证据校验 → 原始建议 → 人工反馈。报告显示任务、规则摘要版本、本机提示词摘要和阶段用时。云端 Workflow 只记录外部调用用时，无法推断内部各节点耗时。图片未上传时，只有明确列入家纺白名单、类目匹配、无额外描述、无风险信号且未发生错误的基础商品可依规则建议通过。其余无依据商品继续复核。没有自动执行平台操作。

首页初始为空。载入示例或勾选模拟规则时记录为演示；点击清空回正式模式。历史按已加载任务筛选。原始建议、最新人工反馈及当前结论分开保存或派生。人工 REVIEW 仍待复核。人工分歧仅用于分析。效果页显示正式任务的业务统计和系统耗时，HTTP 请求及写入失败只统计本次进程。独立评测不写入业务记录。

策略页操作人是手填审计信息，无账号鉴权。测试只检查关键词命中，发布后作为本地复核条件；调整期间旧版继续生效，回滚恢复到草稿并需重新送审。AD-02 为本地新增退款保证规则，需手动上传至 Dify 并更新云端工作流。旧版四条规则的官方生效日期未核实。误填到 Workflow 的 sk- 模型密钥会被忽略。

## 图片审核

在 .env 加入 VISION_API_URL、VISION_MODEL、VISION_API_KEY，指定可信的 HTTPS Chat Completions 视觉服务，支持 image_url 数据和 JSON Object。单条审核将所选图片和商品信息发送给该服务，OCR 与品牌线索可能进入后续文本模型和检索服务。只保存文字分析，不保存图片原始字节。识别异常、可疑图文差异、图片品牌或功效线索进入复核。未做真实 OCR 质量评测。

## 样本与复现

npm test 执行核心、云端模拟、分段与 SQLite 集成测试。npm run evaluate 运行 50 条合成数据的无模型回归。预期标签未经独立人工确认，不可作为生产准确率。独立审核员逐条审定后才可在分析页确认标注。选择当前 Agent 重跑时输入预期政策数组 policies，系统记录实际命中 got。也可填写已有 predicted 和 got。对有政策预期及召回记录的样本统计全部目标政策均命中的比例。

使用 node --env-file=.env evaluation/evaluate.js hybrid 或将 hybrid 换成 rerank 复现检索测试，最后可附加 JSON 样本路径。DIFY_THRESHOLD 默认为空，可设为 0 到 1。agent 模式走当前审核链路，可能产生费用。运行明细保存在 evaluation/reports，本地 JSON 默认不上传。详见 [测试结果](evaluation/reports/baseline.md)。
