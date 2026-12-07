// issue #6 HTTP 验收：真实 Express 路由/控制器 + 内存模型替身，覆盖 T3/T4/T5 与错误码映射
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import { Order } from "../src/models/order.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";
import ordersRouter from "../src/routes/orders.js";

let server;
let base;
const originals = {};
const T = (s) => new Date(s);

function makeOrder(overrides = {}) {
  return {
    order_no: "ET20261117000003",
    current_status: "IN_TRANSIT",
    current_node: "武汉中转场",
    tracking: [
      { time: T("2026-11-17T14:00:00Z"), node: "武汉洪山营业点", action: "揽收", status: "PICKED_UP" },
      { time: T("2026-11-18T02:30:00Z"), node: "武汉中转场", action: "到达", status: "IN_TRANSIT" }
    ],
    created_at: T("2026-11-17T13:30:00Z"),
    updated_at: T("2026-11-18T02:30:00Z"),
    ...overrides
  };
}

let current;
function resetTracking() { current = makeOrder(); }

before(async () => {
  originals.findOne = Order.findOne;
  originals.updateOne = Order.updateOne;
  resetTracking();

  Order.findOne = () => ({ lean: async () => current });
  Order.updateOne = async (filter, update) => {
    current = makeOrder({
      ...current,
      current_status: update.$set.current_status,
      current_node: update.$set.current_node,
      updated_at: update.$set.updated_at,
      tracking: [...current.tracking, update.$push.tracking]
    });
  };

  const app = express();
  app.use(express.json());
  app.use("/api/v1/orders", ordersRouter);
  app.use(errorHandler);
  await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  Object.assign(Order, originals);
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function post(path, payload) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  return { status: res.status, body: await res.json() };
}

const body = {
  time: "2026-11-18T12:00:00+08:00",
  node: "长沙中转场",
  action: "快件到达长沙中转场",
  status: "IN_TRANSIT"
};

test("T3 追加轨迹返回 200，tracking +1，状态/网点同步", async () => {
  resetTracking();
  const r = await post("/orders/ET20261117000003/tracking", body);
  assert.equal(r.status, 200);
  assert.equal(r.body.code, 0);
  assert.equal(r.body.data.tracking.length, 3);
  assert.equal(r.body.data.current_node, "长沙中转场");
  assert.equal(r.body.data.current_status, "IN_TRANSIT");
});

test("T4 DELIVERED 订单追加 → 409/40901", async () => {
  current = makeOrder({ current_status: "DELIVERED" });
  const r = await post("/orders/ET20261117000003/tracking", body);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 40901);
});

test("T5 time 早于最后轨迹 → 400/40002", async () => {
  resetTracking();
  const r = await post("/orders/ET20261117000003/tracking", { ...body, time: "2026-11-17T20:00:00+08:00" });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 40002);
});

test("非法状态跳变 → 409/40901", async () => {
  current = makeOrder({ current_status: "CREATED", tracking: [] });
  const r = await post("/orders/ET20261117000003/tracking", { ...body, status: "DELIVERED" });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 40901);
});

test("订单不存在 → 404/40401", async () => {
  current = null;
  const r = await post("/orders/ETNOTEXIST/tracking", body);
  assert.equal(r.status, 404);
  assert.equal(r.body.code, 40401);
});

test("校验 chain 顺序：已签收订单即使 time 更早也返回 40901 而非 40002", async () => {
  current = makeOrder({ current_status: "DELIVERED" });
  const r = await post("/orders/ET20261117000003/tracking", { ...body, time: "2026-01-01T00:00:00Z" });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 40901);
});
