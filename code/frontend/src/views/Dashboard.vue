<template>
  <div class="dashboard" data-enter>
    <!-- Hero -->
    <section class="hero">
      <div class="wrap hero__inner">
        <div class="hero__copy">
          <div class="eyebrow hero__eyebrow">运营概览 · 实时</div>
          <h1 class="hero__title">每一件快件，<br /><span class="hero__title-muted">都在轨迹之中。</span></h1>
          <p class="hero__lead measure">
            从揽收到签收，驿迹把每一次流转沉淀为可查询的数据。
            当前库内共 <strong>{{ fmt(total) }}</strong> 件快件，分布在不同流转阶段。
          </p>
          <div class="hero__actions">
            <RouterLink to="/orders" class="btn btn--primary">查看全部订单 →</RouterLink>
            <RouterLink to="/track" class="btn btn--secondary">公开查单</RouterLink>
          </div>
        </div>

        <!-- Dealt moment: a live flow diagram that answers the pointer -->
        <div class="hero__visual" aria-hidden="true">
          <div class="flow" :class="{ 'flow--pulse': pulsing }" @mouseenter="restart" tabindex="-1">
            <div class="flow__grid"></div>
            <div class="flow__hub">
              <span class="flow__hub-core"></span>
              <span class="flow__hub-label mono">ET</span>
            </div>
            <div v-for="(node, i) in flowNodes" :key="node.key" class="flow__branch" :style="branchStyle(i, flowNodes.length)">
              <span class="flow__wire" :style="{ '--delay': `${i * 120}ms` }"></span>
              <span class="flow__chip">{{ node.label }}</span>
              <span class="flow__count mono">{{ node.count }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Stats -->
    <section class="wrap section">
      <div class="section__head">
        <div>
          <div class="eyebrow">状态分布</div>
          <h2 class="section__title">五种状态，一屏掌握</h2>
        </div>
        <button class="btn btn--secondary btn--sm" @click="load" :disabled="loading">
          <span :class="{ 'spin': loading }">↻</span> 刷新
        </button>
      </div>

      <div v-if="error" class="alert">{{ error }}</div>

      <div class="stats">
        <article class="stat stat--total card card--lift">
          <div class="stat__label">订单总量</div>
          <div class="stat__value mono">{{ fmt(total) }}</div>
          <div class="stat__meta">全库累计录入快件</div>
          <div class="stat__spark" aria-hidden="true">
            <span v-for="i in 12" :key="i" :style="{ height: `${18 + ((i * 37) % 60)}%` }"></span>
          </div>
        </article>
        <article
          v-for="(item, i) in items" :key="item.status"
          class="stat card card--lift" :style="{ '--delay': `${i * 55}ms` }"
        >
          <div class="stat__label">
            <StatusBadge :status="item.status" />
          </div>
          <div class="stat__value mono">{{ fmt(item.count) }}</div>
          <div class="stat__meta">占比 {{ pct(item.count) }}%</div>
          <div class="stat__bar"><span :style="{ width: pct(item.count) + '%' }"></span></div>
        </article>
      </div>
    </section>

    <!-- A quiet statement moment -->
    <section class="wrap statement">
      <div class="statement__line"></div>
      <p class="statement__text">
        转运不是一串编号，而是一条<span>可以被追溯的路径</span>。
      </p>
      <p class="statement__sub muted">每一次扫描，都会在这里留下痕迹。</p>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { RouterLink } from "vue-router";
import { statsApi } from "../api/orders.js";
import StatusBadge from "../components/StatusBadge.vue";

const items = ref([]);
const total = ref(0);
const loading = ref(false);
const error = ref("");
const pulsing = ref(false);

const flowNodes = computed(() => items.value.slice(0, 5));
const fmt = (n) => Number(n ?? 0).toLocaleString("zh-CN");
const pct = (n) => total.value ? Math.round((n / total.value) * 100) : 0;

function branchStyle(i, len) {
  const angle = (-90 + (360 / len) * i) * Math.PI / 180;
  const rx = 132, ry = 96;
  return {
    "--x": `${Math.round(Math.cos(angle) * rx)}px`,
    "--y": `${Math.round(Math.sin(angle) * ry)}px`
  };
}

function restart() {
  pulsing.value = false;
  requestAnimationFrame(() => { pulsing.value = true; });
  setTimeout(() => { pulsing.value = false; }, 3200);
}

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const data = await statsApi.statusCount();
    items.value = data.items ?? [];
    total.value = data.total ?? 0;
    restart();
  } catch (e) {
    error.value = e.message || "统计加载失败";
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
/* ---- Hero ---- */
.hero { position: relative; overflow: hidden; padding: var(--s-9) 0 var(--s-8); border-bottom: 1px solid var(--line); }
.hero::before {
  content: ""; position: absolute; inset: 0;
  background: radial-gradient(700px 380px at 78% 22%, rgba(47, 93, 138, .08), transparent 70%);
  pointer-events: none;
}
.hero__inner { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-8); align-items: center; position: relative; }
.hero__eyebrow { margin-bottom: var(--s-4); }
.hero__title { font-size: var(--t-h1); line-height: 1.12; letter-spacing: -.045em; }
.hero__title-muted { color: var(--faint); }
.hero__lead { margin-top: var(--s-5); font-size: 16px; color: var(--ink-soft); }
.hero__lead strong { color: var(--action); font-variant-numeric: tabular-nums; }
.hero__actions { display: flex; gap: var(--s-3); margin-top: var(--s-6); flex-wrap: wrap; }

