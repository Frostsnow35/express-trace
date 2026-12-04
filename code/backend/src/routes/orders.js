// 订单路由（业务实现见 issue #4/#5/#6）
import { Router } from "express";
import * as ctrl from "../controllers/orderController.js";

const router = Router();

router.post("/", ctrl.createOrder); // 3.1 创建订单（issue #4）
router.get("/", ctrl.listOrders); // 3.2 组合筛选订单（issue #5）
router.get("/:orderNo", ctrl.getOrder); // 3.3 订单详情（issue #5）
router.post("/:orderNo/tracking", ctrl.appendTracking); // 3.4 追加轨迹（issue #6）

export default router;
