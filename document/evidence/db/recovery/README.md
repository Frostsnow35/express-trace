# 恢复取证说明（recovery）

## 文件来源

| 文件 | 来源 | 采集时间（+08:00） | 用途 |
|---|---|---|---|
| `pre-crash-baseline-samples.json` | `D1-3-2/after-samples.json` | 2026-12-11 00:19:28 | **异常终止前**的正式库基线快照（10 单 / 2 袋） |
| `post-recovery-samples.json` | `D1-4-2/orders-snapshot-before.json` | 2026-12-11 10:51:55 | **第二次恢复启动后**重新采集的正式库快照（10 单） |
| `mongod-recovery-20261211-1051.txt` | `mongod.log` 中 10:51:10 启动片段 | 2026-12-11 10:51:10 | `Detected unclean shutdown` → WiredTiger recovery → `startup complete` |
| `recovery-comparison.json` | 由上述两份快照派生计算 | 2026-12-11 12:00 | 逐单比对结果（状态 / 轨迹数 / updated_at / created_at） |

## 时间线

1. 2026-12-11 00:19:28：D1-3-2 测试结束，采集基线快照（10 单 / 2 袋）。
2. 约 00:22：MongoDB 手动进程随会话结束而**非正常终止**（`mongod.log` 最后写入 00:22:16 后无记录）。
3. 10:46:58：首次重新启动，WiredTiger 自动恢复（控制台记录 310ms）；该实例随后又被误终止。
4. 10:51:10：第二次启动，再次检测到 unclean shutdown 并恢复成功（112ms），`mongod startup complete`。
5. 10:51:55：采集恢复后快照 `post-recovery-samples.json`，与基线逐项比对：**10 单四项字段差异为 0**。

## 证据限制（必须如实说明）

- **10:46:58 那次启动的日志未能归档**：mongod 以 `--logpath` 启动且未加 `--logappend`，下次启动时日志被截断，该段恢复日志已丢失；本次归档日志只覆盖 10:51:10 那次启动。
- 数据一致性结论只基于「恢复后快照 vs 异常终止前基线」的**抽样比对**（10 单的状态、轨迹数、updated_at、created_at），不等于对全库所有字段的完整性证明。
- `D1-4-2/orders-snapshot-before.json` 同时作为 T8 测试前快照归档在 `db/T8/_context/`，两处内容相同、用途不同。