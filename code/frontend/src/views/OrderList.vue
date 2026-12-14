<template>
  <div class="wrap">
    <!-- Header -->
    <header class="page-head">
      <div>
        <div class="eyebrow">订单管理</div>
        <h1 class="page-head__title">订单列表</h1>
        <p class="page-head__sub muted">按状态、网点、时间与单号组合筛选，点击任意行查看详情。</p>
      </div>
      <RouterLink to="/orders/new" class="btn btn--primary">＋ 新建订单</RouterLink>
    </header>

    <!-- Filter drawer -->
    <section class="card card--pad filters">
      <div class="filters__head">
        <div>
          <div class="card__title">筛选条件</div>
          <div class="card__sub">所有条件以 AND 组合 · 自动同步到地址栏</div>
        </div>
        <button class="btn btn--ghost btn--sm" @click="toggleAdvanced">
          {{ advanced ? '收起' : '更多条件' }} <span class="chev" :class="{ 'chev--open': advanced }">⌄</span>
        </button>
      </div>

      <div class="filters__grid">
        <div class="field">
          <label class="field__label">订单状态</label>
          <select v-model="filters.status" class="select">
            <option value="">全部状态</option>
            <option v-for="s in ORDER_STATUS" :key="s.value" :value="s.value">{{ s.label }}</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label">当前网点</label>
          <input v-model.trim="filters.node" class="input" placeholder="如：武汉中转场" @keyup.enter="apply" />
        </div>
        <div class="field">
          <label class="field__label">单号前缀</label>
          <input v-model.trim="filters.order_no" class="input" placeholder="如：ET20261117" @keyup.enter="apply" />
        </div>
        <div class="field">
          <label class="field__label">所属袋号</label>
          <input v-model.trim="filters.bag_no" class="input" placeholder="如：BG20261117" @keyup.enter="apply" />
        </div>

        <div v-if="advanced" class="filters__advanced">
          <div class="field">
            <label class="field__label">开始日期</label>
            <input v-model="filters.start" type="date" class="input" />
          </div>
          <div class="field">
            <label class="field__label">结束日期</label>
            <input v-model="filters.end" type="date" class="input" />
          </div>
          <div class="field">
            <label class="field__label">每页条数</label>
            <select v-model.number="filters.pageSize" class="select">
              <option :value="10">10 条</option><option :value="20">20 条</option><option :value="50">50 条</option>
            </select>
          </div>
        </div>
      </div>

      <div class="filters__actions">
        <button class="btn btn--primary" @click="apply" :disabled="loading">应用筛选</button>
        <button class="btn btn--secondary" @click="reset" :disabled="loading">重置</button>
        <span class="grow"></span>
        <span class="result-count muted">共 <strong>{{ total }}</strong> 条结果</span>
      </div>
    </section>

    <div v-if="error" class="alert">{{ error }}</div>

    <!-- Table -->
    <section class="card table-card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>订单编号</th><th>收 / 寄件人</th><th>状态</th>
              <th>当前网点</th><th>下单时间</th><th>最新轨迹</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="o in items" :key="o.order_no" class="is-clickable" @click="go(o.order_no)">
              <td><span class="mono order-no">{{ o.order_no }}</span><div v-if="o.bag_no" class="cell-sub mono">袋 {{ o.bag_no }}</div></td>
              <td>
                <div>{{ o.receiver?.name }}<span class="cell-sub"> · 收</span></div>
                <div class="cell-sub">{{ o.sender?.name }} · 寄</div>
              </td>
              <td><StatusBadge :status="o.current_status" /></td>
              <td>{{ o.current_node }}</td>
              <td class="mono cell-sub">{{ fmt(o.created_at) }}</td>
              <td class="track-cell">
                <template v-if="o.tracking?.length">
                  <div>{{ o.tracking[0].action }}</div>
                  <div class="cell-sub mono">{{ fmt(o.tracking[0].time) }}</div>
                </template>
                <span v-else class="faint">—</span>
              </td>
            </tr>
            <tr v-if="!items.length && !loading">
              <td colspan="6">
                <div class="empty">
                  <div class="empty__icon">⌕</div>
                  <div class="empty__title">没有匹配的订单</div>
                  <div class="empty__text">试着放宽筛选条件，或新建一条订单。</div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="pager">
        <span class="muted">第 {{ page }} / {{ pageCount }} 页</span>
        <div class="pager__ctrl">
          <button class="btn btn--secondary btn--sm" :disabled="page <= 1" @click="goPage(page - 1)">← 上一页</button>
          <button class="btn btn--secondary btn--sm" :disabled="page >= pageCount" @click="goPage(page + 1)">下一页 →</button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import { ordersApi } from "../api/orders.js";
