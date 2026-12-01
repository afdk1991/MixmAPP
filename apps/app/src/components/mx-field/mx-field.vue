<template>
  <view class="mx-field" :class="{ 'mx-field--error': Boolean(error), 'mx-field--disabled': disabled }">
    <text v-if="label" class="mx-field__label">{{ label }}</text>

    <view class="mx-field__control" :class="{ 'mx-field__control--multiline': multiline }">
      <textarea
        v-if="multiline"
        :value="modelValue"
        class="mx-field__input mx-field__textarea"
        :placeholder="placeholder"
        placeholder-class="mx-field__placeholder"
        :disabled="disabled"
        :autocomplete="autocomplete"
        :maxlength="maxlength"
        :auto-height="true"
        :aria-label="label"
        @input="onInput"
        @confirm="onEnter"
      />
      <input
        v-else
        :value="modelValue"
        class="mx-field__input"
        :type="type"
        :password="password"
        :placeholder="placeholder"
        placeholder-class="mx-field__placeholder"
        :disabled="disabled"
        :autocomplete="autocomplete"
        :maxlength="maxlength"
        :confirm-type="confirmType"
        :aria-label="label"
        @input="onInput"
        @confirm="onEnter"
      />
    </view>

    <text v-if="error" class="mx-field__error">{{ error }}</text>
    <text v-else-if="hint" class="mx-field__hint">{{ hint }}</text>
  </view>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    label: string;
    modelValue: string;
    type?: string;
    /** 密码输入：小程序端不认 type=password，用独立的 password 属性保证多端生效。 */
    password?: boolean;
    placeholder?: string;
    error?: string;
    hint?: string;
    disabled?: boolean;
    multiline?: boolean;
    autocomplete?: string;
    maxlength?: number;
    confirmType?: string;
  }>(),
  {
    type: 'text',
    password: false,
    placeholder: '',
    error: '',
    hint: '',
    disabled: false,
    multiline: false,
    autocomplete: 'off',
    maxlength: 140,
    confirmType: 'done',
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  enter: [];
}>();

function onInput(event: unknown): void {
  const next = event as { detail?: { value?: string }; target?: { value?: string } };
  emit('update:modelValue', next?.detail?.value ?? next?.target?.value ?? '');
}

function onEnter(): void {
  if (props.disabled) return;
  emit('enter');
}
</script>

<style scoped lang="scss">
.mx-field {
  display: flex;
  flex-direction: column;
  gap: $sp-1;
}

.mx-field__label {
  font-family: $font-body;
  font-size: $fs-micro;
  font-weight: 600;
  line-height: $lh-snug;
  color: $ink-2;
}

.mx-field__control {
  display: flex;
  align-items: center;
  min-height: 72rpx;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
  background: $shell;
  padding: 0 $sp-3;
}

.mx-field__control--multiline {
  align-items: flex-start;
  padding-top: $sp-2;
  padding-bottom: $sp-2;
}

.mx-field__input {
  width: 100%;
  border: 0;
  background: transparent;
  font-family: $font-body;
  font-size: $fs-body;
  line-height: $lh-body;
  color: $ink;
  outline: none;
}

.mx-field__textarea {
  min-height: 96rpx;
}

.mx-field__placeholder {
  color: $ink-4;
}

.mx-field__error,
.mx-field__hint {
  font-family: $font-body;
  font-size: $fs-xs;
  line-height: $lh-body;
}

.mx-field__error {
  color: $signal;
}

.mx-field__hint {
  color: $ink-3;
}

.mx-field--error .mx-field__control {
  border-color: $signal;
  background: $signal-soft;
}

.mx-field--disabled .mx-field__control {
  background: $paper-2;
  opacity: 0.72;
}
</style>
