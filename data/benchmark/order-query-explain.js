// order-query-explain.js — issue #5 验收：订单查询 explain("executionStats") 证据脚本
// 用法（在已执行 data/init/01、02、03 后）：
//   mongosh mongodb://127.0.0.1:27017/express_trace data/benchmark/order-query-explain.js
// 仅读不写；输出每个查询的 executionStats，winningPlan 应命中 idx_* 而非 COLLSCAN。

db = db.getSiblingDB("express_trace");

const cases = [
  {
    name: "T7 状态+时间范围+网点组合筛选（期望 idx_status_created / idx_node）",
    filter: {
      current_status: "IN_TRANSIT",
      current_node: "武汉中转场",
      created_at: { $gte: new Date("2026-11-01T00:00:00+08:00"), $lte: new Date("2026-11-30T23:59:59.999+08:00") }
    },
    sort: { created_at: -1, _id: -1 }
  },
  {
    name: "纯时间排序（期望 idx_created）",
    filter: {},
    sort: { created_at: -1, _id: -1 }
  },
  {
    name: "单号前缀模糊（期望 idx_order_no）",
    filter: { order_no: { $regex: "^ET20261117" } },
    sort: { created_at: -1, _id: -1 }
  },
  {
    name: "T6 按单号查详情（期望 idx_order_no）",
    filter: { order_no: "ET20261117000001" },
    sort: null
  }
];

for (const c of cases) {
  print(`\n===== ${c.name} =====`);
  let q = db.orders.find(c.filter);
  if (c.sort) q = q.sort(c.sort);
  const stats = q.explain("executionStats");
  const winning = stats.queryPlanner?.winningPlan;
  const exec = stats.executionStats;
  printjson({
    stage: winning?.queryPlan?.stage ?? winning?.stage,
    indexName: winning?.queryPlan?.inputStage?.indexName ?? winning?.inputStage?.indexName,
    totalKeysExamined: exec?.totalKeysExamined,
    totalDocsExamined: exec?.totalDocsExamined,
    nReturned: exec?.nReturned
  });
}
