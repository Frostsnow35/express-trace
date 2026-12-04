// 轨迹追加业务服务（FR-02 / FR-07 / BR-01/02/05，document/03 §3.4）
// 校验链顺序：订单存在 → 状态机 → 时序 → 原子更新；controller 只做参数解析与响应。
import { Order, ORDER_STATUS } from "../models/order.js";
import { ApiError, ERROR_CODES } from "../core/errors.js";

// BR-01 状态机（02 §4.1）：仅允许前进或 IN_TRANSIT 同级重复；DELIVERED 为终态。
const NEXT_STATUS = {
  CREATED: ["PICKED_UP"],
  PICKED_UP: ["IN_TRANSIT"],
  IN_TRANSIT: ["IN_TRANSIT", "OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: []
};

/**
 * 追加一条物流轨迹（document/03 §3.4）。
 * @param {string} orderNo 订单编号
 * @param {{time: string|Date, node: string, action: string, status: string}} body 轨迹内容
 */
export async function appendTracking(orderNo, body = {}) {
  // ① 订单存在（40401）
  const order = await Order.findOne({ order_no: orderNo }).lean();
  if (!order) throw new ApiError(ERROR_CODES.ORDER_NOT_FOUND);
  if (order.current_status === "DELIVERED") {
    throw new ApiError(ERROR_CODES.ORDER_STATUS_ILLEGAL, "已签收订单为终态，禁止追加轨迹");
  }

  // ② 参数与状态机校验（40001 参数 / 40901 状态流转非法）
  const { time, node, action, status } = body;
  if (!ORDER_STATUS.includes(status)) {
    throw new ApiError(ERROR_CODES.ORDER_STATUS_ILLEGAL, `status 非法枚举值：${status}`);
  }
  if (!NEXT_STATUS[order.current_status].includes(status)) {
    throw new ApiError(
      ERROR_CODES.ORDER_STATUS_ILLEGAL,
      `状态流转非法：${order.current_status} → ${status}`
    );
  }
  if (typeof node !== "string" || !node.trim()) {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "node 必填");
  }
  if (typeof action !== "string" || !action.trim()) {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "action 必填");
  }
  const trackTime = new Date(time);
  if (Number.isNaN(trackTime.getTime())) {
    throw new ApiError(ERROR_CODES.PARAM_INVALID, "time 不合法");
  }

  // ③ 时序校验（BR-02）：不早于最后一条轨迹时间
  const tracking = order.tracking ?? [];
  const last = tracking[tracking.length - 1];
  if (last && trackTime.getTime() < new Date(last.time).getTime()) {
    throw new ApiError(ERROR_CODES.TRACK_TIME_EARLY, "轨迹时间早于最后一条");
  }

  // ④ 原子更新（BR-05）：单次 updateOne 完成 $push + $set
  await Order.updateOne(
    { order_no: orderNo },
    {
      $push: {
        tracking: {
          time: trackTime,
          node: node.trim(),
          action: action.trim(),
          status
        }
      },
      $set: {
        current_status: status,
        current_node: node.trim(),
        updated_at: trackTime
      }
    }
  );

  const updated = await Order.findOne({ order_no: orderNo }).lean();
  return {
    ...updated,
    tracking: [...(updated.tracking ?? [])].sort((a, b) => new Date(a.time) - new Date(b.time))
  };
}
