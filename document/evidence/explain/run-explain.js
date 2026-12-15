import { MongoClient } from "mongodb";
import fs from "node:fs";
import path from "node:path";

const URI = "mongodb://127.0.0.1:27017";
const DB = "express_trace_explain";
const OUT = process.argv[2];

const START = new Date("2026-11-01T00:00:00+08:00");
const END = new Date("2026-11-30T23:59:59.999+08:00");

const cases = [
  {
    id: "e1",
    name: "按单号等值查询（T6 详情）",
    filter: { order_no: "ET20261117000001" },
    sort: null,
    check: (docs) => docs.length === 1 && docs[0].order_no === "ET20261117000001"
  },
  {
    id: "e2",
    name: "状态+时间范围组合筛选（T7，含 _id:-1 排序）",
    filter: { current_status: "IN_TRANSIT", created_at: { $gte: START, $lte: END } },
    sort: { created_at: -1, _id: -1 },
    check: (docs) => docs.every((d) => d.current_status === "IN_TRANSIT" &&
      d.created_at >= START && d.created_at <= END)
  },
  {
    id: "e5",
    name: "单号前缀模糊 + 默认排序（额外复核）",
    filter: { order_no: { $regex: "^ET20261117" } },
    sort: { created_at: -1, _id: -1 },
    check: (docs) => docs.every((d) => d.order_no.startsWith("ET20261117"))
  }
];

function stages(plan, out = { stages: [], indexes: [] }) {
  if (!plan || typeof plan !== "object") return out;
  if (plan.stage) out.stages.push(plan.stage);
  if (plan.indexName) out.indexes.push(plan.indexName);
  for (const k of ["queryPlan", "inputStage"]) if (plan[k]) stages(plan[k], out);
  if (Array.isArray(plan.inputStages)) plan.inputStages.forEach((s) => stages(s, out));
  return out;
}

const client = new MongoClient(URI);
await client.connect();
try {
  const db = client.db(DB);
  if (db.databaseName !== DB) throw new Error("库名不符: " + db.databaseName);
  const coll = db.collection("orders");

  for (const c of cases) {
    let q = coll.find(c.filter);
    if (c.sort) q = q.sort(c.sort);
    const stats = await q.explain("executionStats");
    const q2 = coll.find(c.filter);
    if (c.sort) q2.sort(c.sort);
    const docs = await q2.toArray();
    const plan = stages(stats.queryPlanner?.winningPlan);
    const exec = stats.executionStats;
    const rec = {
      id: c.id, name: c.name, db: DB,
      filter: c.filter, sort: c.sort,
      explain: stats,
      summary: {
        stages: plan.stages,
        indexNames: [...new Set(plan.indexes)],
        nReturned: exec.nReturned,
        totalKeysExamined: exec.totalKeysExamined,
        totalDocsExamined: exec.totalDocsExamined,
        executionTimeMillis: exec.executionTimeMillis,
        hasCollscan: plan.stages.includes("COLLSCAN"),
        hasSort: plan.stages.includes("SORT")
      },
      correctness: {
        returnedByQuery: docs.length,
        passed: c.check(docs),
        sample: docs.slice(0, 2).map((d) => ({ order_no: d.order_no, current_status: d.current_status, created_at: d.created_at }))
      }
    };
    const dir = path.join(OUT, c.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "explain.json"), JSON.stringify(rec, null, 2), "utf8");
    fs.writeFileSync(path.join(dir, "query.txt"),
      "db.orders.find(" + JSON.stringify(c.filter) + ")" +
      (c.sort ? ".sort(" + JSON.stringify(c.sort) + ")" : "") +
      ".explain(\"executionStats\")\n", "utf8");
    console.log("[" + c.id + "] stages=" + JSON.stringify(plan.stages) +
      " index=" + JSON.stringify([...new Set(plan.indexes)]) +
      " nReturned=" + exec.nReturned +
      " keys=" + exec.totalKeysExamined + " docs=" + exec.totalDocsExamined +
      " ms=" + exec.executionTimeMillis + " correct=" + rec.correctness.passed);
  }
} finally {
  await client.close();
}