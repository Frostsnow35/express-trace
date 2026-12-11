<template>
  <div class="wrap">
    <header class="page-head">
      <div>
        <div class="eyebrow">订单管理 / 新建</div>
        <h1 class="page-head__title">录入新订单</h1>
        <p class="page-head__sub muted">填写寄收件信息与包裹信息，提交后自动生成订单编号。</p>
      </div>
    </header>

    <form class="form-grid" @submit.prevent="submit" novalidate>
      <section class="card card--pad form-card">
        <div class="form-card__head">
          <div class="form-card__index mono">01</div>
          <div><div class="card__title">寄件人</div><div class="card__sub">包裹的发出方</div></div>
        </div>
        <PartyFields v-model="form.sender" :errors="errors" prefix="sender" />
      </section>

      <section class="card card--pad form-card">
        <div class="form-card__head">
          <div class="form-card__index mono">02</div>
          <div><div class="card__title">收件人</div><div class="card__sub">包裹的送达方</div></div>
        </div>
        <PartyFields v-model="form.receiver" :errors="errors" prefix="receiver" />
      </section>

      <section class="card card--pad form-card form-card--wide">
        <div class="form-card__head">
          <div class="form-card__index mono">03</div>
          <div><div class="card__title">包裹信息</div><div class="card__sub">重量、件数与品类</div></div>
        </div>
        <div class="pkg-grid">
          <div class="field">
            <label class="field__label">重量 (kg) <span class="req">*</span></label>
            <input v-model.number="form.package.weight_kg" type="number" step="0.1" min="0" class="input" placeholder="0.0" />
            <span v-if="errors['package.weight_kg']" class="field__error">{{ errors['package.weight_kg'] }}</span>
          </div>
          <div class="field">
            <label class="field__label">件数 <span class="req">*</span></label>
            <input v-model.number="form.package.quantity" type="number" min="1" class="input" placeholder="1" />
            <span v-if="errors['package.quantity']" class="field__error">{{ errors['package.quantity'] }}</span>
          </div>
          <div class="field">
            <label class="field__label">品类 <span class="req">*</span></label>
            <input v-model.trim="form.package.category" class="input" placeholder="如：日用品 / 文件" />
            <span v-if="errors['package.category']" class="field__error">{{ errors['package.category'] }}</span>
          </div>
          <div class="field">
            <label class="field__label">备注</label>
            <input v-model.trim="form.package.remark" class="input" placeholder="选填" />
          </div>
        </div>
      </section>

      <div v-if="error" class="alert form-alert">{{ error }}</div>

      <div class="form-actions">
        <RouterLink to="/orders" class="btn btn--secondary">取消</RouterLink>
        <button type="submit" class="btn btn--primary" :disabled="loading">
          {{ loading ? '提交中…' : '提交并查看订单 →' }}
        </button>
      </div>
    </form>

    <Teleport to="body">
      <Transition name="fade">
        <div v-if="created" class="modal-layer" @click.self="created = null">
          <div class="modal card" role="dialog" aria-modal="true" aria-label="创建成功">
            <div class="modal__icon">✓</div>
            <h2 class="modal__title">订单已创建</h2>
            <p class="modal__text muted">单号 <strong class="mono">{{ created.order_no }}</strong> 已生成，初始状态为「已创建」。</p>
            <div class="modal__actions">
              <RouterLink :to="`/orders/${created.order_no}`" class="btn btn--primary" @click="created = null">查看订单详情 →</RouterLink>
              <button class="btn btn--secondary" @click="created = null">继续录入</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, reactive } from "vue";
import { RouterLink } from "vue-router";
import { ordersApi } from "../api/orders.js";
import PartyFields from "../components/PartyFields.vue";

const blankParty = () => ({ name: "", phone: "", address: "" });
const form = reactive({
  sender: blankParty(), receiver: blankParty(),
  package: { weight_kg: null, quantity: 1, category: "", remark: "" }
});
const errors = reactive({});
const error = ref("");
const loading = ref(false);
const created = ref(null);

function validate() {
  Object.keys(errors).forEach((k) => delete errors[k]);
  for (const [prefix, label] of [["sender", "寄件人"], ["receiver", "收件人"]]) {
    for (const f of ["name", "phone", "address"]) {
      if (!form[prefix][f]?.trim()) errors[`${prefix}.${f}`] = `请填写${label}${f === 'name' ? '姓名' : f === 'phone' ? '电话' : '地址'}`;
    }
  }
  if (!(form.package.weight_kg > 0)) errors["package.weight_kg"] = "重量必须大于 0";
  if (!Number.isInteger(form.package.quantity) || form.package.quantity < 1) errors["package.quantity"] = "件数必须为正整数";
  if (!form.package.category?.trim()) errors["package.category"] = "请填写品类";
  return Object.keys(errors).length === 0;
}

async function submit() {
  error.value = "";
  if (!validate()) { error.value = "请检查标红的字段"; return; }
  loading.value = true;
  try {
    created.value = await ordersApi.create({
      sender: { ...form.sender },
      receiver: { ...form.receiver },
      package: { ...form.package }
    });
  } catch (e) {
    error.value = e.message || "提交失败";
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.page-head { margin-bottom: var(--s-7); }
.page-head__title { font-size: var(--t-h1); margin-top: var(--s-3); letter-spacing: -.04em; }
.page-head__sub { margin-top: 8px; font-size: 15px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-5); }
.form-card--wide { grid-column: 1 / -1; }
.form-card__head { display: flex; align-items: center; gap: 14px; margin-bottom: var(--s-5); }
.form-card__index { font-size: 12px; font-weight: 700; color: var(--action); background: var(--action-soft); width: 32px; height: 32px; display: grid; place-items: center; border-radius: 9px; }
.pkg-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--s-4); }
.req { color: var(--danger); }
.form-alert { grid-column: 1 / -1; }
.form-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: var(--s-3); padding-top: var(--s-4); border-top: 1px solid var(--line); }

.modal-layer { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: rgba(22,32,43,.3); backdrop-filter: blur(4px); padding: 24px; }
.modal { width: min(440px, 100%); padding: var(--s-7); text-align: center; box-shadow: var(--shadow-lg); }
.modal__icon { width: 56px; height: 56px; margin: 0 auto var(--s-5); border-radius: 18px; background: var(--success); color: #fff; display: grid; place-items: center; font-size: 26px; font-weight: 700; }
.modal__title { font-size: 24px; }
.modal__text { margin-top: 12px; font-size: 15px; }
.modal__text strong { color: var(--ink); }
.modal__actions { display: flex; gap: var(--s-3); justify-content: center; margin-top: var(--s-6); }
.fade-enter-active, .fade-leave-active { transition: opacity 220ms var(--ease); }
.fade-enter-active .modal, .fade-leave-active .modal { transition: transform 320ms var(--spring); }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.fade-enter-from .modal, .fade-leave-to .modal { transform: translateY(16px) scale(.97); }

@media (max-width: 800px) { .form-grid { grid-template-columns: 1fr; } .pkg-grid { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 480px) { .pkg-grid { grid-template-columns: 1fr; } .form-actions { flex-direction: column-reverse; } .form-actions .btn { width: 100%; } }
</style>
