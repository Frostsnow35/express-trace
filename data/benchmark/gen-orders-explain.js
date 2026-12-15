// gen-orders-explain.js — 生成 explain 专用 5000 单基准数据（独立库 express_trace_explain）
// 用法: cd data/benchmark && node gen-orders-explain.js
// 契约: 5000 orders + 200 bags；前 200 单与 200 袋一一对应；5 状态各 1000；tracking 1~5 条；
//       created_at 在 2026-11-01 ~ 2026-11-17 均匀分布；索引与 data/init/02-create-indexes.js 完全一致。
// 安全: 只允许 drop 本库 express_trace_explain；断言失败以非零码退出。

import { MongoClient } from "mongodb";

const URI = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017";
const DB_NAME = "express_trace_explain";
const EXPECTED_DB = "express_trace_explain";

const N_ORDERS = 5000;
const N_BAGS = 200;
const STATUSES = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"];
const BAG_STATUSES = ["OPEN", "SEALED", "IN_TRANSIT", "ARRIVED", "OPENED"];
const DEST_NODES = ["深圳南山分拨", "武汉中转场", "北京海淀分拨"];

function fail(msg) { console.error("[ASSERT-FAIL] " + msg); process.exitCode = 1; }
function assert(cond, msg) { if (!cond) { fail(msg); throw new Error(msg); } }

function pad(n, w) { return String(n).padStart(w, "0"); }
const DAY = 24 * 3600 * 1000;
const T0 = Date.UTC(2026, 10, 1, 0, 0, 0);   // 2026-11-01T00:00:00Z
const T1 = Date.UTC(2026, 10, 17, 0, 0, 0);  // 2026-11-17T00:00:00Z

function buildData() {
  const orders = [];
  for (let i = 0; i < N_ORDERS; i++) {
    const seq = i + 1;
    const orderNo = "ET20261117" + pad(seq, 6);
    const createdAt = new Date(T0 + Math.round(((T1 - T0) * i) / (N_ORDERS - 1)));
    const trackCount = (i % 5) + 1;                     // 1..5
    const tracking = [];
    for (let k = 0; k < trackCount; k++) {
      tracking.push({
        time: new Date(createdAt.getTime() + (k + 1) * 3600 * 1000),
        node: DEST_NODES[(i + k) % DEST_NODES.length],
        action: "基准轨迹-" + k,
        status: STATUSES[(i + k) % STATUSES.length]
      });
    }
    orders.push({
      order_no: orderNo,
      sender: { name: "压测发件", phone: "13800000000", address: "基准地址" },
      receiver: { name: "压测收件", phone: "13900000000", address: "基准地址" },
      package: { weight_kg: 1 + (i % 5), quantity: 1, category: "基准", remark: "" },
      current_status: STATUSES[i % 5],
      current_node: DEST_NODES[i % DEST_NODES.length],
      bag_no: i < N_BAGS ? ("BG20261117" + pad(i + 1, 4)) : null,
      tracking,
      created_at: createdAt,
      updated_at: tracking.length ? tracking[tracking.length - 1].time : createdAt
    });
  }
  const bags = [];
  for (let i = 0; i < N_BAGS; i++) {
    bags.push({
      bag_no: "BG20261117" + pad(i + 1, 4),
      dest_node: DEST_NODES[i % DEST_NODES.length],
      status: BAG_STATUSES[i % BAG_STATUSES.length],
      order_nos: [orders[i].order_no],
      scans: [],
      created_at: new Date(T1 - DAY * (i % 5)),
      updated_at: new Date(T1 - DAY * (i % 5))
    });
  }
  return { orders, bags };
}

const EXPECTED_ORDERS_INDEXES = {
  _id_: { _id: 1 },
  idx_order_no: { order_no: 1 },
  idx_status_created: { current_status: 1, created_at: -1, _id: -1 },
  idx_node: { current_node: 1 },
  idx_created: { created_at: -1, _id: -1 },
  idx_order_bag: { bag_no: 1 }
};
const EXPECTED_BAGS_INDEXES = {
  _id_: { _id: 1 },
  idx_bag_no: { bag_no: 1 }
};

async function ensureIndex(coll, name, keys, options = {}) {
  const existing = (await coll.indexes()).find((i) => i.name === name);
  if (existing && JSON.stringify(existing.key) !== JSON.stringify(keys)) {
    await coll.dropIndex(name);
  }
  await coll.createIndex(keys, { ...options, name });
}

