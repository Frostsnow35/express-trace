# append

- HTTP 状态：200
- 响应体：
```json
{"code":0,"message":"ok","data":{"_id":"6b1acff10724bfea0a27fbbd","order_no":"ET20261211000001","sender":{"name":"测试发件人","phone":"13800000001","address":"广东省深圳市南山区科技园路1号"},"receiver":{"name":"收件人甲","phone":"13900000002","address":"北京市海淀区中关村大街2号"},"package":{"weight_kg":2.5,"quantity":1,"category":"日用品","remark":"D1-2 订单A"},"current_status":"PICKED_UP","current_node":"深圳南山营业点","bag_no":null,"tracking":[{"time":"2026-12-11T02:00:00.000Z","node":"深圳南山营业点","action":"已揽收（D1-2 T3）","status":"PICKED_UP"}],"created_at":"2026-12-10T16:14:41.078Z","updated_at":"2026-12-11T02:00:00.000Z"}}
```
- 结论：追加成功，tracking=1, status=PICKED_UP
