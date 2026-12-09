// issue #5 HTTP 层验收：真实 Express 路由/控制器 + 内存模型替身，覆盖 T6/T7 与 40001/40401
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import { Order } from "../src/models/order.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";
import ordersRouter from "../src/routes/orders.js";

let server;
let base;
const originals = {};
const party = { name: "张三", phone: "13800000000", address: "测试地址" };

function makeOrder(overrides = {}) {
  return {
    order_no: "ET20261117000001",
    current_status: "IN_TRANSIT",
    current_node: "武汉中转场",
    bag_no: null,
    created_at: new Date("2026-11-17T10:00:00+08:00"),
    tracking: [
      { time: new Date("2026-11-17T09:00:00Z"), node: "武汉中转场", action: "到达", status: "IN_TRANSIT" },
      { time: new Date("2026-11-17T01:00:00Z"), node: "深圳网点", action: "揽收", status: "PICKED_UP" }
    ],
    sender: party, receiver: party,
    package: { weight_kg: 1, quantity: 1, category: "文件", remark: "" },
    updated_at: new Date("2026-11-17T10:00:00+08:00"),
    ...overrides
  };
}

const rows = [
  makeOrder(),
  makeOrder({
    order_no: "ET20261117000002",
    current_status: "CREATED",
    current_node: "深圳网点",
    created_at: new Date("2026-11-16T10:00:00+08:00"),
    tracking: []
  })
];

before(async () => {
  originals.find = Order.find;
  originals.findOne = Order.findOne;
  originals.countDocuments = Order.countDocuments;
  originals.create = Order.create;

  Order.find = (filter) => ({
    _skip: 0,
    _limit: Infinity,
    sort() { return this; },
    skip(n) { this._skip = n; return this; },
    limit(n) { this._limit = n; return this; },
    lean: async function () { return rows.filter((row) => {
      if (filter.current_status && row.current_status !== filter.current_status) return false;
      if (filter.current_node && row.current_node !== filter.current_node) return false;
      if (filter.order_no?.$regex) {
        const prefix = filter.order_no.$regex.replace("^", "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (!new RegExp(`^${prefix}`).test(row.order_no)) return false;
      }
      if (filter.created_at) {
        const t = row.created_at.getTime();
        if (filter.created_at.$gte && t < filter.created_at.$gte.getTime()) return false;
        if (filter.created_at.$lte && t > filter.created_at.$lte.getTime()) return false;
      }
      return true;
    }).slice(this._skip, this._skip + this._limit); }
  });
  Order.countDocuments = async (filter) => {
    const q = Order.find(filter);
    return (await q.lean()).length;
  };
  Order.findOne = (filter) => ({
    lean: async () => rows.find((row) => row.order_no === filter.order_no) ?? null
  });

  const app = express();
  app.use(express.json());
  app.use("/api/v1/orders", ordersRouter);
  app.use(errorHandler);
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  Object.assign(Order, originals);
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function get(path) {
  const res = await fetch(`${base}${path}`);
  return { status: res.status, body: await res.json() };
}

test("T7 状态+时间范围+网点组合筛选：只返回命中项、分页结构正确、tracking 仅最新 1 条", async () => {
  const r = await get("/orders?status=IN_TRANSIT&node=" + encodeURIComponent("武汉中转场") +
    "&start=2026-11-01&end=2026-11-30&order_no=ET20261117&page=1&pageSize=10");
  assert.equal(r.status, 200);
  assert.equal(r.body.code, 0);
  assert.equal(r.body.data.total, 1);
  assert.deepEqual([r.body.data.page, r.body.data.pageSize], [1, 10]);
  assert.equal(r.body.data.items.length, 1);
  assert.equal(r.body.data.items[0].order_no, "ET20261117000001");
  assert.equal(r.body.data.items[0].tracking.length, 1);
  assert.equal(r.body.data.items[0].tracking[0].action, "到达");
});

test("分页 pageSize 限制返回条数", async () => {
  const r = await get("/orders?page=1&pageSize=1");
  assert.equal(r.status, 200);
  assert.equal(r.body.data.items.length, 1);
  assert.equal(r.body.data.total, 2);
});

test("status 非法枚举 → 400/40001", async () => {
  const r = await get("/orders?status=BOGUS");
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 40001);
  assert.equal(r.body.data, null);
});

test("T6 单号查详情：全部轨迹按 time 升序完整返回", async () => {
  const r = await get("/orders/ET20261117000001");
  assert.equal(r.status, 200);
  assert.equal(r.body.data.order_no, "ET20261117000001");
  assert.deepEqual(r.body.data.tracking.map((t) => t.action), ["揽收", "到达"]);
});

test("详情不存在 → 404/40401", async () => {
  const r = await get("/orders/ETNOTEXIST");
  assert.equal(r.status, 404);
  assert.equal(r.body.code, 40401);
});
