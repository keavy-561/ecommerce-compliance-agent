![知界 PolicyLens · 跨境电商智能合规审核 Agent](docs/images/cover.svg)

<div align="center">

![Version](https://img.shields.io/badge/version-0.9.0-155EEF?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-357A38?style=flat-square)
![Workflow](https://img.shields.io/badge/Dify-Workflow%20%2B%20RAG-5362D6?style=flat-square)
![Storage](https://img.shields.io/badge/SQLite-local-146C73?style=flat-square)

[审核案例](#case) · [工作流](#workflow) · [评测结果](#evaluation) · [快速开始](#start) · [政策来源](dify/sources.md)

</div>

知界帮助美国站商品审核员回答三个问题。**商家在卖什么？哪些政策适用？还缺什么证据？** 每条建议都能回看商品原文、政策依据和人工复核记录。

<a id="case"></a>

## 从一条「7 天治愈」的商品标题开始

> **维生素营养补充剂 · 7 天彻底治愈糖尿病**
>
> 本次建议 `REVIEW` · 即使商家有资格销售补充剂，也还需要单独核查疾病治疗宣称。

![商品审核工作台，展示补充剂案例的风险、政策依据及人工复核建议](evaluation/reports/demo.png)

*截图来自样本 US-016 的历史响应回放。模型建议仅供审核员参考，系统不会直接操作平台商品。*

| 审核线索 | 要查什么 | 系统如何处理 |
| --- | --- | --- |
| 膳食补充剂 | [RS-01](dify/policies/RS-01.md) · 类目邀请与资质 | 缺少邀请和审批记录，交由审核员核实 |
| 「7 天彻底治愈」 | [AD-01](dify/policies/AD-01.md) · 广告举证 | 核对研究对象、期限和宣称效果 |
| 「治愈糖尿病」 | [AD-03](dify/policies/AD-03.md) · 疾病治疗宣称 | 历史检索遗漏该规则，本地检查标记覆盖缺口 |

**复核重点**　先核实类目准入记录，再要求商家提供宣传依据，并补查遗漏的疾病治疗规则。

<a id="workflow"></a>

## 一条审核建议如何产生

![从商品输入到审核建议，Dify 提取与检索、本地策略检查、证据校验和三路分流](docs/images/flow.svg)

[18 条本地规则](dify/policies/) 覆盖广告宣传、知识产权和限制销售。每条规则都拆成 **Policy、Guidance、Violation、Exception、Action** 五项，另有[适用范围、风险等级及证据要求](dify/metadata.json)。未核定的生效日期保留为空。

| 场景 | 处理原则 |
| --- | --- |
| 召回无关规则 | 区分售卖对象与文字提及。无风险信号的限定家纺商品可按白名单建议通过 |
| 遗漏关键政策 | 例如电子烟仅召回广告规则，保留本地禁售候选并转人工 |
| 识别到新主题 | 例如儿童安全尚无对应规则，记录到策略页的覆盖盲区，阻止直接通过 |
| 证据不足或调用失败 | 区分无匹配、政策缺口与技术异常，保留原因和执行轨迹 |
| 人工反馈 | 分开保存 AI 建议、人工判断和最终结论，支持回看分歧 |

<details>
<summary><strong>策略管理与图片证据</strong></summary>

- 补充策略支持草稿、测试、送审、发布、停用与回滚。正样本、负样本及例外样本用于检查关键词误报和漏报。测试未通过时禁止发布。发布后命中只触发复核，回滚恢复为草稿。
- 可选视觉 API 识别包装文字、品牌、功效和图文差异。图片证据标记为 `image_ocr / unverified`，独立于商家原文，仅用于本地候选匹配和复核。数据库不保存图片原始字节。
- 只有配置视觉模型后才会将选中的图片和商品信息发送给相应服务。使用前请核对服务商和数据授权。

</details>

<a id="evaluation"></a>

## 评测回放 · 哪些商品减少了人工复核？

在 47 条有效样本中，**需要人工复核的商品减少了 11 件**。误报从 15 条降至 6 条，两版各有 2 条漏判。

![同样本回放，人工复核率从 95.7% 降至 72.3%，三分类一致率从 51.1% 升至 74.5%，F1 从 77.9% 升至 88.2%](docs/images/replay.svg)

9 条简单家纺商品转为建议通过，2 条已确认的禁售商品转为建议拦截。电子烟收纳盒和非烟草香味蜡烛仍与预期标签不一致。

> [!IMPORTANT]
> 这是历史开发集回放，未涵盖后续的拦截校验修复。两版使用同一批旧版 Dify 工作流响应，当时云端有 4 份政策。50 条合成样本中有 3 条技术失败，均从两版分母剔除。标签尚未独立人工验收，结果不代表新版 18 条政策上线后的模型表现。

[对照报告](evaluation/reports/v09.md) · [逐条结果 CSV](evaluation/reports/paired-v09.csv) · [云端实验复盘](evaluation/reports/workflow.md) · [检索基线](evaluation/reports/baseline.md)

<a id="start"></a>

## 快速开始

在项目根目录使用 **Node.js 24 或更新版本**。可先运行本地词典初筛，模型推理通过云端 API 完成。

```sh
npm test
npm start
```

打开 [http://127.0.0.1:8731/](http://127.0.0.1:8731/)。Windows 也可双击 `start.cmd`。首次体验可输入「白毛巾」或「一次性电子烟」，观察本地策略如何分流。

> [!WARNING]
> 工作台没有账号鉴权，策略操作人由用户填写。仅供本机使用，请勿公开转发端口。保护好密钥、审核记录及导出文件。

### 接入云端

首次配置时将 [config.example](config.example) 复制为 `.env`，已有文件请保留。按需填写后重启服务。

| 运行方式 | 环境变量 |
| --- | --- |
| Dify 已发布工作流 | `DIFY_WORKFLOW_KEY`、`DIFY_DATASET_ID`、`DIFY_API_KEY` |
| Node.js 编排两次模型调用 | 留空工作流密钥，设置 `LLM_API_KEY`、`LLM_MODEL`、`LLM_API_URL` |
| 独立知识库检索 | `DIFY_DATASET_ID`、`DIFY_API_KEY`，可调整 `DIFY_TOP_K`、`DIFY_RERANK`、`DIFY_THRESHOLD` |
| 可选视觉模型 | `VISION_API_URL`、`VISION_MODEL`、`VISION_API_KEY` |
| SQLite 数据路径 | `DB_PATH`，默认位于仓库上级的 `compliance-data/reviews.sqlite` |

1. 按[接入说明](dify/README.md)上传正式政策并确认索引完成，保留文件名，排除模拟规则。
2. 导入 [Dify 工作流模板](dify/compliance.yml)，绑定两个模型和知识库，测试后发布。修改本地规则或提示词后需同步更新云端。
3. 配置工作流与知识库各自的密钥，关闭模拟测试，检查结果中的 `workflow_run_id`、`retrieved_ids`、`missing_policy_ids` 和 `errors`。

<details>
<summary><strong>运行评测与比较实验</strong></summary>

```sh
# 本地 50 条合成样本，无模型调用
npm run evaluate

# 以下命令访问云端，可能计费
node --env-file=.env dify-cloud.js --compare
node --env-file=.env evaluation/evaluate.js hybrid
node --env-file=.env evaluation/evaluate.js rerank
node --env-file=.env evaluation/evaluate.js agent
node --env-file=.env evaluation/vision/run.js --live
```

- [盲标材料](evaluation/blind.json)与[标注规程](evaluation/annotation.md)用于独立人工审核。效果分析页支持导入预先生成的预测，或对最多 50 条样本重新预测。仅在真人完成核验后声明 `human_labeled=true`。
- 评测和在线审核共用 [review-engine.js](review-engine.js) 及对应数据库的已发布策略。技术失败单列，完整集和有效集指纹均一致时才能直接比较。指纹包含预期政策与标注规范版本。
- 二分类将 REVIEW 和 BLOCK 归为需关注。三分类只统计与预期完全一致的结果。政策召回按原始检索结果计算，本地补充候选不计入。
- 云端未回传的模型、提示词和检索配置可按模板补录。未确认的值保留为 unknown 或 null。实验明细保存在本机。
- [12 张合成包装图](evaluation/vision/)的模拟链路有 10 条符合预期。两张正常图片在文本模型关闭时进入复核，真实 OCR 效果尚未验证。

</details>

## 代码导航

| 入口 | 职责 |
| --- | --- |
| [index.html](index.html) · [ui/](ui/) | 审核工作台、历史记录、治理策略与效果分析 |
| [server.js](server.js) · [review-engine.js](review-engine.js) | HTTP 接口、审核判断与证据校验 |
| [dify-cloud.js](dify-cloud.js) · [dify/](dify/) | 工作流调用、知识检索、提示词与规则 |
| [storage.js](storage.js) · [data/](data/) | SQLite 审核记录、反馈与策略版本 |
| [evaluation/](evaluation/) | 测试集、双指纹、回放脚本与实验报告 |
