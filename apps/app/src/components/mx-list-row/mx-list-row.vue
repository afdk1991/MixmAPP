<template>
  <view
    class="mx-list-row"
    :class="{ 'mx-list-row--danger': danger, 'mx-list-row--disabled': disabled }"
    hover-class="is-press"
    :role="disabled ? undefined : 'button'"
    :aria-disabled="disabled || undefined"
    @tap="onSelect"
  >
    <view class="mx-list-row__main">
      <text class="mx-list-row__title">{{ title }}</text>
      <text v-if="hint" class="mx-list-row__hint">{{ hint }}</text>
    </view>

    <view v-if="hasAction" class="mx-list-row__action">
      <slot name="action" />
    </view>

    <view v-else-if="value" class="mx-list-row__value">
      <text class="mx-list-row__value-text">{{ value }}</text>
    </view>

    <text v-if="arrow" class="mx-list-row__arrow" aria-hidden="true">›</text>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    title: string;
    hint?: string;
    value?: string;
    arrow?: boolean;
    danger?: boolean;
    disabled?: boolean;
  }>(),
  {
    hint: '',
    value: '',
    arrow: false,
    danger: false,
    disabled: false,
  },
);

const emit = defineEmits<{ select: [] }>();
const actionSlot = defineSlots<{ action: () => unknown }>();
const hasAction = computed(() => Boolean(actionSlot.action));

function onSelect(): void {
  if (props.disabled) return;
  emit('select');
}
</script>

<style scoped lang="scss">
.mx-list-row {
  display: flex;
  align-items: center;
  gap: $sp-3;
  min-height: 96rpx;
  padding: $sp-3 $sp-4;
  border-bottom: 1rpx solid $paper-3;
  background: $shell;
}

.mx-list-row__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 4rpx;
}

.mx-list-row__title {
  font-family: $font-body;
  font-size: $fs-body;
  font-weight: 600;
  line-height: $lh-snug;
  color: $ink;
}

.mx-list-row__hint {
  font-family: $font-body;
  font-size: $fs-micro;
  line-height: $lh-body;
  color: $ink-3;
}

.mx-list-row__value {
  flex: 0 0 auto;
  max-width: 260rpx;
}

.mx-list-row__value-text {
  font-family: $font-mono;
  font-size: $fs-micro;
  line-height: $lh-body;
  color: $ink-3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mx-list-row__action {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: $sp-2;
}

.mx-list-row__arrow {
  flex: 0 0 auto;
  font-family: $font-body;
  font-size: 32rpx;
  line-height: 1;
  color: $ink-4;
}

.mx-list-row--danger .mx-list-row__title {
  color: $signal;
}

.mx-list-row--disabled {
  opacity: 0.48;
}
</style>
