# append-legal

- HTTP 状态：200
- 响应体：
```json
{"code":0,"message":"ok","data":{"_id":"6b1acff10724bfea0a27fbc0","order_no":"ET20261211000002","sender":{"name":"测试发件人","phone":"13800000001","address":"广东省深圳市南山区科技园路1号"},"receiver":{"name":"收件人乙","phone":"13900000003","address":"上海市浦东新区世纪大道100号"},"package":{"weight_kg":1.2,"quantity":2,"category":"文件","remark":"D1-2 订单B"},"current_status":"PICKED_UP","current_node":"广州天河营业点","bag_no":null,"tracking":[{"time":"2026-12-11T04:00:00.000Z","node":"广州天河营业点","action":"合法揽收（T5 基线）","status":"PICKED_UP"}],"created_at":"2026-12-10T16:14:41.149Z","updated_at":"2026-12-11T04:00:00.000Z"}}
```
- 结论：合法追加成功，tracking=1
