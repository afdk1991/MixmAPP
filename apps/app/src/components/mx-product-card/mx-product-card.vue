<template>
  <view
    class="mx-product-card"
    role="button"
    :aria-label="product.title"
    hover-class="mx-product-card--press"
    @tap="emit('open')"
  >
    <view class="mx-product-card__cover">
      <image
        v-if="cover && !broken.has(product.id)"
        class="mx-product-card__image"
        :src="cover"
        mode="aspectFill"
        lazy-load
        @error="markBroken"
      />
      <view v-else class="mx-product-card__placeholder" :style="placeholderStyle">
        <view class="mx-product-card__ring" />
        <view class="mx-product-card__mark">
          <mx-icon name="box" :size="56" tone="ink2" :on-tint="coverTint(product)" />
        </view>
      </view>

      <text v-if="product.brand" class="mx-product-card__brand mono">{{ product.brand }}</text>

      <view
        v-if="showFavorite"
        class="mx-product-card__favorite"
        :class="{ 'mx-product-card__favorite--on': favorited }"
        role="button"
        :aria-label="favorited ? '取消收藏' : '收藏'"
        :aria-pressed="favorited"
        hover-class="is-press"
        @tap.stop="emit('favorite')"
      >
        <text class="mx-product-card__favorite-text mono">{{ favorited ? '★' : '☆' }}</text>
      </view>

      <view
        v-if="showAdd && !isOutOfStock(product)"
        class="mx-product-card__add"
        :class="{ 'mx-product-card__add--inquiry': isInquiryProduct(product) }"
        role="button"
        :aria-label="isInquiryProduct(product) ? '咨询报价' : '加入购物车'"
        hover-class="is-press"
        @tap.stop="emit('add')"
      >
        <text class="mx-product-card__add-text mono">{{ isInquiryProduct(product) ? '询' : '+' }}</text>
      </view>
    </view>

    <view class="mx-product-card__info">
      <text class="mx-product-card__name">{{ product.title }}</text>
      <text v-if="meta" class="mx-product-card__sub">{{ meta }}</text>
      <text v-if="spec" class="mx-product-card__spec mono">{{ spec }}</text>

      <view class="mx-product-card__foot">
        <mx-product-price v-if="!locked" :product="product" />
        <text
          v-else
          class="mx-product-card__locked mono"
          role="button"
          aria-label="登录后查看价格与库存"
          @tap.stop="emit('login')"
        >
          价格与库存 {{ LOGIN_VISIBLE_TEXT }}
        </text>
        <view v-if="pack" class="mx-product-card__pack mono">{{ pack }}</view>
      </view>

      <view v-if="!inquiry && !locked" class="mx-product-card__thousand">
        <text v-if="baseThousand" class="mx-product-card__thousand-item mono">千支面价 ¥{{ baseThousand }}</text>
        <text v-if="discountText" class="mx-product-card__thousand-item mono">{{ discountText }}% 折扣</text>
        <text v-if="discountThousand" class="mx-product-card__thousand-item mx-product-card__thousand-item--strong mono">
          折后千支 ¥{{ discountThousand }}
        </text>
      </view>

      <mx-product-status v-if="!locked" :product="product" />
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import MxIcon from '../mx-icon/mx-icon.vue';
import MxProductPrice from '../mx-product-price/mx-product-price.vue';
import MxProductStatus from '../mx-product-status/mx-product-status.vue';
import {
  breadcrumbLabel,
  isInquiryProduct,
  isLoginGated,
  isOutOfStock,
  LOGIN_VISIBLE_TEXT,
  packLabel,
  perThousandBaseYuan,
  perThousandDiscountYuan,
  specEntries,
  yuanText,
  type MallProductDto,
} from '../../api/mall';
import { coverTint, placeholderArt, productCover } from '../../api/client';

const props = withDefaults(
  defineProps<{
    product: MallProductDto;
    favorited?: boolean;
    showFavorite?: boolean;
    showAdd?: boolean;
  }>(),
  {
    favorited: false,
    showFavorite: true,
    showAdd: true,
  },
);

const emit = defineEmits<{
  open: [];
  favorite: [];
  add: [];
  login: [];
}>();

const broken = ref(new Set<string>());

