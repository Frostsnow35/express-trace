# orderB

- HTTP 状态：201
- 响应体：
```json
{"code":0,"message":"ok","data":{"order_no":"ET20261211000002","sender":{"name":"测试发件人","phone":"13800000001","address":"广东省深圳市南山区科技园路1号"},"receiver":{"name":"收件人乙","phone":"13900000003","address":"上海市浦东新区世纪大道100号"},"package":{"weight_kg":1.2,"quantity":2,"category":"文件","remark":"D1-2 订单B"},"current_status":"CREATED","current_node":"待揽收","bag_no":null,"tracking":[],"created_at":"2026-12-10T16:14:41.149Z","updated_at":"2026-12-10T16:14:41.149Z","_id":"6b1acff10724bfea0a27fbc0"}}
```
- 结论：创建成功，order_no=ET20261211000002
