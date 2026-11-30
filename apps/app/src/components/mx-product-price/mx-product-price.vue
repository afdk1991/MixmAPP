<template>
  <view class="mx-product-price">
    <view v-if="isInquiry" class="mx-product-price__inquiry">
      <text class="mx-product-price__inquiry-main">询价</text>
      <text class="mx-product-price__inquiry-sub">联系报价</text>
    </view>

    <view v-else-if="isGated" class="mx-product-price__gated">
      <text class="mx-product-price__gated-text">{{ LOGIN_VISIBLE_TEXT }}</text>
    </view>

    <view v-else class="mx-product-price__main">
      <text class="mx-product-price__cur">¥</text>
      <text class="mx-product-price__amount">{{ amount }}</text>
      <text v-if="unitLabel" class="mx-product-price__unit">{{ unitLabel }}</text>
      <text v-if="oldPrice" class="mx-product-price__old">¥{{ oldPrice }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  LOGIN_VISIBLE_TEXT,
  isInquiryProduct,
  isLoginGated,
  listPriceText,
  priceText,
  priceUnitLabel,
  type MallProductDto,
} from '../../api/mall';

const props = defineProps<{ product: MallProductDto }>();

const isInquiry = computed(() => isInquiryProduct(props.product));
const isGated = computed(() => !isInquiry.value && isLoginGated(props.product));
const amount = computed(() => listPriceText(props.product));
const unitLabel = computed(() => priceUnitLabel(props.product));
const oldPrice = computed(() =>
  props.product.originalPriceFen && props.product.originalPriceFen > 0
    ? priceText(props.product.originalPriceFen)
    : '',
);
</script>

<style scoped lang="scss">
.mx-product-price {
  display: flex;
  align-items: baseline;
  min-height: 40rpx;
}

.mx-product-price__main {
  display: flex;
  align-items: baseline;
  gap: 4rpx;
}

.mx-product-price__cur,
.mx-product-price__amount {
  font-family: $font-mono;
  color: $acc-4;
  font-weight: 600;
}

.mx-product-price__cur {
  font-size: $fs-micro;
}

.mx-product-price__amount {
  font-size: $fs-h3;
  line-height: $lh-tight;
}

.mx-product-price__unit,
.mx-product-price__old {
  font-family: $font-mono;
  font-size: $fs-micro;
  color: $ink-3;
}

.mx-product-price__old {
  text-decoration: line-through;
}

.mx-product-price__inquiry {
  display: flex;
  flex-direction: column;
  gap: 2rpx;
}

.mx-product-price__inquiry-main {
  font-family: $font-body;
  font-size: $fs-h3;
  font-weight: 600;
  line-height: $lh-tight;
  color: $ink-2;
}

.mx-product-price__inquiry-sub,
.mx-product-price__gated-text {
  font-family: $font-body;
  font-size: $fs-micro;
  color: $ink-3;
}

.mx-product-price__gated-text {
  font-family: $font-mono;
}
</style>
