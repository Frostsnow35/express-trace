<template>
  <div class="party">
    <div class="field">
      <label class="field__label">姓名 <span class="req">*</span></label>
      <input :value="modelValue.name" class="input" placeholder="收件 / 寄件人姓名"
             @input="update('name', $event.target.value)" />
      <span v-if="errors[`${prefix}.name`]" class="field__error">{{ errors[`${prefix}.name`] }}</span>
    </div>
    <div class="field">
      <label class="field__label">电话 <span class="req">*</span></label>
      <input :value="modelValue.phone" class="input" placeholder="联系电话"
             @input="update('phone', $event.target.value)" />
      <span v-if="errors[`${prefix}.phone`]" class="field__error">{{ errors[`${prefix}.phone`] }}</span>
    </div>
    <div class="field party__wide">
      <label class="field__label">地址 <span class="req">*</span></label>
      <textarea :value="modelValue.address" class="textarea" placeholder="省市区 + 详细地址"
                @input="update('address', $event.target.value)"></textarea>
      <span v-if="errors[`${prefix}.address`]" class="field__error">{{ errors[`${prefix}.address`] }}</span>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: { type: Object, required: true },
  errors: { type: Object, default: () => ({}) },
  prefix: { type: String, required: true }
});
const emit = defineEmits(["update:modelValue"]);
function update(field, value) {
  emit("update:modelValue", { ...props.modelValue, [field]: value });
}
</script>

<style scoped>
.party { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-4); }
.party__wide { grid-column: 1 / -1; }
.req { color: var(--danger); }
</style>
