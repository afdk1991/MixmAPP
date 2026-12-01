<template>
  <!-- 统一模式切换 tabs：登录/注册/注销三处近似 .mode-tab 的收敛实现。
       内置 44px 最小热区、tablist/tab 语义与 aria-selected，顺带解决 C2/C8/C10。 -->
  <view class="mx-mode-tabs" role="tablist" :aria-label="label">
    <view
      v-for="option in options"
      :key="String(option.value)"
      class="mx-mode-tabs__tab mx-tap-target"
      :class="{ 'mx-mode-tabs__tab--on': option.value === modelValue }"
      role="tab"
      :aria-selected="option.value === modelValue ? 'true' : 'false'"
      :aria-label="option.label"
      hover-class="is-press"
      @tap="onSelect(option.value)"
    >
      <text class="mx-mode-tabs__label">{{ option.label }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
interface MxModeTabOption {
  value: string;
  label: string;
}

const props = withDefaults(
  defineProps<{
    modelValue: string;
    options: MxModeTabOption[];
    /** 整组 tab 的无障碍名称。 */
    label?: string;
  }>(),
  { label: '切换模式' },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  change: [value: string];
}>();

function onSelect(value: string): void {
  if (value === props.modelValue) return;
  emit('update:modelValue', value);
  emit('change', value);
}
</script>

<style scoped lang="scss">
.mx-mode-tabs {
  display: flex;
  align-items: stretch;
  gap: $sp-2;
}

.mx-mode-tabs__tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: $r-control;
  border: 1rpx solid $paper-3;
  background: $shell;
}

.mx-mode-tabs__tab--on {
  border-color: $brand-deep;
  background: $brand-soft;
}

.mx-mode-tabs__label {
  font-family: $font-body;
  font-size: $fs-body;
  line-height: $lh-body;
  color: $ink-2;
}

.mx-mode-tabs__tab--on .mx-mode-tabs__label {
  font-weight: 600;
  color: $brand-deep;
}
</style>
