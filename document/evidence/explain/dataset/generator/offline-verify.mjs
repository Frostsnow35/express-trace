// 离线镜像验证：复制生成器 buildData 的构造规则，验证新增断言逻辑能拦截错误数据。
// 本脚本不连接数据库，不写入任何数据。
function pad(n, w) { return String(n).padStart(w, "0"); }
const N_ORDERS = 5000, N_BAGS = 200;
const STATUSES = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"];
const BAG_STATUSES = ["OPEN", "SEALED", "IN_TRANSIT", "ARRIVED", "OPENED"];
const DEST_NODES = ["深圳南山分拨", "武汉中转场", "北京海淀分拨"];
const T0 = Date.UTC(2026, 10, 1), T1 = Date.UTC(2026, 10, 17);

function buildData() {
  const orders = [];
  for (let i = 0; i < N_ORDERS; i++) {
    const seq = i + 1;
    const createdAt = new Date(T0 + Math.round(((T1 - T0) * i) / (N_ORDERS - 1)));
    const trackCount = (i % 5) + 1;
    const tracking = [];
    for (let k = 0; k < trackCount; k++) {
      tracking.push({ time: new Date(createdAt.getTime() + (k + 1) * 3600 * 1000), node: DEST_NODES[(i + k) % 3], action: "基准轨迹-" + k, status: STATUSES[(i + k) % 5] });
    }
    orders.push({ order_no: "ET20261117" + pad(seq, 6), current_status: STATUSES[i % 5], current_node: DEST_NODES[i % 3],
      bag_no: i < N_BAGS ? ("BG20261117" + pad(i + 1, 4)) : null, tracking, created_at: createdAt });
  }
  const bags = [];
  for (let i = 0; i < N_BAGS; i++) {
    bags.push({ bag_no: "BG20261117" + pad(i + 1, 4), dest_node: DEST_NODES[i % 3], status: BAG_STATUSES[i % 5], order_nos: [orders[i].order_no] });
  }
  return { orders, bags };
}

function checkBagsStatus(bags) {
  const m = {}; bags.forEach((b) => { m[b.status] = (m[b.status] || 0) + 1; });
  return BAG_STATUSES.every((s) => m[s] === 40) && Object.keys(m).length === 5 ? [] : ["bags 状态分布不符: " + JSON.stringify(m)];
}
function checkDest(bags) {
  const m = {}; bags.forEach((b) => { m[b.dest_node] = (m[b.dest_node] || 0) + 1; });
  const exp = DEST_NODES.map((_, k) => Math.floor((N_BAGS - 1 - k) / 3) + 1);
  const bad = DEST_NODES.filter((n, k) => m[n] !== exp[k]);
  return bad.length === 0 && Object.keys(m).length === 3 ? [] : ["网点分布不符: " + JSON.stringify(m) + " 期望 " + JSON.stringify(exp)];
}
function checkSpacing(orders) {
  const sorted = [...orders].sort((a, b) => a.order_no.localeCompare(b.order_no));
  let maxDev = 0;
  sorted.forEach((o, i) => { maxDev = Math.max(maxDev, Math.abs(o.created_at.getTime() - (T0 + Math.round(((T1 - T0) * i) / (N_ORDERS - 1))))); });
  return maxDev <= 1 ? [] : ["created_at 偏差=" + maxDev + "ms"];
}
function checkUnique(idx) {
  const o = Object.fromEntries(idx.orders.map((i) => [i.name, i.unique]));
  const b = Object.fromEntries(idx.bags.map((i) => [i.name, i.unique]));
  const eo = { _id_: false, idx_order_no: true, idx_status_created: false, idx_node: false, idx_created: false, idx_order_bag: false };
  const eb = { _id_: false, idx_bag_no: true };
  const bad = [];
  for (const [n, v] of Object.entries(eo)) if (o[n] !== v) bad.push("orders." + n);
  for (const [n, v] of Object.entries(eb)) if (b[n] !== v) bad.push("bags." + n);
  return bad;
}

const { orders, bags } = buildData();
const goodIdx = {
  orders: [{ name: "_id_", unique: false }, { name: "idx_order_no", unique: true }, { name: "idx_status_created", unique: false }, { name: "idx_node", unique: false }, { name: "idx_created", unique: false }, { name: "idx_order_bag", unique: false }],
  bags: [{ name: "_id_", unique: false }, { name: "idx_bag_no", unique: true }]
};
const badIdx = JSON.parse(JSON.stringify(goodIdx));
badIdx.orders.find((i) => i.name === "idx_order_no").unique = false;
badIdx.bags.find((i) => i.name === "idx_bag_no").unique = false;

const results = [];
results.push(["基线数据(应无违规)", checkBagsStatus(bags).length + checkDest(bags).length + checkSpacing(orders).length + checkUnique(goodIdx).length, 0]);
const m1 = JSON.parse(JSON.stringify(bags)); m1[0].status = "SEALED";
results.push(["变异:袋状态不符", checkBagsStatus(m1).length > 0, true]);
const m2 = JSON.parse(JSON.stringify(bags)); m2[0].dest_node = "北京海淀分拨";
results.push(["变异:网点分布不符", checkDest(m2).length > 0, true]);
const m3 = orders.map((o) => ({ ...o })); m3[10].created_at = new Date(m3[10].created_at.getTime() + 5000);
results.push(["变异:created_at 非等距", checkSpacing(m3).length > 0, true]);
results.push(["变异:unique 丢失", checkUnique(badIdx).length > 0, true]);

let fail = 0;
for (const [name, actual, expected] of results) {
  const pass = expected === true ? actual === true : actual === expected;
  if (!pass) fail++;
  console.log((pass ? "PASS" : "FAIL") + " | " + name + " | actual=" + actual + " expected=" + expected);
}
console.log(fail === 0 ? "OFFLINE-VERIFY: ALL PASS" : "OFFLINE-VERIFY: " + fail + " FAILED");
process.exit(fail === 0 ? 0 : 1);