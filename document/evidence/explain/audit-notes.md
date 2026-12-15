# Explain 证据审计说明（e1/e2/e5）

> 本说明由 D2 只读审计补充，不改动任何 `explain.json`、`query.txt` 或旧文档。

## 1. 查询条件与执行计划核对

| 项 | 查询 | 计划 | 索引 | nReturned / keys / docs |
|---|---|---|---|---|
| e1 | `find({order_no:"ET20261117000001"})` | EXPRESS_IXSCAN | `idx_order_no` | 1 / 1 / 1 |
| e2 | `find({current_status:"IN_TRANSIT", created_at:{$gte,$lte}}).sort({created_at:-1,_id:-1})` | FETCH + IXSCAN | `idx_status_created` | 1000 / 1000 / 1000 |
| e5 | `find({order_no:{$regex:"^ET20261117"}}).sort({created_at:-1,_id:-1})` | FETCH + IXSCAN | `idx_created` | 5000 / 5000 / 5000 |

三项均无 COLLSCAN、无内存 SORT；`winningPlan` 顶层为 `FETCH` 时，索引名位于 `inputStage`。

## 2. e1 的 `executionTimeMillis = 0`

单次等值查询耗时低于 1ms 分辨率，`0` 只表示"未达到毫秒计数"，**不得**作为性能结论引用。

## 3. e2 与旧 T7 证据的差异

旧证据（`document/evidence/order-query-explain.json`）的 T7 用例过滤条件**还包含 `current_node`**（网点精确匹配），nReturned=333；
本轮 e2 **不含 `current_node`**，nReturned=1000。两者命中索引相同（`idx_status_created`），但**查询条件不同，不能直接比较返回数量**。

## 4. e5 新旧结果与 PR 描述偏差

- 旧证据：「单号前缀模糊」→ `idx_created`，keys/docs = 5000，nReturned = 5000；
- 本轮：同样 `idx_created`，5000/5000/5000；
- 结论：两轮一致。优化器为满足默认排序选择了 `idx_created` 做全索引扫描，而**未**使用 `idx_order_no` 做前缀范围扫描。
- **PR #25 描述中"前缀模糊走 idx_order_no"与实测不符**；旧证据 JSON 本身是正确的，需要更正的是文字描述。

## 5. 结果正确性验证方式

`run-explain.js` 对每个用例都重新执行查询（`toArray()`）并逐条断言：
- e1：返回恰好 1 条且单号匹配；
- e2：所有文档 `current_status = IN_TRANSIT` 且 `created_at` 落在区间内；
- e5：所有文档 `order_no` 以 `ET20261117` 开头。

即正确性来自**独立查询结果**，不是根据执行计划推断。

## 6. 未改动的内容

未修改旧 `explain.json`、PR #25、`document/01~04`、`document/06`。