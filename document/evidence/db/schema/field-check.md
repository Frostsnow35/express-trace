# 字段级数据模型核对（orders / bags）

> 核对时间：2026-12-14 ｜ 对照来源：`document/02-数据模型设计.md`、`code/backend/src/models/{order,bag}.js`、`data/init/01-create-collections.js`、`code/backend/src/services/*.js`、`code/backend/src/models/counter.js`
> 规范：沿用 §8.1「文档位置 / 原文要求 / 代码实际行为 / 差异 / 处理意见」；本文件只记录，不修改 `document/02`、Schema 或 validator。

格式说明：行号指当前仓库文件。

## 一、orders（订单）

| 文档位置 | 原文要求 | 代码实际行为 | 差异 | 处理意见 |
|---|---|---|---|---|
| 02 §3.2 L42 | `_id` 为 ObjectId | Mongoose 默认 ObjectId；无自定义 `_id` | 无 | 一致 |
| 02 §3.3 L86 | `order_no` 唯一，`ET`+`yyyyMMdd`+6 位 | `models/order.js` L18 `String required unique`；validator L26-29 `required` + `^ET[0-9]{14}$`；`02-create-indexes.js` unique 索引；`orderService.js` L151 由 `nextSerial("ET",6)` 生成 | 无 | 一致 |
| 02 §3.3 L87 | `sender`/`receiver` 必填，含 name/phone/address | Schema L19-28 三个子字段均 required；validator L31-48 required + 子字段 required；`orderService.js` L15-26 非空字符串（trim）；无 phone 格式校验 | 文档未规定电话格式 → **文档未描述**，非差异 | 保留现状 |
| 02 §3.3 L88 | `package` 必填（weight_kg/quantity/category/remark） | Schema L29-34：weight_kg/quantity/category required，remark default ""；validator L49-58：weight_kg 数值 minimum 0、quantity 数值 minimum 1、category string 必填、remark 可选 string | `02` 未写数值约束；`03 §3.1`/`orderService.js` L33-38 要求 weight_kg > 0、quantity 正整数，而 **validator 允许 weight_kg=0 与小数 quantity** | **层间约束不一致**（DB 校验比 API 宽松）→ 记录，交 §8.3；不建议为此改动 02 |
| 02 §3.3 L89 | `current_status` 枚举（§4 五态） | Schema L35 enum 五态；validator L59 enum；`trackingService.js` L7-13 状态机；建单固定 `CREATED`（`orderService.js` L158） | 无 | 一致 |
| 02 §3.3 L90 | `current_node` 必填 string | Schema L36 required；validator L60 string（未 required 列，但属 orders required？见 validator L24：required 列表含 current_node） | 无 | 一致 |
| 02 §3.3 L91 | `bag_no` string\|null，默认 null，`BG`+12 位 | Schema L37 `String default null`；validator L61-64 `string\|null` + `^BG[0-9]{12}$`，**但不在 required 列表** | validator 允许缺省 `bag_no` 字段；应用写入总是显式 `null` | 记录（仅绕过 API 直写时可见），不修改 |
| 02 §3.3 L92-96 | `tracking` 默认 `[]`，子文档 time/node/action/status；time 单调不减 | Schema L6-14：四子字段 required、enum、`_id:false`；validator L66-78 同构；`trackingService.js` L51-55 仅允许 time 不早于数组末条，L58-75 `$push` + `$set`；读取时 `getOrder`/`trackService` 排序 | 单调性/顺序由**业务层**保证，validator 不强制；存储顺序取决于写入 | 记录（设计如此），不修改 |
| 02 §3.3 L97 | `created_at`/`updated_at` date 自动 | Schema L39-40 required；validator L79-80 date；建单 `now`；追加轨迹时 `updated_at=trackTime`，袋扫时 `updated_at=scanTime` | `updated_at` 语义是"操作时间"而非墙钟写入时间——文档未细化 | 记录（实现细节） |
| 02 §3.3 L82（表头未列） | 未提 versionKey | Schema L42 `versionKey:false`（无 `__v`） | 文档未描述、代码已实现（无害） | 无需处理 |
| 02 §3.6 L141 | moderate 校验 | `01-create-collections.js` L17-84 `validationLevel: moderate`、`validationAction: error` | 无 | 一致 |

