<template>
  <!-- 全站统一图片容器：lazy-load + @error 兜底，避免运营位/头像出现破图。
       图标与占位色全部走 mx-icon / 主题令牌，深浅两套主题自动跟随。 -->
  <view class="mx-image" :class="{ 'mx-image--empty': !src }">
    <image
      v-if="src && !broken"
      class="mx-image__img"
      :src="src"
      :mode="mode"
      :lazy-load="lazyLoad"
      :aria-hidden="label ? undefined : 'true'"
      :aria-label="label || undefined"
      @error="onError"
      @load="onLoad"
    />
    <view
      v-else
      class="mx-image__fallback"
      :role="label || fallbackText ? 'img' : undefined"
      :aria-label="label || fallbackText || undefined"
      :aria-hidden="label || fallbackText ? undefined : 'true'"
    >
      <mx-icon :name="fallbackIcon" :size="iconSize" tone="ink2" />
      <text v-if="fallbackText" class="mx-image__fallback-text">{{ fallbackText }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    /** 图片地址；空串直接渲染占位，不发请求。 */
    src?: string;
    mode?: 'aspectFill' | 'aspectFit' | 'widthFix' | 'scaleToFill';
    lazyLoad?: boolean;
    /** 占位图标：box 无图商品 / user 头像 / bag 商城 / cart 购物车 / receipt 订单 / bookmark 收藏 */
    fallbackIcon?: 'bag' | 'cart' | 'receipt' | 'bookmark' | 'box' | 'user';
    iconSize?: number;
    fallbackText?: string;
    /** 独立表意标签（无障碍）；不传时占位图标对辅助技术隐藏。 */
    label?: string;
  }>(),
  {
    src: '',
    mode: 'aspectFill',
    lazyLoad: true,
    fallbackIcon: 'box',
    iconSize: 56,
    fallbackText: '',
    label: '',
  },
);

const emit = defineEmits<{
  error: [src: string];
  load: [];
}>();

const broken = ref(false);

// src 变化（换商品 / 刷新头像）时重置错误态，否则一次失败会永久占位。
watch(
  () => props.src,
  () => {
    broken.value = false;
  },
);

function onError(): void {
  broken.value = true;
  emit('error', props.src);
}

function onLoad(): void {
  emit('load');
}
</script>

<style scoped lang="scss">
.mx-image {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: $paper-2;
}

.mx-image__img {
  display: block;
  width: 100%;
  height: 100%;
}

.mx-image__fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: $sp-1;
  width: 100%;
  height: 100%;
  min-height: 88rpx;
}

.mx-image__fallback-text {
  font-family: $font-body;
  font-size: $fs-xs;
  line-height: $lh-body;
  color: $ink-3;
}
</style>
