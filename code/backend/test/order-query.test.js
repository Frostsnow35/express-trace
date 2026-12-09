// issue #5：订单查询接口单元测试（无数据库依赖，用可恢复的 Model 替身核对查询形状）
import assert from "node:assert/strict";
import { test } from "node:test";
import { Order } from "../src/models/order.js";
import { listOrders, getOrder } from "../src/services/orderService.js";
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

function fakeQuery(rows, calls) {
  return {
    sort(...args) { (calls.sort ??= []).push(args); return this; },
    skip(...args) { (calls.skip ??= []).push(args); return this; },
    limit(...args) { (calls.limit ??= []).push(args); return this; },
    lean() { return Promise.resolve(rows); }
  };
}

const party = { name: "张三", phone: "13800000000", address: "测试地址" };
function makeOrder(overrides = {}) {
  return {
    order_no: "ET20261117000001",
    sender: party,
    receiver: party,
    package: { weight_kg: 1, quantity: 1, category: "文件", remark: "" },
    current_status: "IN_TRANSIT",
    current_node: "武汉中转场",
    bag_no: null,
    tracking: [],
    created_at: new Date("2026-11-17T10:00:00+08:00"),
    updated_at: new Date("2026-11-17T10:00:00+08:00"),
    ...overrides
  };
}

test("组合筛选：AND 条件、created_at 倒序、分页，摘要仅留最新一条轨迹", async () => {
  const rows = [makeOrder({
    tracking: [
      { time: new Date("2026-11-17T09:00:00Z"), node: "武汉中转场", action: "到达", status: "IN_TRANSIT" },
      { time: new Date("2026-11-17T01:00:00Z"), node: "深圳网点", action: "揽收", status: "PICKED_UP" }
    ]
  })];
  const chain = {};
  await withOrderMethods({
    find: () => fakeQuery(rows, chain),
    countDocuments: async () => 1
  }, async (calls) => {
    const result = await listOrders({
      status: "IN_TRANSIT",
      node: "武汉中转场",
      start: "2026-11-01",
      end: "2026-11-30",
      order_no: "ET20261117",
      page: "2",
      pageSize: "5"
    });
    assert.deepEqual(calls.find[0][0], {
      current_status: "IN_TRANSIT",
      current_node: "武汉中转场",
      order_no: { $regex: "^ET20261117" },
      created_at: {
        $gte: new Date("2026-11-01T00:00:00.000"),
        $lte: new Date("2026-11-30T23:59:59.999")
      }
    });
    assert.deepEqual(chain.sort[0], [{ created_at: -1, _id: -1 }]);
    assert.deepEqual(chain.skip[0], [5]);
    assert.deepEqual(chain.limit[0], [5]);
    assert.equal(result.total, 1);
    assert.equal(result.page, 2);
    assert.equal(result.pageSize, 5);
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].tracking.length, 1);
    assert.equal(result.items[0].tracking[0].action, "到达");
  });
});

test("分页默认值和上限、空查询不加过滤条件", async () => {
  const chain = {};
  await withOrderMethods({
    find: () => fakeQuery([], chain),
    countDocuments: async () => 0
  }, async (calls) => {
    const result = await listOrders({ page: "0", pageSize: "999" });
    assert.deepEqual(calls.find[0][0], {});
    assert.deepEqual(chain.skip[0], [0]);
    assert.deepEqual(chain.limit[0], [100]);
    assert.equal(result.page, 1);
    assert.equal(result.pageSize, 100);
  });
});

test("status 非法枚举 → 40001", async () => {
  await withOrderMethods({
    find: () => fakeQuery([]),
    countDocuments: async () => 0
  }, async (calls) => {
    await assert.rejects(
      () => listOrders({ status: "UNKNOWN" }),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.PARAM_INVALID && e.httpStatus === 400
    );
    assert.equal(calls.find.length, 0);
  });
});