import { ORDER_STATUS } from "../constants/status.js";
import StatusBadge from "../components/StatusBadge.vue";

const router = useRouter();
const route = useRoute();

const blank = () => ({ status: "", node: "", order_no: "", bag_no: "", start: "", end: "", page: 1, pageSize: 10 });
const filters = reactive(blank());
const items = ref([]);
const total = ref(0);
const loading = ref(false);
const error = ref("");
const advanced = ref(false);

const page = computed(() => filters.page);
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / filters.pageSize)));
const fmt = (d) => d ? new Date(d).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) : "—";

function syncFromUrl() {
  const q = route.query;
  Object.assign(filters, blank(), {
    status: q.status ?? "", node: q.node ?? "", order_no: q.order_no ?? "",
    bag_no: q.bag_no ?? "", start: q.start ?? "", end: q.end ?? "",
    page: Number(q.page) || 1, pageSize: Number(q.pageSize) || 10
  });
  if (filters.start || filters.end) advanced.value = true;
}

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const params = {};
    for (const k of ["status", "node", "order_no", "bag_no", "start", "end", "page", "pageSize"]) {
      if (filters[k] !== "" && filters[k] != null) params[k] = filters[k];
    }
    const data = await ordersApi.list(params);
    items.value = data.items ?? [];
    total.value = data.total ?? 0;
  } catch (e) {
    error.value = e.message || "订单加载失败";
  } finally {
    loading.value = false;
  }
}

function apply() {
  filters.page = 1;
  pushQuery();
}
function pushQuery() {
  const q = {};
  for (const k of ["status", "node", "order_no", "bag_no", "start", "end"]) {
    if (filters[k]) q[k] = filters[k];
  }
  if (filters.page !== 1) q.page = filters.page;
  if (filters.pageSize !== 10) q.pageSize = filters.pageSize;
  router.replace({ query: q });
}
function goPage(p) { filters.page = p; pushQuery(); }
function reset() { Object.assign(filters, blank()); advanced.value = false; pushQuery(); }
function toggleAdvanced() { advanced.value = !advanced.value; }
function go(orderNo) { router.push(`/orders/${orderNo}`); }

// URL 是筛选状态的唯一来源：应用/翻页/重置都只改 query，
// 由 watch 统一回填 filters 并重新请求，避免各处重复调用与竞态。
watch(
  () => route.query,
  () => { syncFromUrl(); load(); },
  { deep: true }
);
onMounted(() => { syncFromUrl(); load(); });
</script>

<style scoped>
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: var(--s-6); }
.page-head__title { font-size: var(--t-h1); margin-top: var(--s-3); letter-spacing: -.04em; }
.page-head__sub { margin-top: 8px; font-size: 15px; }

.filters { margin-bottom: var(--s-5); }
.filters__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: var(--s-5); }
.chev { display: inline-block; transition: transform 220ms var(--ease); }
.chev--open { transform: rotate(180deg); }
.filters__grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--s-4); }
.filters__advanced { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s-4); padding-top: var(--s-4); border-top: 1px solid var(--line); animation: reveal 220ms var(--ease) both; }
@keyframes reveal { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
.filters__actions { display: flex; align-items: center; gap: var(--s-3); margin-top: var(--s-5); padding-top: var(--s-5); border-top: 1px solid var(--line); }
.result-count strong { color: var(--action); font-variant-numeric: tabular-nums; }

.table-card { overflow: hidden; }
.order-no { font-weight: 600; color: var(--ink); }
.track-cell { max-width: 260px; }
.pager { display: flex; align-items: center; justify-content: space-between; padding: var(--s-4) var(--s-5); border-top: 1px solid var(--line); font-size: var(--t-small); }
.pager__ctrl { display: flex; gap: var(--s-2); }

@media (max-width: 900px) {
  .filters__grid { grid-template-columns: repeat(2, 1fr); }
  .filters__advanced { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 560px) {
  .page-head { flex-direction: column; align-items: flex-start; }
  .filters__grid, .filters__advanced { grid-template-columns: 1fr; }
  .filters__actions .btn { flex: 1; }
}
</style>
