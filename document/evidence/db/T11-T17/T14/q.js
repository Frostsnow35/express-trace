var d = db.getSiblingDB("express_trace");
var bags = (process.env.QBAGS || "").split(",").filter(Boolean);
var ord = process.env.QORD;
var out = { bags: {}, order: null };
bags.forEach(function (b) { out.bags[b] = d.bags.findOne({ bag_no: b }, { _id: 0, bag_no: 1, status: 1, order_nos: 1, scans: 1, updated_at: 1 }); });
out.order = d.orders.findOne({ order_no: ord }, { _id: 0, order_no: 1, bag_no: 1, current_status: 1, updated_at: 1, tracking: 1 });
print(JSON.stringify(out, null, 1));