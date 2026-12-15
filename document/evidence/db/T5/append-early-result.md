# append-early

- HTTP 状态：400
- 响应体：
```json
{"code":40002,"message":"轨迹时间早于最后一条","data":null}
```
- 结论：时间倒挂被拒，code=40002
