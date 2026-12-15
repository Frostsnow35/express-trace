# T17 判定标准（写操作前固定）

## 代码事实
- 判重键：time(毫秒) + type + action（bagService.js:84-86）
- 命中判重：跳过袋 scans/status 写入（L87-101），**但仍执行传播**（L103）
- 传播过滤：`{bag_no, current_status:{$ne:"DELIVERED"}, tracking:{$not:{$elemMatch:{time,action:prefixed}}}}`（L180-184）
- propagated_count = `updateMany` 的 `modifiedCount`（L195-196）＝本次真正新增轨迹的订单数

## T17-B（并发首次）组合判据
1. 两个响应的 HTTP/code/message/propagated_count（预期 3 与 0，顺序不定）
2. 袋 scans 中该 (time,type,action) 记录条数（预期 1）
3. 3 张订单 tracking 各只新增 1 条且内容为 `[袋X] 封袋-T12`
4. 袋最终 status = SEALED
5. 无重复传播（无订单新增 2 条）、无部分成功（无订单漏加）、无数据不一致

## 明确禁止的判定
- **不得**仅凭"两个都 200 且 scans 只有 1 条"判定丢失更新或不通过；需结合 propagated_count、tracking 数、袋状态综合判断。
- 若两请求 propagated_count 均为 3 且每单新增 2 条 → 重复传播（失败）。
- 若某单未新增或袋状态非 SEALED → 部分成功（失败）。