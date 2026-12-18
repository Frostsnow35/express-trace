// run-explain-e3e4.js — 执行 e3/e4 及 dest_node 对照组的 executionStats explain
// 用法: node document/evidence/explain/run-explain-e3e4.js <输出目录>
// 数据: express_trace_explain（由 data/benchmark/gen-orders-explain.js 生成；本脚本只读）
import { MongoClient } from "mongodb";
import fs from "node:fs";
import path from "node:path";

const URI = "mongodb://127.0.0.1:27017";
const DB = "express_trace_explain";
const OUT = process.argv[2];
if (!OUT) { console.error("用法: node run-explain-e3e4.js <输出目录>"); process.exit(1); }

const cases = [
  {
    id: "e3",
    name: "订单按袋号等值查询（T12/T16 圈件）",
    coll: "orders",
    filter: { bag_no: "BG202611170001" },
    check: (docs) => docs.every((d) => d.bag_no === "BG202611170001") && docs.length === 1
  },
  {
    id: "e4",
    name: "袋按袋号等值查询（T12/T17 扫描定位）",
    coll: "bags",
    filter: { bag_no: "BG202611170001" },
    check: (docs) => docs.length === 1 && docs[0].bag_no === "BG202611170001"
  },
  {
    id: "e4-control",
    name: "袋按目的分拨查询（无索引对照组，预期 COLLSCAN）",
    coll: "bags",
    filter: { dest_node: "深圳南山分拨" },
    check: (docs) => docs.length > 0 && docs.every((d) => d.dest_node === "深圳南山分拨")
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

  for (const c of cases) {
    const coll = db.collection(c.coll);
    const stats = await coll.find(c.filter).explain("executionStats");
    const docs = await coll.find(c.filter).toArray();
    const plan = stages(stats.queryPlanner?.winningPlan);
    const exec = stats.executionStats;
    const rec = {
      id: c.id, name: c.name, db: DB, collection: c.coll,
      filter: c.filter, sort: null,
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
        sample: docs.slice(0, 2).map((d) => ({ order_no: d.order_no ?? null, bag_no: d.bag_no ?? null, dest_node: d.dest_node ?? null, current_status: d.current_status ?? null }))
      }
    };
    const dir = path.join(OUT, c.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "explain.json"), JSON.stringify(rec, null, 2), "utf8");
    fs.writeFileSync(path.join(dir, "query.txt"),
      "db." + c.coll + ".find(" + JSON.stringify(c.filter) + ").explain(\"executionStats\")\n", "utf8");
    console.log("[" + c.id + "] stages=" + JSON.stringify(plan.stages) +
      " index=" + JSON.stringify([...new Set(plan.indexes)]) +
      " nReturned=" + exec.nReturned +
      " keys=" + exec.totalKeysExamined + " docs=" + exec.totalDocsExamined +
      " ms=" + exec.executionTimeMillis + " correct=" + rec.correctness.passed);
  }
} finally {
  await client.close();
}
