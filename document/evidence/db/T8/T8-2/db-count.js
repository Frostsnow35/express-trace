var d = db.getSiblingDB("express_trace");
var statuses = ["CREATED","PICKED_UP","IN_TRANSIT","OUT_FOR_DELIVERY","DELIVERED"];
var out = {}; var total = 0;
statuses.forEach(function (s) { var n = d.orders.countDocuments({ current_status: s }); out[s] = n; total += n; });
out.__sum = total;
out.__all = d.orders.countDocuments({});
print(JSON.stringify(out));