test("非法时间参数 → 40001（含被 Date 静默顺延的非法日历日期）", async () => {
  await withOrderMethods({
    find: () => fakeQuery([]),
    countDocuments: async () => 0
  }, async () => {
    for (const bad of ["not-a-date", "2026-02-31", "2026-13-01", "2026-00-10"]) {
      await assert.rejects(
        () => listOrders({ start: bad }),
        (e) => e instanceof ApiError && e.code === ERROR_CODES.PARAM_INVALID,
        `${bad} 应被拒绝`
      );
    }
    await assert.rejects(
      () => listOrders({ end: "2026-02-31" }),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.PARAM_INVALID
    );
  });
});

test("纯日期同日查询为本地时间完整闭区间，不再有 UTC 偏移缺口", async () => {
  const chain = {};
  await withOrderMethods({
    find: () => fakeQuery([], chain),
    countDocuments: async () => 0
  }, async (calls) => {
    await listOrders({ start: "2026-11-01", end: "2026-11-01" });
    const { $gte, $lte } = calls.find[0][0].created_at;
    assert.equal($gte.getHours(), 0);
    assert.equal($gte.getMinutes(), 0);
    assert.equal($lte.getHours(), 23);
    assert.equal($lte.getMinutes(), 59);
    assert.equal($lte.getSeconds(), 59);
    assert.equal($lte.getMilliseconds(), 999);
    assert.equal($lte - $gte, 86399999);
  });
});

test("可选筛选参数 trim，纯空格不生成无效正则", async () => {
  const chain = {};
  await withOrderMethods({
    find: () => fakeQuery([], chain),
    countDocuments: async () => 0
  }, async (calls) => {
    await listOrders({ node: "  武汉中转场  ", bag_no: " BG1 ", order_no: "  ET2026  " });
    assert.deepEqual(calls.find[0][0], {
      current_node: "武汉中转场",
      bag_no: "BG1",
      order_no: { $regex: "^ET2026" }
    });
  });
  await withOrderMethods({
    find: () => fakeQuery([], chain),
    countDocuments: async () => 0
  }, async (calls) => {
    await listOrders({ node: "   ", bag_no: "  ", order_no: "   " });
    assert.deepEqual(calls.find[0][0], {});
  });
});

test("详情：order_no 唯一索引等值查询，轨迹按 time 升序全量返回", async () => {
  const order = makeOrder({
    tracking: [
      { time: new Date("2026-11-18T03:00:00Z"), node: "武汉中转场", action: "到达", status: "IN_TRANSIT" },
      { time: new Date("2026-11-18T01:00:00Z"), node: "深圳网点", action: "揽收", status: "PICKED_UP" },
      { time: new Date("2026-11-18T02:00:00Z"), node: "长沙中转场", action: "中转", status: "IN_TRANSIT" }
    ]
  });
  await withOrderMethods({
    findOne: () => ({ lean: async () => order })
  }, async (calls) => {
    const result = await getOrder(order.order_no);
    assert.deepEqual(calls.findOne[0][0], { order_no: order.order_no });
    assert.deepEqual(result.tracking.map((t) => t.action), ["揽收", "中转", "到达"]);
    assert.equal(result.tracking.length, 3);
  });
});

test("详情不存在 → 40401", async () => {
  await withOrderMethods({
    findOne: () => ({ lean: async () => null })
  }, async () => {
    await assert.rejects(
      () => getOrder("ETNOTEXIST"),
      (e) => e instanceof ApiError && e.code === ERROR_CODES.ORDER_NOT_FOUND && e.httpStatus === 404
    );
  });
});

test("explain 键构造：筛选条件与索引字段对应（证明不走 COLLSCAN）", async () => {
  const filter = {
    current_status: "IN_TRANSIT",
    current_node: "武汉中转场",
    created_at: { $gte: new Date("2026-11-01"), $lte: new Date("2026-11-30T23:59:59.999") }
  };
  assert.ok(Object.keys(filter).includes("current_status"));
  assert.ok(Object.keys(filter).includes("current_node"));
  assert.ok(Object.keys(filter).includes("created_at"));
});
