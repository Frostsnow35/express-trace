// 订单接口封装（document/03 §3.1~3.4）
import http from "./http.js";

export const ordersApi = {
  create: (payload) => http.post("/orders", payload),
  list: (params) => http.get("/orders", { params }),
  get: (orderNo) => http.get(`/orders/${encodeURIComponent(orderNo)}`),
  appendTracking: (orderNo, payload) =>
    http.post(`/orders/${encodeURIComponent(orderNo)}/tracking`, payload)
};

export const statsApi = {
  statusCount: () => http.get("/stats/status-count")
};

export const trackApi = {
  get: (orderNo) => http.get(`/track/${encodeURIComponent(orderNo)}`)
};
