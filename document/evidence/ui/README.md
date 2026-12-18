# 前端页面验收证据（68 判定点）

> 对应：`document/05-验收报告.md` §4
> 执行日期：2026-12-15
> 代码基线：`e3c7059`（#28/#29 合并后）；PR-A（`4bdce2f`）未改动 `code/`，页面代码与最终 main 相同
> 执行环境（PR-B 批次，与 §2 的 PR-A 环境不同）：Windows、Node **22.24.0**、MongoDB **7.0.50**、mongosh **2.14.2**、Database Tools **100.20.1**、Chrome **158.0.8127.108**（headless + CDP）
> 测试库：`express_trace_ui_test`（独立测试库，官方初始化脚本副本生成，8 单/2 袋/0 counters 基线；写入后为 9 单/5 袋/counters 2，详见报告 §4 与 `10-测试库数据变更清单`）；T8-5 使用空库 `express_trace_ui_test_zero`
> **正式库 `express_trace` 未改动**（8 单 / 2 袋 / 0 counters，核对记录见 `meta/`）

## 1. 结果总览

- 68 个页面判定点：**通过 68 / 不通过 0 / 未验证 0 / 未执行 0**
- 子场景：T9-2b 通过、T12-3b 通过
- 额外验证（不计入 68 点）：T7 单号前缀筛选、T12-0 初始合法扫描类型、T2 后端 40001（API）

汇总文件：`results/final-68-results.json`（逐点状态、详情、截图文件名）。

## 2. 证据结构

```
document/evidence/ui/
├── README.md                    本说明
├── screenshots/                 35 张截图（只读 16 + 写入 19）
├── results/
│   ├── readonly-results.json    只读阶段 29 条记录（含 1 个额外检查）
│   ├── write-results.json       写入阶段 42 条记录
│   ├── t14-results.json         T14 补测
│   ├── t8-5-results.json        T8-5 空库验证
│   ├── t2-backend-40001.json    T2 后端 40001 请求/响应
│   ├── final-68-results.json    合并后 68 点结果
│   └── readonly-phase-REPORT.md 只读阶段说明
├── scripts/                     自动化走查脚本（CDP，只读/写入）
└── meta/                        git 与数据库状态核对输出
```

## 3. 判定点 → 截图

| 判定点 | 截图 |
|---|---|
| T1-1 | `t01-1-required.png` |
| T1-2~5 | `t01-2-created.png` |
| T2-1~4 | `t02-missing-phone.png` |
| T3-1~5 | `t03-appended.png` |
| T4-a-1~2 | `t04a-delivered.png` |
| T4-b-1~3 | `t04b-before-submit.png`、`t04b-error.png` |
| T5-1~3 | `t05-time-early.png` |
| T6-1~4 | `t06-detail.png` |
| T6-5 | `t06-5-notfound.png` |
| T7-1 | `t07-status.png` |
| T7-2 | `t07-time.png` |
| T7-3 | `t07-node.png` |
| T7-4 | `t07-page2.png` |
| T7-5 | `t07-reload.png` |
| T7-6 | `t07-empty.png` |
| T8-1~4 | `t08-dashboard.png` |
| T8-5 | `t08-5-zero.png` |
| T9-1~3、T9-5 | `t09-track.png` |
| T9-2b | `t09-2b-empty-timeline.png` |
| T9-4 | `t09-4-notfound.png` |
| T11-1 | `t11-bag-created.png` |
| T11-2 | `t11-bag-3items.png` |
| T11-3 | `t11-item-bagtag.png` |
| T11-4~5 | `t11-sealed.png` |
| T12-1~2、T12-4 | `t12-arrive-scan.png` |
| T12-3、T12-3b | `t12-item-track.png` |
| T13-1 | `t13-broken-no-action.png` |
| T13-2~3 | `t13-40902.png` |
| T14-1~2 | `t14-40903.png` |
| T15-1~2 | `t15-opened.png` |
| T15-3~4 | `t15-item-after.png` |
| T16-1~4 | `t16-impact.png` |
| T17-1~3 | `t17-idempotent.png` |

## 4. 执行方式（可复现）

1. mongod 运行；后端从 `upstream/main` 代码副本（`tools\_review\latest-src`）以
   `MONGODB_URI=mongodb://127.0.0.1:27017/express_trace_ui_test` 启动；
2. 前端（用户沙箱外启动）`vite` 监听 `[::1]:5173`，通过 `http://localhost:5173` 访问；
3. Chrome headless + CDP 9222（经授权放宽沙箱），由 `scripts/` 下脚本驱动页面点击/输入/截图；
4. 只读阶段与写入阶段分开执行，写入仅通过页面/API 正常业务流程；每步记录 DOM 文本与截图。

## 5. 口径说明

- **T1-2**：以"跳转详情 + 状态徽标已创建"作为成功反馈；页面无独立成功 toast 文案。
- **T2**：页面 4 点为前端校验红字（缺收件人电话）；后端 40001 仅作 API 额外证据（`results/t2-backend-40001.json`，1 次必败请求，未落库），不计入 68 页面判定点。
- **T8-5**：空库隔离验证（`express_trace_ui_test_zero`，仅 01/02 初始化，5 状态计数均为 0、总量 0）。
- **T14**：首次尝试在 T15 拆袋之后执行，0002 已解籍被成功装入新袋（未报错，属测试顺序问题）；随后用仍在封袋内的 0003 重测通过，以 0003 结果为准，过程记录保留。
- **T7 / T15**：按组长裁决口径——T7 按 `current_node` 筛选；T15 拆袋后保留 `order_nos`。
- 页面断言与接口断言分开；本目录仅页面层证据，接口层证据见 PR-A `document/evidence/db/`。
