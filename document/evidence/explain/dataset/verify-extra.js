var d = db.getSiblingDB("express_trace_explain");
var out = {};
out.bagStatus = d.bags.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }, { $sort: { _id: 1 } }]).toArray();
out.bagDest = d.bags.aggregate([{ $group: { _id: "$dest_node", n: { $sum: 1 } } }, { $sort: { _id: 1 } }]).toArray();
var T0 = Date.UTC(2026, 10, 1), T1 = Date.UTC(2026, 10, 17);
var i = 0, maxDev = 0;
d.orders.find({}, { _id: 0, order_no: 1, created_at: 1 }).sort({ order_no: 1 }).forEach(function (o) {
  var exp = T0 + Math.round((T1 - T0) * i / 4999);
  maxDev = Math.max(maxDev, Math.abs(o.created_at.getTime() - exp));
  i++;
});
out.createdAtCheck = { count: i, maxDeviationMs: maxDev };
print(JSON.stringify(out, null, 1));