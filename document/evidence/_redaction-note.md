# 提交前脱敏说明

- 处理时间：2026-12-14
- 原因：合成测试订单的发件人姓名使用了成员本人姓名，提交到公开仓库前统一脱敏。
- 替换规则：姓名字符串 → 「测试发件人」（仅替换字符串，**不改变**任何单号、订单状态、时间、数量、索引、关联关系或性能数据）。
- 原始暂存证据（_12-evidence-staging/）**只读保留、未改动**；仓库内归档副本为脱敏版本。
- 报告 document/05-验收报告.md §3 已同步说明。
- SHA-256：_manifest-d5.csv 中 srcHash 为暂存原始文件哈希，dstHash 为归档（脱敏后）文件哈希；被脱敏的行在 
ote 列标记。

## 被脱敏的归档文件（18 个）

- `db/T1/orderA-request.json`
- `db/T1/orderA-response.json`
- `db/T1/orderA-result.md`
- `db/T1/orderB-request.json`
- `db/T1/orderB-response.json`
- `db/T1/orderB-result.md`
- `db/T3/append-response.json`
- `db/T3/append-result.md`
- `db/T5/append-legal-response.json`
- `db/T5/append-legal-result.md`
- `db/T6/T6-3-detail/response.json`
- `db/T7/T7-01-list/response.json`
- `db/T7/T7-02-list/response.json`
- `db/T7/T7-08-list/response.json`
- `db/T7/T7-13-list/response.json`
- `db/T7/T7-16-list/response.json`
- `db/T7/T7-17-list/response.json`
- `db/T7/T7-18-list/response.json`