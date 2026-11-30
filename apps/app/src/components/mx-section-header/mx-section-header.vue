<template>
  <view class="mx-section-header" :class="[`mx-section-header--${align}`, { 'mx-section-header--with-action': hasAction }]">
    <view class="mx-section-header__main">
      <text v-if="title" class="mx-section-header__title">{{ title }}</text>
      <text v-if="hint" class="mx-section-header__hint">{{ hint }}</text>
    </view>
    <view v-if="hasAction" class="mx-section-header__action">
      <slot name="action" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    title?: string;
    hint?: string;
    align?: 'start' | 'center';
  }>(),
  {
    title: '',
    hint: '',
    align: 'start',
  },
);

const actionSlot = defineSlots<{ action: () => unknown }>();
const hasAction = computed(() => Boolean(actionSlot.action));
</script>

<style scoped lang="scss">
.mx-section-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: $sp-2;
  padding: 0 0 $sp-2;
}

.mx-section-header--center {
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.mx-section-header__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 4rpx;
}

.mx-section-header--center .mx-section-header__main {
  align-items: center;
}

.mx-section-header__title {
  font-family: $font-body;
  font-size: $fs-h3;
  font-weight: 600;
  line-height: $lh-snug;
  color: $ink;
}

.mx-section-header__hint {
  font-family: $font-body;
  font-size: $fs-micro;
  line-height: $lh-body;
  color: $ink-3;
}

.mx-section-header__action {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: $sp-2;
}
</style>
