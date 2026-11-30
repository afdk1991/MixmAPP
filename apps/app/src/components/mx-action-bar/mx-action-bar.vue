<template>
  <view class="mx-action-bar" :class="{ 'mx-action-bar--tab': variant === 'tab' }">
    <slot name="before" />

    <view v-if="secondaryText" class="mx-action-bar__side">
      <view
        class="mx-action-bar__button mx-action-bar__button--ghost"
        :class="{ 'is-disabled': secondaryDisabled }"
        hover-class="is-press"
        :role="secondaryDisabled ? undefined : 'button'"
        @tap="onSecondary"
      >
        <text class="mx-action-bar__button-text">{{ secondaryText }}</text>
      </view>
    </view>

    <view class="mx-action-bar__side">
      <view
        class="mx-action-bar__button"
        :class="[
          `mx-action-bar__button--${primaryKind}`,
          { 'is-disabled': primaryDisabled },
        ]"
        hover-class="is-press"
        :role="primaryDisabled ? undefined : 'button'"
        @tap="onPrimary"
      >
        <text class="mx-action-bar__button-text">{{ primaryText }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'tab';
    primaryText?: string;
    secondaryText?: string;
    primaryDisabled?: boolean;
    secondaryDisabled?: boolean;
    primaryKind?: 'primary' | 'danger';
  }>(),
  {
    variant: 'default',
    primaryText: '',
    secondaryText: '',
    primaryDisabled: false,
    secondaryDisabled: false,
    primaryKind: 'primary',
  },
);

const emit = defineEmits<{
  primary: [];
  secondary: [];
}>();

function onPrimary(): void {
  if (props.primaryDisabled) return;
  emit('primary');
}

function onSecondary(): void {
  if (props.secondaryDisabled) return;
  emit('secondary');
}
</script>

<style scoped lang="scss">
.mx-action-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  gap: $sp-3;
  padding: 12rpx $sp-3 calc(12rpx + var(--mx-safe-bottom));
  background: $shell;
  border-top: 1rpx solid $paper-3;
  box-shadow: $shadow-bar;
}

.mx-action-bar--tab {
  padding-bottom: calc(12rpx + var(--mx-tabbar-h) + var(--mx-safe-bottom));
}

.mx-action-bar__side {
  display: flex;
  flex: 1;
  align-items: center;
  gap: $sp-2;
}

.mx-action-bar__side:first-child {
  flex: 0 1 auto;
}

.mx-action-bar__button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 76rpx;
  padding: 0 $sp-4;
  border: 0;
  border-radius: $r-pill;
  font-family: $font-body;
}

.mx-action-bar__button--primary {
  background: $brand-deep;
}

.mx-action-bar__button--danger {
  background: $signal;
}

.mx-action-bar__button--ghost {
  border: 1rpx solid $line-strong;
  background: transparent;
}

.mx-action-bar__button-text {
  font-size: $fs-body;
  font-weight: 600;
  line-height: 1.2;
}

.mx-action-bar__button--primary .mx-action-bar__button-text,
.mx-action-bar__button--danger .mx-action-bar__button-text {
  color: $on-solid;
}

.mx-action-bar__button--ghost .mx-action-bar__button-text {
  color: $ink-2;
}

.mx-action-bar__button.is-disabled {
  opacity: 0.48;
}
</style>
