<template>
  <view v-if="status" class="mx-product-status" :class="`mx-product-status--${kind}`">
    <text class="mx-product-status__label">{{ status }}</text>
    <text v-if="notice" class="mx-product-status__notice">{{ notice }}</text>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  INQUIRY_NOTICE,
  isBulkStock,
  LOGIN_VISIBLE_TEXT,
  OUT_OF_STOCK_NOTICE,
  STOCK_UNCONFIRMED_NOTICE,
  isInquiryProduct,
  isLoginGated,
  isOutOfStock,
  isStockUnconfirmed,
  type MallProductDto,
} from '../../api/mall';

type StatusKind = 'inquiry' | 'gated' | 'oos' | 'pending' | 'available';

const props = defineProps<{ product: MallProductDto }>();

const status = computed<string>(() => {
  if (isInquiryProduct(props.product)) return '询价待报';
  if (isLoginGated(props.product)) return LOGIN_VISIBLE_TEXT;
  if (isOutOfStock(props.product)) return '缺货';
  if (isStockUnconfirmed(props.product)) return '货源待确认';
  return isBulkStock(props.product.stock) ? '现货' : `在售 · 余 ${props.product.stock}`;
});

const kind = computed<StatusKind>(() => {
  if (isInquiryProduct(props.product)) return 'inquiry';
  if (isLoginGated(props.product)) return 'gated';
  if (isOutOfStock(props.product)) return 'oos';
  if (isStockUnconfirmed(props.product)) return 'pending';
  return 'available';
});

const notice = computed<string>(() => {
  if (kind.value === 'inquiry') return INQUIRY_NOTICE;
  if (kind.value === 'gated') return '登录后查看价格与库存';
  if (kind.value === 'oos') return OUT_OF_STOCK_NOTICE;
  if (kind.value === 'pending') return STOCK_UNCONFIRMED_NOTICE;
  return '';
});
</script>

<style scoped lang="scss">
.mx-product-status {
  display: inline-flex;
  flex-direction: column;
  gap: 2rpx;
  max-width: 100%;
}

.mx-product-status__label {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  min-height: 36rpx;
  padding: 0 $sp-2;
  border-radius: $r-pill;
  font-family: $font-mono;
  font-size: $fs-xs;
  line-height: 1.2;
}

.mx-product-status__notice {
  font-family: $font-body;
  font-size: $fs-xs;
  line-height: $lh-body;
  color: $ink-3;
}

.mx-product-status--inquiry .mx-product-status__label {
  background: $brand-soft;
  color: $brand-deep;
}

.mx-product-status--gated .mx-product-status__label {
  background: $paper-2;
  color: $ink-3;
}

.mx-product-status--oos .mx-product-status__label {
  background: $signal-soft;
  color: $signal;
}

.mx-product-status--pending .mx-product-status__label {
  background: $amber-soft;
  color: $amber;
}

.mx-product-status--available .mx-product-status__label {
  background: $brand-wash;
  color: $acc-6;
}
</style>
