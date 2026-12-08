// 02-create-indexes.js — 创建索引（幂等，可重复执行）
// 用法: mongosh mongodb://127.0.0.1:27017 data/init/02-create-indexes.js
// 索引设计依据: document/02-数据模型设计.md §4

db = db.getSiblingDB("express_trace");

// 同名索引若已按旧键建立，先删后建，保证既有实例升级后与新定义一致（脚本仍幂等）
function ensureIndex(collection, name, keys, options = {}) {
  const existing = collection.getIndexes().find((i) => i.name === name);
  if (existing && JSON.stringify(existing.key) !== JSON.stringify(keys)) {
    collection.dropIndex(name);
  }
  collection.createIndex(keys, { ...options, name });
}

ensureIndex(db.orders, "idx_order_no", { order_no: 1 }, { unique: true });
// 末尾追加 _id 与 listOrders 的 sort({created_at:-1,_id:-1}) 完全对齐，避免 SORT + COLLSCAN
ensureIndex(db.orders, "idx_status_created", { current_status: 1, created_at: -1, _id: -1 });
ensureIndex(db.orders, "idx_node", { current_node: 1 });
ensureIndex(db.orders, "idx_created", { created_at: -1, _id: -1 });
ensureIndex(db.orders, "idx_order_bag", { bag_no: 1 });                 // FR-09 写传播圈件 / 影响面反查
ensureIndex(db.bags, "idx_bag_no", { bag_no: 1 }, { unique: true });    // FR-08 袋主键

print("✔ 索引就绪：");
printjson(db.orders.getIndexes().map(i => i.name));
printjson(db.bags.getIndexes().map(i => i.name));
