// issue #6：轨迹追加服务层单元测试（Model 替身，覆盖 T3/T4/T5 与状态机/原子更新）
import assert from "node:assert/strict";
import { test } from "node:test";
import { Order } from "../src/models/order.js";
import { appendTracking } from "../src/services/trackingService.js";
import { ApiError, ERROR_CODES } from "../src/core/errors.js";

async function withOrderMethods(methods, verify) {
  const originals = {};
  const calls = {};
  for (const [name, impl] of Object.entries(methods)) {
    originals[name] = Order[name];
    calls[name] = [];
    Order[name] = (...args) => {
      calls[name].push(args);
      return impl(...args);
    };
  }
  try {
    await verify(calls);
  } finally {
    for (const [name, original] of Object.entries(originals)) Order[name] = original;
  }
}

function makeOrder(overrides = {}) {
  return {
    order_no: "ET20261117000003",
    current_status: "IN_TRANSIT",
    current_node: "武汉中转场",
    tracking: [
      { time: new Date("2026-11-17T14:00:00Z"), node: "武汉洪山营业点", action: "揽收", status: "PICKED_UP" },
      { time: new Date("2026-11-18T02:30:00Z"), node: "武汉中转场", action: "到达", status: "IN_TRANSIT" }
    ],
    created_at: new Date("2026-11-17T13:30:00Z"),
    updated_at: new Date("2026-11-18T02:30:00Z"),
    ...overrides
  };
}

function stubTracking(initial, updated = initial) {
  let current = initial;
  return {
    findOne: () => ({ lean: async () => current }),
    updateOne: async (filter, update) => {
      current = makeOrder({
        ...current,
        current_status: update.$set.current_status,
        current_node: update.$set.current_node,
        updated_at: update.$set.updated_at,
        tracking: [...current.tracking, update.$push.tracking]
      });
    },
    get current() { return current; }
  };
}

const validBody = {
  time: "2026-11-18T12:00:00+08:00",
  node: "长沙中转场",
  action: "快件到达长沙中转场",
  status: "IN_TRANSIT"
};

test("T3 追加轨迹：单次 updateOne 原子 $push + $set，状态与网点同步更新", async () => {
  const stub = stubTracking(makeOrder());
  await withOrderMethods({
    findOne: stub.findOne,
    updateOne: stub.updateOne
  }, async (calls) => {
    const result = await appendTracking("ET20261117000003", validBody);
    assert.equal(calls.updateOne.length, 1);
    assert.deepEqual(calls.updateOne[0][0], { order_no: "ET20261117000003" });
    const update = calls.updateOne[0][1];
    assert.deepEqual(update.$set, {
      current_status: "IN_TRANSIT",
      current_node: "长沙中转场",
      updated_at: new Date(validBody.time)
    });
    assert.deepEqual(update.$push.tracking, {
      time: new Date(validBody.time),
      node: "长沙中转场",
      action: "快件到达长沙中转场",
      status: "IN_TRANSIT"
    });
    assert.equal(result.tracking.length, 3);
    assert.equal(result.current_node, "长沙中转场");
    assert.equal(result.current_status, "IN_TRANSIT");
  });
});

test("追加 IN_TRANSIT → IN_TRANSIT 允许多次中转", async () => {
  const stub = stubTracking(makeOrder());
  await withOrderMethods({ findOne: stub.findOne, updateOne: stub.updateOne }, async () => {
    const result = await appendTracking("ET20261117000003", validBody);
    assert.equal(result.tracking.length, 3);
    assert.equal(result.current_status, "IN_TRANSIT");
  });
});

test("合法流转：CREATED → PICKED_UP（T3 揽收场景）", async () => {
  const stub = stubTracking(makeOrder({ current_status: "CREATED", current_node: "待揽收", tracking: [] }));
  await withOrderMethods({ findOne: stub.findOne, updateOne: stub.updateOne }, async (calls) => {
    await appendTracking("ET20261117000003", {
      time: "2026-11-17T10:00:00+08:00",
      node: "深圳南山营业点",
      action: "已揽收",
      status: "PICKED_UP"
    });
    assert.equal(calls.updateOne[0][1].$set.current_status, "PICKED_UP");
  });
});

test("T4 DELIVERED 终态追加 → 40901，不执行 updateOne", async () => {
  const stub = stubTracking(makeOrder({ current_status: "DELIVERED" }));
  await withOrderMethods({ findOne: stub.findOne, updateOne: stub.updateOne }, async (calls) => {
    await assert.rejects(
      () => appendTracking("ET20261117000003", validBody),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.ORDER_STATUS_ILLEGAL && e.httpStatus === 409
    );
    assert.equal(calls.updateOne.length, 0);
  });
});

test("非法状态跳变 CREATED → DELIVERED → 40901", async () => {
  const stub = stubTracking(makeOrder({ current_status: "CREATED", tracking: [] }));
  await withOrderMethods({ findOne: stub.findOne, updateOne: stub.updateOne }, async (calls) => {
    await assert.rejects(
      () => appendTracking("ET20261117000003", { ...validBody, status: "DELIVERED" }),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.ORDER_STATUS_ILLEGAL && e.httpStatus === 409
    );
    assert.equal(calls.updateOne.length, 0);
  });
});

test("非法状态枚举 → 40901（按 03 §3.4 约定）", async () => {
  const stub = stubTracking(makeOrder());
  await withOrderMethods({ findOne: stub.findOne, updateOne: stub.updateOne }, async (calls) => {
    await assert.rejects(
      () => appendTracking("ET20261117000003", { ...validBody, status: "BOGUS" }),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.ORDER_STATUS_ILLEGAL
    );
    assert.equal(calls.updateOne.length, 0);
  });
});

test("T5 轨迹时间早于最后一条 → 40002", async () => {
  const stub = stubTracking(makeOrder());
  await withOrderMethods({ findOne: stub.findOne, updateOne: stub.updateOne }, async (calls) => {
    await assert.rejects(
      () => appendTracking("ET20261117000003", { ...validBody, time: "2026-11-17T20:00:00+08:00" }),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.TRACK_TIME_EARLY && e.httpStatus === 400
    );
    assert.equal(calls.updateOne.length, 0);
  });
});

test("订单不存在 → 40401", async () => {
  await withOrderMethods({
    findOne: () => ({ lean: async () => null }),
    updateOne: async () => { throw new Error("不该执行"); }
  }, async (calls) => {
    await assert.rejects(
      () => appendTracking("ETNOTEXIST", validBody),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.ORDER_NOT_FOUND && e.httpStatus === 404
    );
    assert.equal(calls.updateOne.length, 0);
  });
});

test("缺 node/action/time → 40001", async () => {
  const stub = stubTracking(makeOrder());
  await withOrderMethods({ findOne: stub.findOne, updateOne: stub.updateOne }, async (calls) => {
    for (const field of ["node", "action", "time"]) {
      await assert.rejects(
        () => appendTracking("ET20261117000003", { ...validBody, [field]: undefined }),
        (e) => e instanceof ApiError && e.code === ERROR_CODES.PARAM_INVALID
      );
    }
    assert.equal(calls.updateOne.length, 0);
  });
});
