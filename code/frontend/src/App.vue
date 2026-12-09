<template>
  <div class="app">
    <header class="topbar">
      <div class="wrap topbar__inner">
        <RouterLink to="/" class="brand" aria-label="驿迹 ExpressTrace 首页">
          <span class="brand__mark" aria-hidden="true">
            <span class="brand__dot"></span>
            <span class="brand__dot"></span>
            <span class="brand__dot"></span>
          </span>
          <span class="brand__word">驿迹<span class="brand__en">ExpressTrace</span></span>
        </RouterLink>

        <nav class="nav" aria-label="主导航">
          <RouterLink v-for="n in nav" :key="n.to" :to="n.to" class="nav__link">
            {{ n.label }}
          </RouterLink>
        </nav>

        <div class="topbar__end">
          <span class="live"><span class="live__dot"></span>系统运行中</span>
        </div>
      </div>
    </header>

    <main class="page-shell">
      <RouterView v-slot="{ Component }">
        <Transition name="page" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>

    <footer class="footer">
      <div class="wrap footer__inner">
        <span>驿迹 ExpressTrace · 快递轨迹可视化工作台</span>
        <span class="mono">v0.1 · 数据库系统课程项目</span>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { RouterLink, RouterView } from "vue-router";

const nav = [
  { to: "/", label: "工作台" },
  { to: "/orders", label: "订单" },
  { to: "/bags", label: "集包袋" },
  { to: "/track", label: "公开查单" }
];
</script>

<style scoped>
.app { min-height: 100vh; display: flex; flex-direction: column; }

.topbar {
  position: sticky; top: 0; z-index: 50;
  height: var(--nav-h);
  background: rgba(252, 252, 250, 0.86);
  backdrop-filter: saturate(160%) blur(18px);
  -webkit-backdrop-filter: saturate(160%) blur(18px);
  border-bottom: 1px solid var(--line);
}
.topbar__inner { height: 100%; display: flex; align-items: center; gap: var(--s-7); }

.brand { display: flex; align-items: center; gap: 11px; flex-shrink: 0; }
.brand__mark { position: relative; width: 30px; height: 30px; border-radius: 9px; background: var(--ink); display: block; overflow: hidden; }
.brand__dot { position: absolute; width: 6px; height: 6px; border-radius: 50%; background: #fff; transition: transform 300ms var(--spring); }
.brand__dot:nth-child(1) { left: 7px;  top: 8px;  opacity: .95; }
.brand__dot:nth-child(2) { left: 15px; top: 13px; opacity: .75; }
.brand__dot:nth-child(3) { left: 9px;  top: 19px; opacity: .55; }
.brand:hover .brand__dot:nth-child(1) { transform: translateX(5px); }
.brand:hover .brand__dot:nth-child(2) { transform: translateX(2px); }
.brand__word { font-size: 17px; font-weight: 700; letter-spacing: -.03em; display: flex; align-items: baseline; gap: 8px; }
.brand__en { font-size: 11px; font-weight: 600; letter-spacing: .06em; color: var(--muted); text-transform: uppercase; }

.nav { display: flex; align-items: center; gap: 4px; height: 100%; }
.nav__link {
  position: relative; display: inline-flex; align-items: center; height: 100%;
  padding: 0 14px; font-size: 14px; font-weight: 540; color: var(--muted);
  transition: color 160ms var(--ease-ui);
}
.nav__link::after {
  content: ""; position: absolute; left: 14px; right: 14px; bottom: 0;
  height: 2px; background: var(--action); border-radius: 2px 2px 0 0;
  transform: scaleX(0); transform-origin: left; transition: transform 240ms var(--ease);
}
.nav__link:hover { color: var(--ink); }
.nav__link:hover::after { transform: scaleX(1); }
.nav__link.router-link-active { color: var(--action); font-weight: 620; }
.nav__link.router-link-active::after { transform: scaleX(1); }

.topbar__end { margin-left: auto; }
.live { display: inline-flex; align-items: center; gap: 7px; font-size: var(--t-small); color: var(--muted); }
.live__dot { width: 7px; height: 7px; border-radius: 50%; background: var(--success); box-shadow: 0 0 0 4px rgba(47, 122, 90, 0.12); animation: pulse 2.6s ease-in-out infinite; }
@keyframes pulse { 0%, 100% { box-shadow: 0 0 0 3px rgba(47,122,90,.10); } 50% { box-shadow: 0 0 0 7px rgba(47,122,90,.04); } }

.footer { margin-top: auto; border-top: 1px solid var(--line); padding: var(--s-6) 0; }
.footer__inner { display: flex; justify-content: space-between; gap: 16px; font-size: var(--t-small); color: var(--muted); }

/* Route transition */
.page-enter-active, .page-leave-active { transition: opacity 220ms var(--ease), transform 260ms var(--ease); }
.page-enter-from { opacity: 0; transform: translateY(8px); }
.page-leave-to { opacity: 0; transform: translateY(-4px); }

@media (max-width: 860px) {
  .topbar__inner { gap: var(--s-4); }
  .brand__en, .topbar__end { display: none; }
  .nav__link { padding: 0 9px; font-size: 13px; }
  .nav__link::after { left: 9px; right: 9px; }
}
@media (max-width: 520px) {
  .brand__word { font-size: 15px; }
  .nav { gap: 0; }
  .nav__link { padding: 0 7px; font-size: 12px; }
}
</style>