## 二、bags（集包袋）

| 文档位置 | 原文要求 | 代码实际行为 | 差异 | 处理意见 |
|---|---|---|---|---|
| 02 §3.5 L131 | `bag_no` 唯一，`BG`+`yyyyMMdd`+4 位 | Schema `models/bag.js` L28 required unique；validator L104-107 required + `^BG[0-9]{12}$`；`02-create-indexes.js` unique 索引；`nextSerial("BG",4)` | 无 | 一致 |
| 02 §3.5 L132 | `dest_node` 必填 | Schema L29 required；validator L108 | 无 | 一致 |
| 02 §3.5 L133 | `status` 枚举（§4 七态） | Schema L30 enum BAG_STATUS（7 态）；validator L109 enum；`bag.js` L9-14 状态机 | 无 | 一致 |
| 02 §3.5 L134 | `order_nos` array\<string\> 默认 [] | Schema L31 `[String] default []`；validator L111-114 数组 string；`addItem` 用 `$addToSet` | 无（未设 uniqueItems，重复由 `$addToSet` 避免） | 一致 |
| 02 §3.5 L135-136 | `scans` 默认 []，时序追加；子字段 time/node/action/type，type 五枚举 | Schema L16-24 四子字段 required、type enum、`_id:false`；validator L115-127；`scanBag` L84-100 时序校验后 `$push` | 读取 `getBag` 未排序（`03 §3.13` 要求升序）——属 document/03 与实现差异，已在前次审核登记 | 已在 §8.3 待裁决，不重复处理 |
| 02 §3.5 L137 | `created_at`/`updated_at` date | Schema L33-34 required；validator L128-129；建袋/扫描/异常更新 | 无 | 一致 |
| 02 §2 L26 | 袋-件双向锚定，应用层校验互斥 | `orders.bag_no` 与 `bags.order_nos` 无 DB 级联合约束；`addItem` L55-62 检查并两步写入 | 文档已写明"应用层校验"，一致 | 一致 |

## 三、文档未描述但代码存在的集合/字段

| 项 | 说明 | 差异 | 处理意见 |
|---|---|---|---|
| `counters` 集合 | `models/counter.js` L4-12、L20-28 定义 `{key, seq}`（`$inc` 自增），用于生成 `order_no`/`bag_no`；`document/02 §3.1` 只列 `orders`、`bags` | **文档未描述（代码已实现）** | 记录（§8.3 待裁决）；不擅自改 02 |
| 额外字段 | `sender/receiver/package/tracking/scans` 的 validator 未设 `additionalProperties:false`；Mongoose 默认 strict 会丢弃未知字段 | **文档未描述**（DB 层不禁止额外字段） | 记录为防御性观察项 |

## 四、结论

- 两集合的字段名、类型、必填、默认值、枚举与嵌套结构在 **`document/02` ↔ Mongoose Schema ↔ JSON Schema validator ↔ 业务写入代码** 之间总体一致。
- 明确差异 3 项：
  1. **`package.weight_kg` / `quantity`**：validator 允许 0 与小数，API 要求 `> 0` 与正整数（03 §3.1 口径）；
  2. **`bag_no`**：validator 未列入 required，文档写"默认 null"，应用写入始终显式 null；
  3. **`counters` 集合**：文档 02 未描述，代码已实现。
- 其余为"文档未细化/实现细节/业务层约束"（`updated_at` 取操作时间、tracking 单调性由业务层保证、phone 无格式校验、validator 不禁止额外字段）。
- 未修改 `document/02`、Schema、validator 或任何业务代码；未连接数据库。