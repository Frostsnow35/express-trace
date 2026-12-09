<template>
  <div class="wrap" v-if="order">
    <!-- Back -->
    <RouterLink to="/orders" class="back-link">← 返回订单列表</RouterLink>

    <!-- Order hero card -->
    <section class="card hero-card">
      <div class="hero-card__top">
        <div>
          <div class="eyebrow">订单详情</div>
          <h1 class="order-no mono">{{ order.order_no }}</h1>
          <div class="hero-card__meta muted">
            下单于 {{ fmt(order.created_at) }}
            <span v-if="order.bag_no" class="bag-tag mono">· 袋 {{ order.bag_no }}</span>
          </div>
        </div>
        <div class="hero-card__status">
          <StatusBadge :status="order.current_status" />
          <div class="hero-card__node muted">当前网点 · {{ order.current_node }}</div>
        </div>
      </div>

      <div class="parties">
        <div class="party-block">
          <div class="party-block__label">寄件人</div>
          <div class="party-block__name">{{ order.sender.name }}</div>
          <div class="party-block__contact">{{ order.sender.phone }}</div>
          <div class="party-block__addr muted">{{ order.sender.address }}</div>
        </div>
        <div class="party-arrow" aria-hidden="true">→</div>
        <div class="party-block">
          <div class="party-block__label">收件人</div>
          <div class="party-block__name">{{ order.receiver.name }}</div>
          <div class="party-block__contact">{{ order.receiver.phone }}</div>
          <div class="party-block__addr muted">{{ order.receiver.address }}</div>
        </div>
        <div class="party-block package-block">
          <div class="party-block__label">包裹</div>
          <div class="party-block__name">{{ order.package.category }}</div>
          <div class="party-block__contact">{{ order.package.weight_kg }} kg · {{ order.package.quantity }} 件</div>
          <div v-if="order.package.remark" class="party-block__addr muted">{{ order.package.remark }}</div>
        </div>
      </div>
    </section>

    <div class="detail-grid">
      <!-- Timeline -->
      <section class="card card--pad timeline-card">
        <div class="card__head">
          <div><div class="card__title">物流轨迹</div><div class="card__sub">{{ order.tracking.length }} 条记录 · 按时间升序</div></div>
          <span class="timeline-count mono">{{ String(order.tracking.length).padStart(2, '0') }}</span>
        </div>
        <TrackTimeline :points="order.tracking" />
      </section>

      <!-- Append form -->
      <aside v-if="order.current_status !== 'DELIVERED'" class="card card--pad append-card">
        <div class="card__head">
          <div><div class="card__title">追加轨迹</div><div class="card__sub">仅允许状态机内的下一状态</div></div>
        </div>

        <div v-if="error" class="alert form-error">⚠ {{ error }}</div>
        <div v-if="success" class="alert alert--ok form-error">✓ {{ success }}</div>

        <form class="append-form" @submit.prevent="submit" novalidate>
          <div class="field">
            <label class="field__label">流转时间 <span class="req">*</span></label>
            <input v-model="form.time" type="datetime-local" class="input" :min="minTime" />
            <span class="field__hint">不早于最后一条轨迹时间</span>
          </div>
          <div class="field">
            <label class="field__label">网点 <span class="req">*</span></label>
            <input v-model.trim="form.node" class="input" placeholder="如：武汉中转场" />
          </div>
          <div class="field">
            <label class="field__label">目标状态 <span class="req">*</span></label>
            <select v-model="form.status" class="select">
              <option value="" disabled>请选择</option>
              <option v-for="s in allowedStatuses" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
            <span class="field__hint">当前 {{ currentMeta.label }} → 可选 {{ allowedStatuses.map(s => s.label).join(' / ') }}</span>
          </div>
          <div class="field">
            <label class="field__label">操作说明 <span class="req">*</span></label>
            <textarea v-model.trim="form.action" class="textarea" placeholder="如：快件到达武汉中转场，发往长沙"></textarea>
          </div>
          <button type="submit" class="btn btn--primary append-submit" :disabled="loading">
            {{ loading ? '提交中…' : '追加轨迹 →' }}
          </button>
        </form>
      </aside>

      <aside v-else class="card card--pad delivered-card">
        <div class="delivered-card__icon">✓</div>
        <div class="card__title">该订单已签收</div>
        <p class="muted">轨迹已封存，无法继续追加。</p>
      </aside>
    </div>
  </div>

  <div v-else-if="loading" class="wrap"><div class="card card--pad muted">正在加载订单…</div></div>
  <div v-else class="wrap"><div class="card card--pad">
    <div class="empty">
      <div class="empty__icon">!</div>
      <div class="empty__title">{{ loadErrorCode === 40401 ? '订单不存在' : '订单加载失败' }}</div>
      <div class="empty__text">{{ loadError || '请稍后重试' }}</div>
      <div class="empty__actions">
        <button class="btn btn--primary" @click="load">重新加载</button>
        <RouterLink to="/orders" class="btn btn--secondary">返回列表</RouterLink>
      </div>
    </div>
  </div></div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { ordersApi } from "../api/orders.js";
import { ORDER_STATUS, ORDER_TRANSITIONS, statusMeta } from "../constants/status.js";
import StatusBadge from "../components/StatusBadge.vue";
import TrackTimeline from "../components/TrackTimeline.vue";

