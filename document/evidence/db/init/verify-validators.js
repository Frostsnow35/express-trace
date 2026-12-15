// 只读：核对 orders / bags 的 JSON Schema 校验规则是否与 01 脚本一致
var d = db.getSiblingDB("express_trace");
var O = d.getCollectionInfos({ name: "orders" })[0].options;
var B = d.getCollectionInfos({ name: "bags" })[0].options;
var oj = O.validator["$jsonSchema"];
var bj = B.validator["$jsonSchema"];
print(JSON.stringify({
  orders: {
    validationLevel: O.validationLevel,
    validationAction: O.validationAction,
    required: oj.required,
    statusEnum: oj.properties.current_status.enum,
    orderNoPattern: oj.properties.order_no.pattern,
    bagNoPattern: oj.properties.bag_no.pattern,
    trackingRequired: oj.properties.tracking.items.required
  },
  bags: {
    validationLevel: B.validationLevel,
    validationAction: B.validationAction,
    required: bj.required,
    statusEnum: bj.properties.status.enum,
    bagNoPattern: bj.properties.bag_no.pattern,
    scanTypeEnum: bj.properties.scans.items.properties.type.enum
  }
}, null, 1));
