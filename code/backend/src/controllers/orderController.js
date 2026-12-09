// 订单控制器：参数解析 + 响应封装，业务校验在 service（07 §3）
import { ok } from "../core/response.js";
import * as orderService from "../services/orderService.js";
import * as trackingService from "../services/trackingService.js";

export async function createOrder(req, res, next) {
  try {
    const order = await orderService.createOrder(req.body ?? {});
    ok(res, order, 201);
  } catch (e) {
    next(e);
  }
}

export async function appendTracking(req, res, next) {
  try {
    ok(res, await trackingService.appendTracking(req.params.orderNo, req.body ?? {}));
  } catch (e) {
    next(e);
  }
}

export async function listOrders(req, res, next) {
  try {
    ok(res, await orderService.listOrders(req.query ?? {}));
  } catch (e) {
    next(e);
  }
}

export async function getOrder(req, res, next) {
  try {
    ok(res, await orderService.getOrder(req.params.orderNo));
  } catch (e) {
    next(e);
  }
}
