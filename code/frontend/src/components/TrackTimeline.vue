<template>
  <ol class="timeline">
    <li v-for="(item, i) in points" :key="i" class="tl-item">
      <div class="tl-rail" aria-hidden="true">
        <span class="tl-node" :class="{ 'tl-node--current': i === points.length - 1 }"></span>
        <span v-if="i < points.length - 1" class="tl-line"></span>
      </div>
      <button class="tl-body" type="button" @click="open(item, i)">
        <div class="tl-top">
          <span class="tl-time mono">{{ fmt(item.time) }}</span>
          <StatusBadge :status="item.status" />
        </div>
        <div class="tl-node-name">{{ item.node }}</div>
        <div class="tl-action">{{ item.action }}</div>
      </button>
    </li>
    <li v-if="!points.length" class="tl-empty muted">暂无轨迹记录</li>
  </ol>

  <!-- Detail drawer for a track point -->
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="active" class="drawer-layer" @click.self="close">
        <aside class="drawer" role="dialog" aria-modal="true" :aria-label="`轨迹详情 · ${active.node}`">
          <div class="drawer__grip" aria-hidden="true"></div>
          <header class="drawer__head">
            <div>
              <div class="eyebrow">轨迹详情</div>
              <h3 class="drawer__title">{{ active.node }}</h3>
            </div>
            <button class="icon-btn" @click="close" aria-label="关闭抽屉">✕</button>
          </header>
          <div class="drawer__body">
            <dl class="detail-list">
              <div><dt>时间</dt><dd class="mono">{{ fmt(active.time) }}</dd></div>
              <div><dt>状态</dt><dd><StatusBadge :status="active.status" /></dd></div>
              <div><dt>网点</dt><dd>{{ active.node }}</dd></div>
              <div><dt>操作说明</dt><dd>{{ active.action }}</dd></div>
              <div v-if="activeIndex != null"><dt>序号</dt><dd class="mono">#{{ activeIndex + 1 }} / {{ points.length }}</dd></div>
            </dl>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from "vue";
import StatusBadge from "./StatusBadge.vue";

const props = defineProps({ points: { type: Array, default: () => [] } });
const active = ref(null);
const activeIndex = ref(null);

function fmt(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false
  });
}

function open(item, i) { active.value = item; activeIndex.value = i; }
function close() { active.value = null; activeIndex.value = null; }
function onKey(e) { if (e.key === "Escape") close(); }
onMounted(() => window.addEventListener("keydown", onKey));
onUnmounted(() => window.removeEventListener("keydown", onKey));
</script>

<style scoped>
.timeline { list-style: none; margin: 0; padding: 0; }
.tl-item { display: grid; grid-template-columns: 28px 1fr; gap: 14px; min-height: 92px; }
.tl-rail { position: relative; display: flex; flex-direction: column; align-items: center; padding-top: 5px; }
.tl-node {
  position: relative; z-index: 1;
  width: 11px; height: 11px; border-radius: 50%;
  background: var(--surface); border: 2px solid var(--line-strong);
  box-shadow: 0 0 0 4px var(--paper);
  transition: transform 240ms var(--spring), border-color 240ms;
}
.tl-node--current { border-color: var(--action); background: var(--action); box-shadow: 0 0 0 4px var(--paper), 0 0 0 7px var(--action-soft); }
.tl-line { flex: 1; width: 1px; background: linear-gradient(var(--line-strong), var(--line)); margin-top: 5px; }
.tl-body {
  display: block; width: 100%; text-align: left; cursor: pointer;
  padding: 2px 4px 18px; border: 0; border-radius: var(--r-sm); background: transparent;
  transition: background 160ms var(--ease-ui), transform 180ms var(--ease);
}
.tl-body:hover { background: var(--action-soft); transform: translateX(3px); }
.tl-body:active { transform: translateX(1px) scale(.995); }
.tl-top { display: flex; align-items: center; gap: 12px; margin-bottom: 5px; }
.tl-time { font-size: var(--t-small); color: var(--muted); font-variant-numeric: tabular-nums; }
.tl-node-name { font-size: 15px; font-weight: 600; letter-spacing: -.01em; }
.tl-action { font-size: var(--t-small); color: var(--muted); margin-top: 2px; }
.tl-empty { padding: 32px 0; }

/* ---- Drawer ---- */
.drawer-layer { position: fixed; inset: 0; z-index: 100; display: flex; justify-content: flex-end; background: rgba(22, 32, 43, 0.28); backdrop-filter: blur(3px); }
.drawer {
  width: min(420px, 92vw); height: 100%; background: var(--surface);
  box-shadow: var(--shadow-lg); display: flex; flex-direction: column;
  padding: var(--s-6); overflow-y: auto;
}
.drawer__grip { width: 40px; height: 4px; border-radius: 4px; background: var(--line-strong); margin: 0 auto var(--s-6); }
.drawer__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-bottom: var(--s-5); border-bottom: 1px solid var(--line); }
.drawer__title { font-size: 22px; margin-top: 6px; }
.icon-btn { width: 36px; height: 36px; display: grid; place-items: center; border-radius: var(--r-sm); border: 1px solid var(--line); background: var(--surface-2); cursor: pointer; transition: background 140ms, transform 140ms var(--ease); }
.icon-btn:hover { background: var(--paper); transform: translateY(-1px); }
.drawer__body { padding-top: var(--s-5); }
.detail-list { margin: 0; }
.detail-list > div { display: grid; grid-template-columns: 88px 1fr; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--line); }
.detail-list dt { font-size: var(--t-small); color: var(--muted); }
.detail-list dd { margin: 0; font-size: 14px; font-weight: 550; }

.drawer-enter-active, .drawer-leave-active { transition: opacity 240ms var(--ease); }
.drawer-enter-active .drawer, .drawer-leave-active .drawer { transition: transform 320ms var(--spring); }
.drawer-enter-from, .drawer-leave-to { opacity: 0; }
.drawer-enter-from .drawer, .drawer-leave-to .drawer { transform: translateX(100%); }
</style>
