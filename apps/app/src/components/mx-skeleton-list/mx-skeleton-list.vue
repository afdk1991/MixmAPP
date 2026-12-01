<template>
  <!-- 统一骨架列表：收敛 6 个页面各自手写的 mx-skeleton 排版。
       type=card 用于商品网格，type=row 用于订单/收藏/研究历史行。 -->
  <view class="mx-skeleton-list" :class="`mx-skeleton-list--${type}`" aria-hidden="true">
    <view v-for="i in count" :key="i" class="mx-skeleton-list__item">
      <view v-if="type === 'card'" class="mx-skeleton mx-skeleton-list__cover" />
      <view v-else class="mx-skeleton mx-skeleton-list__thumb" />
      <view class="mx-skeleton-list__lines">
        <view class="mx-skeleton mx-skeleton-list__line mx-skeleton-list__line--title" />
        <view class="mx-skeleton mx-skeleton-list__line mx-skeleton-list__line--sub" />
        <view v-if="type === 'row'" class="mx-skeleton mx-skeleton-list__line mx-skeleton-list__line--meta" />
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    /** 骨架条目数，默认一屏可见量。 */
    count?: number;
    /** card = 商品卡网格；row = 信息行列表。 */
    type?: 'card' | 'row';
  }>(),
  { count: 4, type: 'row' },
);
</script>

<style scoped lang="scss">
.mx-skeleton-list {
  display: flex;
  flex-direction: column;
  gap: $sp-3;
}

.mx-skeleton-list--card {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: $sp-3;
}

.mx-skeleton-list__item {
  display: flex;
  gap: $sp-3;
  align-items: center;
}

.mx-skeleton-list--card .mx-skeleton-list__item {
  flex-direction: column;
  align-items: stretch;
}

.mx-skeleton-list__cover {
  width: 100%;
  height: 220rpx;
  border-radius: $r-card;
}

.mx-skeleton-list__thumb {
  flex: 0 0 auto;
  width: 120rpx;
  height: 120rpx;
  border-radius: $r-control;
}

.mx-skeleton-list__lines {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: $sp-2;
  min-width: 0;
}

.mx-skeleton-list__line {
  height: 24rpx;
  border-radius: 6rpx;
}

.mx-skeleton-list__line--title {
  width: 72%;
}

.mx-skeleton-list__line--sub {
  width: 46%;
}

.mx-skeleton-list__line--meta {
  width: 30%;
}
</style>
