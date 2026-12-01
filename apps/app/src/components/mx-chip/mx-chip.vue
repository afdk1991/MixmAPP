<template>
  <view
    class="mx-chip"
    :class="[
      `mx-chip--${tone}`,
      { 'mx-chip--active': active, 'mx-chip--disabled': disabled },
    ]"
    hover-class="is-press"
    :role="disabled ? undefined : 'button'"
    :aria-pressed="disabled ? undefined : active"
    :aria-disabled="disabled || undefined"
    @tap="onSelect"
  >
    <text class="mx-chip__label">{{ label }}</text>
    <slot />
  </view>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    label: string;
    active?: boolean;
    disabled?: boolean;
    tone?: 'default' | 'brand' | 'danger';
  }>(),
  {
    active: false,
    disabled: false,
    tone: 'default',
  },
);

const emit = defineEmits<{ select: [] }>();

function onSelect(): void {
  if (props.disabled) return;
  emit('select');
}
</script>

<style scoped lang="scss">
.mx-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  min-height: 88rpx;
  min-width: 88rpx;
  padding: 0 $sp-3;
  border: 1rpx solid $paper-3;
  border-radius: $r-pill;
  background: $shell;
  transition: background-color $dur-base ease, border-color $dur-base ease, opacity $dur-base ease;
}

.mx-chip__label {
  font-family: $font-body;
  font-size: $fs-micro;
  line-height: 1.2;
  color: $ink-2;
  white-space: nowrap;
}

.mx-chip--active {
  border-color: transparent;
  background: $brand-soft;
}

.mx-chip--active .mx-chip__label {
  color: $brand-deep;
  font-weight: 600;
}

.mx-chip--danger.mx-chip--active {
  background: $signal-soft;
}

.mx-chip--danger.mx-chip--active .mx-chip__label {
  color: $signal;
}

.mx-chip--disabled {
  opacity: 0.48;
}

.mx-chip--disabled .mx-chip__label {
  color: $ink-4;
}
</style>