const inquiry = computed(() => isInquiryProduct(props.product));
const locked = computed(() => !inquiry.value && isLoginGated(props.product));
const cover = computed(() => productCover(props.product));
const meta = computed(() => breadcrumbLabel(props.product.categoryPath) || props.product.subtitle || '');
const spec = computed(() =>
  specEntries(props.product.specs)
    .slice(0, 2)
    .map(([key, value]) => `${key} ${value}`)
    .join(' · '),
);
const pack = computed(() => packLabel(props.product));
const baseThousand = computed(() => yuanText(perThousandBaseYuan(props.product)));
const discountText = computed(() => {
  const pct = props.product.discountPct;
  return pct != null && pct > 0 ? String(pct) : '';
});
const discountThousand = computed(() => yuanText(perThousandDiscountYuan(props.product)));
const placeholderStyle = computed(() => {
  const art = placeholderArt(props.product);
  const tint = coverTint(props.product);
  if (art) {
    return {
      backgroundImage: `url("${art}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundColor: tint || 'var(--mx-brand)',
    };
  }
  return tint ? { background: tint } : {};
});

function markBroken(): void {
  broken.value.add(props.product.id);
}

</script>

<style scoped lang="scss">
.mx-product-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: $shell;
  border: 0;
  border-radius: $r-card;
  box-shadow: $shadow-card;
  transition: transform 0.16s ease;
}

.mx-product-card--press {
  opacity: 0.72;
}

.mx-product-card__cover {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 320rpx;
  overflow: hidden;
  background: $paper-2;
}

.mx-product-card__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.mx-product-card__placeholder {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.mx-product-card__ring {
  position: absolute;
  top: 46rpx;
  left: 50%;
  width: 210rpx;
  height: 210rpx;
  margin-left: -105rpx;
  border: 1rpx solid $acc-3;
  border-radius: 50%;
  opacity: 0.35;
}

.mx-product-card__mark {
  position: relative;
  z-index: 2;
  display: flex;
}

.mx-product-card__brand {
  position: absolute;
  top: 16rpx;
  left: 16rpx;
  z-index: 2;
  max-width: 62%;
  padding: 6rpx 14rpx;
  overflow: hidden;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $ink;
  background: $shell;
  border-radius: $r-pill;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mx-product-card__favorite {
  position: absolute;
  top: 12rpx;
  right: 12rpx;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 88rpx;
  height: 88rpx;
  border-radius: 50%;
  background: $shell;
}

.mx-product-card__favorite-text {
  font-size: 28rpx;
  color: $ink-3;
}

.mx-product-card__favorite--on .mx-product-card__favorite-text {
  color: $fav;
}

.mx-product-card__add {
  position: absolute;
  right: 12rpx;
  bottom: 12rpx;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 88rpx;
  height: 88rpx;
  border-radius: 50%;
  background: $brand-deep;
  box-shadow: $shadow-card;
}

.mx-product-card__add--inquiry {
  background: $brand-soft;
}

.mx-product-card__add-text {
  font-size: $fs-body;
  line-height: 1;
  color: $on-solid;
}

.mx-product-card__add--inquiry .mx-product-card__add-text {
  color: $brand-deep;
}

.mx-product-card__info {
  display: flex;
  flex-direction: column;
  padding: $sp-3 $sp-3 $sp-4;
}

.mx-product-card__name {
  display: -webkit-box;
  overflow: hidden;
  font-family: $font-display;
  font-size: $fs-meta;
  font-weight: 700;
  letter-spacing: $ls-tight;
  line-height: 1.4;
  color: $ink;
  text-overflow: ellipsis;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.mx-product-card__sub,
.mx-product-card__spec {
  display: block;
  margin-top: 6rpx;
  overflow: hidden;
  font-size: $fs-micro;
  color: $ink-3;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.mx-product-card__spec {
  margin-top: 4rpx;
  color: $ink-4;
}

.mx-product-card__foot {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4rpx 12rpx;
  margin-top: auto;
  padding-top: $sp-2;
}

.mx-product-card__pack {
  font-size: $fs-micro;
  color: $ink-3;
}

.mx-product-card__locked {
  font-size: $fs-micro;
  letter-spacing: 0;
  color: $amber;
  text-decoration: underline;
  white-space: nowrap;
}

.mx-product-card__thousand {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 16rpx;
  margin-top: 6rpx;
}

.mx-product-card__thousand-item {
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $ink-3;
}

.mx-product-card__thousand-item--strong {
  color: $brand-deep;
}

.mx-product-card__thousand-item--gated {
  color: $amber;
  text-decoration: underline;
  letter-spacing: 0;
  white-space: nowrap;
}

.mx-product-card__status {
  margin-top: $sp-1;
}
</style>
