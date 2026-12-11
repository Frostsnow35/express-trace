<template>
  <div class="wrap track-page" data-enter>
    <header class="track-head">
      <div class="eyebrow">公开查单 · 只读</div>
      <h1 class="track-head__title">输入单号，<br /><span>看看它到哪儿了。</span></h1>
      <p class="track-head__lead muted">
        无需登录，输入快递单号即可查看实时轨迹。<br />为保护隐私，这里不显示寄收件人的姓名、电话与地址。
      </p>
    </header>

    <!-- Search -->
    <form class="search" @submit.prevent="search" novalidate>
      <div class="search__field">
        <span class="search__icon" aria-hidden="true">⌕</span>
        <input v-model.trim="orderNo" class="search__input mono" placeholder="输入订单编号，如 ET20261117000001"
               aria-label="订单编号" @input="result = null; error = ''" />
        <button type="submit" class="btn btn--primary search__btn" :disabled="loading || !orderNo">
          {{ loading ? '查询中…' : '查询轨迹 →' }}
        </button>
      </div>
      <p class="search__hint faint">支持完整单号查询 · 按 Enter 快速提交</p>
    </form>

    <div v-if="error" class="alert result-alert">⚠ {{ error }}</div>

    <!-- Result -->
    <Transition name="result">
      <section v-if="result" class="result card card--pad">
        <div class="result__head">
          <div>
            <div class="eyebrow">查询结果</div>
            <h2 class="result__no mono">{{ result.order_no }}</h2>
          </div>
          <StatusBadge :status="result.current_status" />
        </div>
        <div class="result__node">
          <span class="result__node-icon" aria-hidden="true">◎</span>
          当前位于 <strong>{{ result.current_node }}</strong>
        </div>
        <div class="result__divider"></div>
        <div class="result__timeline">
          <div class="eyebrow">轨迹时间线</div>
          <TrackTimeline :points="result.tracking" />
        </div>
      </section>
    </Transition>

    <div v-if="!result && !error" class="privacy">
      <div class="privacy__item"><span class="privacy__icon">◉</span><div><strong>实时轨迹</strong><p class="muted">每一次扫描都会及时更新</p></div></div>
      <div class="privacy__item"><span class="privacy__icon">◌</span><div><strong>隐私保护</strong><p class="muted">不展示任何联系方式</p></div></div>
      <div class="privacy__item"><span class="privacy__icon">◇</span><div><strong>全程可溯</strong><p class="muted">从揽收到签收完整时间线</p></div></div>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { trackApi } from "../api/orders.js";
import StatusBadge from "../components/StatusBadge.vue";
import TrackTimeline from "../components/TrackTimeline.vue";

const orderNo = ref("");
const result = ref(null);
const error = ref("");
const loading = ref(false);

async function search() {
  error.value = ""; result.value = null;
  if (!orderNo.value) { error.value = "请输入订单编号"; return; }
  loading.value = true;
  try {
    result.value = await trackApi.get(orderNo.value);
  } catch (e) {
    error.value = e.code === 40401 ? "未找到该订单，请检查单号" : (e.message || "查询失败");
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.track-page { max-width: 820px; }
.track-head { text-align: center; padding: var(--s-8) 0 var(--s-7); }
.track-head__title { font-size: var(--t-h1); line-height: 1.15; margin-top: var(--s-4); letter-spacing: -.045em; }
.track-head__title span { color: var(--faint); }
.track-head__lead { margin-top: var(--s-5); font-size: 16px; }

.search { max-width: 640px; margin: 0 auto; }
.search__field {
  display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 18px;
  background: var(--surface); border: 1px solid var(--line-strong); border-radius: 16px;
  box-shadow: var(--shadow-md); transition: border-color 160ms, box-shadow 160ms;
}
.search__field:focus-within { border-color: var(--action); box-shadow: 0 0 0 4px var(--action-soft), var(--shadow-md); }
.search__icon { font-size: 22px; color: var(--faint); }
.search__input { flex: 1; min-width: 0; height: 44px; border: 0; outline: none; background: transparent; font-size: 15px; letter-spacing: .02em; }
.search__input::placeholder { color: var(--faint); letter-spacing: 0; }
.search__hint { text-align: center; font-size: var(--t-small); margin-top: var(--s-3); }

.result-alert { max-width: 640px; margin: var(--s-5) auto 0; }
.result { margin-top: var(--s-7); }
.result__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; }
.result__no { font-size: clamp(22px, 2.6vw, 30px); font-weight: 680; margin-top: var(--s-3); letter-spacing: -.03em; }
.result__node { display: flex; align-items: center; gap: 10px; margin-top: var(--s-5); padding: 14px 18px; background: var(--action-soft); border-radius: var(--r-sm); font-size: 15px; color: var(--ink-soft); }
.result__node strong { color: var(--action); }
.result__node-icon { font-size: 18px; color: var(--action); }
.result__divider { height: 1px; background: var(--line); margin: var(--s-6) 0; }
.result__timeline .eyebrow { margin-bottom: var(--s-5); }

.privacy { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s-4); margin-top: var(--s-8); padding-top: var(--s-6); border-top: 1px solid var(--line); }
.privacy__item { display: flex; gap: 12px; align-items: flex-start; }
.privacy__icon { width: 34px; height: 34px; flex-shrink: 0; display: grid; place-items: center; border-radius: 10px; border: 1px solid var(--line); color: var(--action); background: var(--surface); font-size: 15px; }
.privacy__item strong { font-size: 14px; font-weight: 600; }
.privacy__item p { margin-top: 2px; font-size: var(--t-small); line-height: 1.45; }

.result-enter-active, .result-leave-active { transition: opacity 260ms var(--ease), transform 320ms var(--ease); }
.result-enter-from { opacity: 0; transform: translateY(12px); }

@media (max-width: 640px) {
  .search__field { flex-wrap: wrap; padding: 12px; border-radius: 14px; }
  .search__input { width: 100%; flex-basis: 100%; }
  .search__btn { width: 100%; }
  .privacy { grid-template-columns: 1fr; }
  .result__head { flex-direction: column; }
}
</style>
