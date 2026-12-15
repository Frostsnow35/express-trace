# orderA

- HTTP 状态：201
- 响应体：
```json
{"code":0,"message":"ok","data":{"order_no":"ET20261211000001","sender":{"name":"测试发件人","phone":"13800000001","address":"广东省深圳市南山区科技园路1号"},"receiver":{"name":"收件人甲","phone":"13900000002","address":"北京市海淀区中关村大街2号"},"package":{"weight_kg":2.5,"quantity":1,"category":"日用品","remark":"D1-2 订单A"},"current_status":"CREATED","current_node":"待揽收","bag_no":null,"tracking":[],"created_at":"2026-12-10T16:14:41.078Z","updated_at":"2026-12-10T16:14:41.078Z","_id":"6b1acff10724bfea0a27fbbd"}}
```
- 结论：创建成功，order_no=ET20261211000001
