# T8-2 接口 vs 数据库逐项对账

| 状态 | 接口 count | DB count | 一致 |
|---|---|---|---|
| CREATED | 1 | 1 | ✅ |
| PICKED_UP | 6 | 6 | ✅ |
| IN_TRANSIT | 1 | 1 | ✅ |
| OUT_FOR_DELIVERY | 1 | 1 | ✅ |
| DELIVERED | 1 | 1 | ✅ |
| **合计** | **10** | **10** | ✅ |

- 数据库订单总数（countDocuments({})）= 10

- 接口 total = 10

- 接口 total == 五项接口 count 之和：True

- 接口 total == 数据库总数：True