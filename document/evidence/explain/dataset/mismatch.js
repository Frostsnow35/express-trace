var d = db.getSiblingDB("express_trace_explain");
var map = {};
d.orders.find({bag_no:{$ne:null}},{_id:0,order_no:1,bag_no:1}).forEach(function(o){ map[o.order_no]=o.bag_no; });
var mismatch = 0, checked = 0;
d.bags.find({},{_id:0,bag_no:1,order_nos:1}).forEach(function(b){
  b.order_nos.forEach(function(on){ checked++; if(map[on]!==b.bag_no) mismatch++; });
});
print(JSON.stringify({checked:checked, mismatch:mismatch}));