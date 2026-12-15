# c5-missing-sender

- HTTP 状态：400
- 响应体：
```json
{"code":40001,"message":"sender 必填","data":null}
```
- 结论：缺整个 sender → code=40001, message=sender 必填