async function main() {
  if (DB_NAME !== EXPECTED_DB) throw new Error("库名保护失败");

  const client = new MongoClient(URI);
  await client.connect();
  try {
    const db = client.db(DB_NAME);
    if (db.databaseName !== EXPECTED_DB) throw new Error("拒绝操作非基准库: " + db.databaseName);

    console.log("[gen] 目标库: " + db.databaseName + " （仅该库会被 drop）");
    await db.dropDatabase();
    console.log("[gen] 已 drop 目标库，开始生成 ...");

    const { orders, bags } = buildData();
    await db.collection("orders").insertMany(orders);
    await db.collection("bags").insertMany(bags);
    console.log("[gen] 写入完成: orders=" + orders.length + " bags=" + bags.length);

    await ensureIndex(db.collection("orders"), "idx_order_no", { order_no: 1 }, { unique: true });
    await ensureIndex(db.collection("orders"), "idx_status_created", { current_status: 1, created_at: -1, _id: -1 });
    await ensureIndex(db.collection("orders"), "idx_node", { current_node: 1 });
    await ensureIndex(db.collection("orders"), "idx_created", { created_at: -1, _id: -1 });
    await ensureIndex(db.collection("orders"), "idx_order_bag", { bag_no: 1 });
    await ensureIndex(db.collection("bags"), "idx_bag_no", { bag_no: 1 }, { unique: true });
    console.log("[gen] 索引创建完成");

    // ---------- 断言 ----------
    const ordersColl = db.collection("orders");
    const bagsColl = db.collection("bags");
    const nOrders = await ordersColl.countDocuments({});
    const nBags = await bagsColl.countDocuments({});
    assert(nOrders === 5000, "orders 数量=" + nOrders);
    assert(nBags === 200, "bags 数量=" + nBags);

    const withBag = await ordersColl.countDocuments({ bag_no: { $ne: null } });
    const nullBag = await ordersColl.countDocuments({ bag_no: null });
    assert(withBag === 200, "有袋订单数=" + withBag);
    assert(nullBag === 4800, "无袋订单数=" + nullBag);

    const bagDocs = await bagsColl.find({}, { projection: { _id: 0, bag_no: 1, order_nos: 1 } }).toArray();
    const refs = bagDocs.reduce((s, b) => s + b.order_nos.length, 0);
    assert(refs === 200, "bags.order_nos 总引用=" + refs);

    // 双向一致性
    const orderBagMap = new Map();
    await ordersColl.find({ bag_no: { $ne: null } }, { projection: { _id: 0, order_no: 1, bag_no: 1 } })
      .forEach((o) => orderBagMap.set(o.order_no, o.bag_no));
    let mismatch = 0;
    for (const b of bagDocs) {
      for (const on of b.order_nos) {
        if (orderBagMap.get(on) !== b.bag_no) mismatch++;
      }
    }
    for (const [on, bn] of orderBagMap) {
      const bag = bagDocs.find((x) => x.bag_no === bn);
      if (!bag || !bag.order_nos.includes(on)) mismatch++;
    }
    assert(mismatch === 0, "双向关联不一致=" + mismatch);

    // 状态分布
    const statusAgg = await ordersColl.aggregate([{ $group: { _id: "$current_status", n: { $sum: 1 } } }]).toArray();
    const statusMap = Object.fromEntries(statusAgg.map((x) => [x._id, x.n]));
    for (const s of STATUSES) assert(statusMap[s] === 1000, "状态 " + s + " 计数=" + statusMap[s]);
    assert(statusAgg.length === 5, "状态种类数=" + statusAgg.length);

    // tracking 长度范围
    const tl = await ordersColl.aggregate([
      { $project: { n: { $size: "$tracking" } } },
      { $group: { _id: null, min: { $min: "$n" }, max: { $max: "$n" }, total: { $sum: "$n" } } }
    ]).toArray();
    assert(tl[0].min === 1 && tl[0].max === 5, "tracking 长度范围 " + tl[0].min + "~" + tl[0].max);

    // created_at 范围
    const cr = await ordersColl.aggregate([
      { $group: { _id: null, min: { $min: "$created_at" }, max: { $max: "$created_at" } } }
    ]).toArray();
    assert(cr[0].min.getTime() >= T0, "created_at 早于 2026-11-01");
    assert(cr[0].max.getTime() <= T1, "created_at 晚于 2026-11-17");

    // 索引一致性
    const oi = await ordersColl.indexes();
    const bi = await bagsColl.indexes();
    const oMap = Object.fromEntries(oi.map((i) => [i.name, i.key]));
    const bMap = Object.fromEntries(bi.map((i) => [i.name, i.key]));
    for (const [name, key] of Object.entries(EXPECTED_ORDERS_INDEXES)) {
      assert(JSON.stringify(oMap[name]) === JSON.stringify(key), "orders 索引 " + name + " 不符: " + JSON.stringify(oMap[name]));
    }
    for (const [name, key] of Object.entries(EXPECTED_BAGS_INDEXES)) {
      assert(JSON.stringify(bMap[name]) === JSON.stringify(key), "bags 索引 " + name + " 不符");
    }
    assert(oi.length === 6, "orders 索引数=" + oi.length);
    assert(bi.length === 2, "bags 索引数=" + bi.length);

    // --- 补充断言：索引 unique 属性（与 data/init/02-create-indexes.js 对齐）---
    const oUnique = Object.fromEntries(oi.map((i) => [i.name, !!i.unique]));
    const bUnique = Object.fromEntries(bi.map((i) => [i.name, !!i.unique]));
    const EXPECTED_ORDERS_UNIQUE = {
      _id_: false,
      idx_order_no: true,
      idx_status_created: false,
      idx_node: false,
      idx_created: false,
      idx_order_bag: false
    };
    const EXPECTED_BAGS_UNIQUE = { _id_: false, idx_bag_no: true };
    for (const [name, exp] of Object.entries(EXPECTED_ORDERS_UNIQUE)) {
      assert(oUnique[name] === exp, "orders 索引 " + name + " unique=" + oUnique[name] + "，期望 " + exp);
    }
    for (const [name, exp] of Object.entries(EXPECTED_BAGS_UNIQUE)) {
      assert(bUnique[name] === exp, "bags 索引 " + name + " unique=" + bUnique[name] + "，期望 " + exp);
    }

    // --- 补充断言：bags 五种状态各 40 ---
    const bagStatusAgg = await bagsColl.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]).toArray();
    const bagStatusMap = Object.fromEntries(bagStatusAgg.map((x) => [x._id, x.n]));
    for (const s of BAG_STATUSES) assert(bagStatusMap[s] === 40, "袋状态 " + s + " 计数=" + bagStatusMap[s]);
    assert(bagStatusAgg.length === 5, "袋状态种类数=" + bagStatusAgg.length);

    // --- 补充断言：bags.dest_node 三网点按轮转分布（67/67/66）---
    const destAgg = await bagsColl.aggregate([{ $group: { _id: "$dest_node", n: { $sum: 1 } } }]).toArray();
    const destMap = Object.fromEntries(destAgg.map((x) => [x._id, x.n]));
    assert(destAgg.length === DEST_NODES.length, "袋目的网点种类数=" + destAgg.length);
    const expectedDestCounts = DEST_NODES.map((_, k) => Math.floor((N_BAGS - 1 - k) / 3) + 1);
    DEST_NODES.forEach((node, k) => {
      assert(destMap[node] === expectedDestCounts[k], "网点 " + node + " 计数=" + destMap[node] + "，期望 " + expectedDestCounts[k]);
    });

    // --- 补充断言：created_at 必须是等距构造（逐单对比理论时间点，容差 1ms）---
    const createdDocs = await ordersColl
      .find({}, { projection: { _id: 0, order_no: 1, created_at: 1 } })
      .sort({ order_no: 1 })
      .toArray();
    let maxDeviation = 0;
    createdDocs.forEach((doc, idx) => {
      const expected = T0 + Math.round(((T1 - T0) * idx) / (N_ORDERS - 1));
      maxDeviation = Math.max(maxDeviation, Math.abs(doc.created_at.getTime() - expected));
    });
    assert(maxDeviation <= 1, "created_at 等距偏差=" + maxDeviation + "ms");

    const summary = {
      db: db.databaseName,
      orders: nOrders, bags: nBags,
      withBag, nullBag, bagRefs: refs, mismatch,
      statusMap, tracking: tl[0],
      createdAt: { min: cr[0].min, max: cr[0].max },
      ordersIndexes: oi.map((i) => ({ name: i.name, key: i.key, unique: !!i.unique })),
      bagsIndexes: bi.map((i) => ({ name: i.name, key: i.key, unique: !!i.unique })),
      verdict: "PASS"
    };
    console.log("[gen] 校验结果: " + JSON.stringify(summary));
    console.log("[gen] ALL ASSERTIONS PASSED");
  } finally {
    await client.close();
  }
}

main().catch((e) => { console.error("[gen] FAILED: " + e.message); process.exit(1); });