/* Flow diagram — the dealt moment */
.hero__visual { display: grid; place-items: center; min-height: 320px; }
.flow { position: relative; width: 100%; max-width: 460px; aspect-ratio: 1.5; }
.flow__grid {
  position: absolute; inset: 0; border-radius: 50%;
  background-image: radial-gradient(var(--line-strong) 1px, transparent 1px);
  background-size: 22px 22px; opacity: .5;
  mask-image: radial-gradient(ellipse at center, #000 25%, transparent 72%);
}
.flow__hub {
  position: absolute; left: 50%; top: 50%; width: 92px; height: 92px;
  transform: translate(-50%, -50%); border-radius: 24px;
  background: var(--ink); color: #fff;
  display: grid; place-items: center;
  box-shadow: 0 16px 40px rgba(22, 32, 43, .22);
}
.flow__hub-core { position: absolute; width: 46px; height: 46px; border-radius: 50%; border: 1px solid rgba(255,255,255,.25); animation: breathe 3.2s ease-in-out infinite; }
@keyframes breathe { 0%,100% { transform: scale(1); opacity: .7; } 50% { transform: scale(1.25); opacity: .25; } }
.flow__hub-label { font-size: 18px; font-weight: 700; letter-spacing: .06em; }
.flow__branch {
  position: absolute; left: 50%; top: 50%;
  transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y)));
  display: flex; flex-direction: column; align-items: center; gap: 3px;
}
.flow__wire {
  position: absolute; left: 50%; top: 50%; width: 1px; height: 1px;
  background: var(--action); opacity: 0;
}
.flow--pulse .flow__wire { animation: wire 900ms var(--ease) var(--delay) both; }
@keyframes wire { 0% { opacity: 0; transform: scaleX(0); } 40% { opacity: .6; } 100% { opacity: .25; transform: scaleX(1); } }
.flow__chip {
  font-size: var(--t-small); font-weight: 600; color: var(--ink-soft);
  background: var(--surface); border: 1px solid var(--line);
  padding: 5px 10px; border-radius: 999px; white-space: nowrap;
  box-shadow: var(--shadow-sm);
}
.flow__count { font-size: 11px; color: var(--action); font-weight: 600; }

/* ---- Stats ---- */
.section { padding-top: var(--s-8); }
.section__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: var(--s-6); }
.section__title { font-size: var(--t-h2); margin-top: 6px; }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s-5); }
.stat { padding: var(--s-5); overflow: hidden; animation: rise 520ms var(--ease) var(--delay, 0ms) both; }
@keyframes rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
.stat--total { grid-column: span 1; background: var(--ink); border-color: var(--ink); color: #fff; }
.stat--total .stat__label, .stat--total .stat__meta { color: rgba(255,255,255,.6); }
.stat__label { display: flex; justify-content: space-between; align-items: center; font-size: var(--t-label); font-weight: 600; color: var(--muted); }
.stat__value { font-size: 40px; font-weight: 680; letter-spacing: -.05em; line-height: 1.1; margin: var(--s-4) 0 4px; font-variant-numeric: tabular-nums; }
.stat__meta { font-size: var(--t-small); color: var(--muted); }
.stat__bar { height: 3px; border-radius: 3px; background: var(--paper); margin-top: var(--s-4); overflow: hidden; }
.stat__bar span { display: block; height: 100%; border-radius: 3px; background: var(--action); transition: width 700ms var(--ease); }
.stat__spark { display: flex; align-items: flex-end; gap: 3px; height: 34px; margin-top: var(--s-4); opacity: .5; }
.stat__spark span { flex: 1; border-radius: 2px 2px 0 0; background: #fff; }

/* ---- Statement moment ---- */
.statement { padding: var(--s-10) 0 var(--s-9); text-align: center; }
.statement__line { width: 44px; height: 2px; background: var(--action); margin: 0 auto var(--s-5); }
.statement__text { font-size: clamp(22px, 2.6vw, 36px); font-weight: 600; letter-spacing: -.035em; line-height: 1.4; max-width: 24ch; margin: 0 auto; }
.statement__text span { color: var(--action); }
.statement__sub { margin-top: var(--s-4); font-size: var(--t-small); }

.spin { display: inline-block; animation: spin 900ms linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

@media (max-width: 900px) {
  .hero__inner { grid-template-columns: 1fr; gap: var(--s-6); }
  .hero__visual { display: none; }
  .stats { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 560px) {
  .stats { grid-template-columns: 1fr; }
  .hero { padding-top: var(--s-7); }
}
</style>