const route = useRoute();
const orderNo = route.params.orderNo;
const order = ref(null);
const loading = ref(true);
const error = ref("");
const success = ref("");
const loadError = ref("");
const loadErrorCode = ref(null);
const form = reactive({ time: "", node: "", action: "", status: "" });

const allowedStatuses = computed(() =>
  ORDER_STATUS.filter((s) => (ORDER_TRANSITIONS[order.value?.current_status] ?? []).includes(s.value))
);
const currentMeta = computed(() => statusMeta(ORDER_STATUS, order.value?.current_status));

const fmt = (d) => d ? new Date(d).toLocaleString("zh-CN", { hour12: false }) : "—";
// datetime-local expects local wall-clock time; toISOString() would shift by the UTC offset.
const toLocal = (d) => {
  const date = new Date(d);
  const off = date.getTimezoneOffset();
  return new Date(date.getTime() - off * 60000).toISOString().slice(0, 16);
};
const minTime = computed(() => {
  const t = order.value?.tracking?.slice(-1)[0]?.time;
  return t ? toLocal(t) : undefined;
});

async function load() {
  loading.value = true;
  error.value = ""; success.value = "";
  loadError.value = ""; loadErrorCode.value = null;
  try {
    order.value = await ordersApi.get(orderNo);
    // Pre-fill a sensible time just after the last track point
    const last = order.value.tracking?.slice(-1)[0]?.time;
    form.time = toLocal(last ? new Date(new Date(last).getTime() + 60000) : Date.now());
    form.node = order.value.current_node || "";
  } catch (e) {
    loadErrorCode.value = e.code ?? null;
    loadError.value = e.code === 40401
      ? (e.message || "未找到该订单，请检查单号")
      : `订单加载失败${e.message ? `：${e.message}` : ""}`;
    order.value = null;
  } finally {
    loading.value = false;
  }
}

async function submit() {
  error.value = ""; success.value = "";
  if (!form.time || !form.node.trim() || !form.action.trim() || !form.status) {
    error.value = "请填写所有必填字段"; return;
  }
  loading.value = true;
  try {
    const updated = await ordersApi.appendTracking(orderNo, {
      time: new Date(form.time).toISOString(),
      node: form.node.trim(), action: form.action.trim(), status: form.status
    });
    order.value = updated;
    success.value = "轨迹已追加，时间线已更新";
    form.action = "";
    form.status = "";
    form.time = toLocal(new Date(new Date(updated.tracking.slice(-1)[0].time).getTime() + 60000));
  } catch (e) {
    error.value = e.message || "追加失败";
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.back-link { display: inline-block; margin-bottom: var(--s-5); font-size: var(--t-small); color: var(--muted); transition: color 160ms, transform 160ms var(--ease); }
.back-link:hover { color: var(--action); transform: translateX(-2px); }

.hero-card { padding: var(--s-7); margin-bottom: var(--s-5); background: linear-gradient(135deg, var(--surface), var(--surface-2)); }
.hero-card__top { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: var(--s-6); border-bottom: 1px solid var(--line); }
.order-no { font-size: clamp(26px, 3vw, 38px); font-weight: 680; letter-spacing: -.04em; margin-top: var(--s-3); }
.hero-card__meta { margin-top: 8px; font-size: var(--t-small); }
.bag-tag { color: var(--action); }
.hero-card__status { text-align: right; }
.hero-card__node { font-size: var(--t-small); margin-top: 10px; }

.parties { display: grid; grid-template-columns: 1fr auto 1fr 1fr; gap: var(--s-5); align-items: center; padding-top: var(--s-6); }
.party-arrow { font-size: 22px; color: var(--faint); }
.party-block__label { font-size: var(--t-label); font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--action); margin-bottom: 6px; }
.party-block__name { font-size: 17px; font-weight: 620; }
.party-block__contact { font-size: var(--t-small); color: var(--ink-soft); margin-top: 2px; }
.party-block__addr { font-size: var(--t-small); margin-top: 4px; line-height: 1.5; }
.package-block { border-left: 1px solid var(--line); padding-left: var(--s-5); }

.detail-grid { display: grid; grid-template-columns: 1.35fr 1fr; gap: var(--s-5); align-items: start; }
.timeline-count { font-size: 28px; font-weight: 680; color: var(--faint); }
.append-form { display: flex; flex-direction: column; gap: var(--s-4); }
.req { color: var(--danger); }
.form-error { margin-bottom: var(--s-4); }
.append-submit { width: 100%; margin-top: var(--s-2); }
.delivered-card { text-align: center; padding: var(--s-8) var(--s-6); }
.delivered-card__icon { width: 56px; height: 56px; margin: 0 auto var(--s-5); border-radius: 18px; background: var(--success); color: #fff; display: grid; place-items: center; font-size: 26px; }
.delivered-card p { margin-top: 8px; font-size: var(--t-small); }
.empty__actions { display: flex; gap: var(--s-3); margin-top: var(--s-5); }

@media (max-width: 900px) {
  .hero-card__top { flex-direction: column; }
  .hero-card__status { text-align: left; }
  .parties { grid-template-columns: 1fr 1fr; }
  .party-arrow { display: none; }
  .package-block { border-left: 0; padding-left: 0; }
  .detail-grid { grid-template-columns: 1fr; }
}
@media (max-width: 520px) { .parties { grid-template-columns: 1fr; } .hero-card { padding: var(--s-5); } }
</style>
