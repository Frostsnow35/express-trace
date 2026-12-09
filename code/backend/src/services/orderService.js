// 订单业务服务：创建（FR-01）/ 组合筛选列表（FR-04）/ 详情全轨迹（FR-03）
import { Order, ORDER_STATUS } from "../models/order.js";
import { nextSerial } from "../models/counter.js";
import { ApiError, ERROR_CODES } from "../core/errors.js";

// 订单刚创建、尚无首条轨迹时 current_node 的占位值（issue #4，需与前端 #9 对齐）
export const INITIAL_NODE = "待揽收";

const PARTY_FIELDS = ["name", "phone", "address"];

function isBlank(v) {
  return typeof v !== "string" || !v.trim();
}

function requireParty(body, key) {
  const party = body?.[key];
  if (!party || typeof party !== "object") {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, `${key} 必填`);
  }
  const out = {};
  for (const f of PARTY_FIELDS) {
    if (isBlank(party[f])) throw new ApiError(ERROR_CODES.PARAM_INVALID, `${key}.${f} 必填`);
    out[f] = party[f].trim();
  }
  return out;
}

function requirePackage(body) {
  const pkg = body?.package;
  if (!pkg || typeof pkg !== "object") {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "package 必填");
  }
  if (typeof pkg.weight_kg !== "number" || !Number.isFinite(pkg.weight_kg) || pkg.weight_kg <= 0) {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "package.weight_kg 必须为大于 0 的数字");
  }
  if (!Number.isInteger(pkg.quantity) || pkg.quantity < 1) {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "package.quantity 必须为正整数");
  }
  if (isBlank(pkg.category)) throw new ApiError(ERROR_CODES.PARAM_INVALID, "package.category 必填");
  if (pkg.remark != null && typeof pkg.remark !== "string") {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "package.remark 必须为字符串");
  }
  return {
    weight_kg: pkg.weight_kg,
    quantity: pkg.quantity,
    category: pkg.category.trim(),
    remark: pkg.remark ?? ""
  };
}

/** 订单摘要（03 §3.2）：完整字段但 tracking 仅留最新 1 条，减小列表载荷 */
function toSummary(order) {
  const tracking = order.tracking ?? [];
  const latest = tracking.reduce(
    (max, item) => (!max || new Date(item.time) > new Date(max.time) ? item : max),
    null
  );
  return { ...order, tracking: latest ? [latest] : [] };
}

/**
 * 组合筛选订单列表（FR-04 / 03 §3.2）：status/node/start/end/order_no/bag_no 均可选且 AND 组合。
 * created_at 倒序、分页；命中 02 §7 索引 idx_status_created / idx_node / idx_created / idx_order_no。
 */
export async function listOrders(query = {}) {
  const filter = {};

  if (query.status != null && query.status !== "") {
    if (!ORDER_STATUS.includes(query.status)) {
      throw new ApiError(ERROR_CODES.PARAM_INVALID, `status 非法枚举值：${query.status}`);
    }
    filter.current_status = query.status;
  }
  const node = normalized(query.node);
  const bagNo = normalized(query.bag_no);
  const orderNo = normalized(query.order_no);
  if (node != null && node !== "") filter.current_node = node;
  if (bagNo != null && bagNo !== "") filter.bag_no = bagNo;
  if (orderNo != null && orderNo !== "") {
    // 单号前缀模糊；^ 锚定前缀使 idx_order_no 可用于范围扫描
    filter.order_no = { $regex: `^${escapeRegExp(orderNo)}` };
  }

  const start = parseDate(query.start, "start");
  const end = parseDate(query.end, "end");
  if (start || end) {
    filter.created_at = {};
    if (start) filter.created_at.$gte = start;
    if (end) filter.created_at.$lte = end;
  }

  const p = Math.max(1, Number(query.page) || 1);
  const ps = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

  const [rows, total] = await Promise.all([
    Order.find(filter).sort({ created_at: -1, _id: -1 }).skip((p - 1) * ps).limit(ps).lean(),
    Order.countDocuments(filter)
  ]);
  return { items: rows.map(toSummary), total, page: p, pageSize: ps };
}

/** 订单详情（FR-03 / 03 §3.3）：order_no 唯一索引等值查询，tracking 按 time 升序全量 */
export async function getOrder(orderNo) {
  if (!orderNo || typeof orderNo !== "string" || !orderNo.trim()) {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "orderNo 必填");
  }
  const order = await Order.findOne({ order_no: orderNo.trim() }).lean();
  if (!order) throw new ApiError(ERROR_CODES.ORDER_NOT_FOUND);
  return {
    ...order,
    tracking: [...(order.tracking ?? [])].sort((a, b) => new Date(a.time) - new Date(b.time))
  };
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalized(value) {
  return typeof value === "string" ? value.trim() : value;
}

// start/end 接受 ISO 日期时间或 yyyy-MM-dd。纯日期按本地时间桥接为当天 00:00:00.000 /
// 23:59:59.999，避免 `new Date("yyyy-MM-dd")` 走 UTC 零点而 end 走本地时间造成的 8 小时缺口；
// 同时用本地 getter 反查年月日，拦住 2026-02-31 这类被 Date 静默顺延的非法日历日期。
function parseDate(value, name) {
  if (value == null || (typeof value === "string" && value.trim() === "")) return null;
  const s = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = new Date(match
    ? `${s}T${name === "end" ? "23:59:59.999" : "00:00:00.000"}`
    : s);
  const overflowed =
    match &&
    (d.getFullYear() !== Number(match[1]) ||
      d.getMonth() + 1 !== Number(match[2]) ||
      d.getDate() !== Number(match[3]));
  if (Number.isNaN(d.getTime()) || overflowed) {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, `${name} 日期不合法`);
  }
  return d;
}

/** 创建订单（FR-01）：单号 ET + yyyyMMdd + 6 位序列（BR-03），初始状态 CREATED */
export async function createOrder(body) {
  // 只取白名单字段，防止调用方越权写 order_no / current_status / bag_no 等
  const sender = requireParty(body, "sender");
  const receiver = requireParty(body, "receiver");
  const pkg = requirePackage(body);

  const order_no = await nextSerial("ET", 6);
  const now = new Date();
  return Order.create({
    order_no,
    sender,
    receiver,
    package: pkg,
    current_status: "CREATED",
    current_node: INITIAL_NODE,
    bag_no: null,
    tracking: [],
    created_at: now,
    updated_at: now
  });
}
