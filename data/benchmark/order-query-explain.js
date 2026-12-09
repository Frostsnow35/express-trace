// order-query-explain.js — issue #5 验收：订单查询 explain("executionStats") 证据脚本
// 用法（在已执行 data/init/01、02、03 后）：
//   mongosh mongodb://127.0.0.1:27017/express_trace data/benchmark/order-query-explain.js
// 仅读不写；输出每个查询的 executionStats，winningPlan 应命中 idx_* 而非 COLLSCAN。
// 索引依据：data/init/02-create-indexes.js —— idx_created / idx_status_created 末尾均含 _id:-1，
// 与 listOrders 的 sort({created_at:-1,_id:-1}) 对齐（issue #5 评审阻塞项已修复）。

db = db.getSiblingDB("express_trace");

const cases = [
  {
    name: "T7 状态+时间范围+网点组合筛选（期望 idx_status_created，含 _id:-1）",
    filter: {
      current_status: "IN_TRANSIT",
      current_node: "武汉中转场",
      created_at: { $gte: new Date("2026-11-01T00:00:00+08:00"), $lte: new Date("2026-11-30T23:59:59.999+08:00") }
    },
    sort: { created_at: -1, _id: -1 }
  },
  {
    name: "纯时间排序（期望 idx_created，含 _id:-1）",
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

// 递归收集 winningPlan 中的 IXSCAN 索引名与阶段，避免嵌套计划下漏读
function summarize(plan, out = { stages: [], indexes: [] }) {
  if (!plan || typeof plan !== "object") return out;
  if (plan.stage) out.stages.push(plan.stage);
  if (plan.indexName) out.indexes.push(plan.indexName);
  for (const key of ["queryPlan", "inputStage", "shards"]) {
    if (plan[key]) summarize(plan[key], out);
  }
  if (Array.isArray(plan.inputStages)) plan.inputStages.forEach((s) => summarize(s, out));
  return out;
}

for (const c of cases) {
  print(`\n===== ${c.name} =====`);
  let q = db.orders.find(c.filter);
  if (c.sort) q = q.sort(c.sort);
  const stats = q.explain("executionStats");
  const plan = summarize(stats.queryPlanner?.winningPlan);
  const exec = stats.executionStats;
  const collscan = plan.stages.includes("COLLSCAN");
  const sort = plan.stages.includes("SORT");
  printjson({
    stages: plan.stages,
    indexNames: [...new Set(plan.indexes)],
    totalKeysExamined: exec?.totalKeysExamined,
    totalDocsExamined: exec?.totalDocsExamined,
    nReturned: exec?.nReturned,
    verdict: collscan ? "FAIL: COLLSCAN" : sort ? "WARN: in-memory SORT" : "PASS: IXSCAN only"
  });
}
