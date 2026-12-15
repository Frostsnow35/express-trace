# c2-weight-zero

- HTTP 状态：400
- 响应体：
```json
{"code":40001,"message":"package.weight_kg 必须为大于 0 的数字","data":null}
```
- 结论：weight_kg=0 → code=40001, message=package.weight_kg 必须为大于 0 的数字
