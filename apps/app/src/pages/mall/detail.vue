<template>
  <view class="page page--wide">
    <mx-bar title="商品详情" />
    <view v-if="loading" class="loading">
      <view class="mx-skeleton hero-sk" />
      <view class="loading-body">
        <view class="mx-skeleton line-xl" />
        <view class="mx-skeleton line" />
        <view class="mx-skeleton line short" />
      </view>
    </view>

    <mx-state
      v-else-if="error"
      variant="error"
      title="商品没打开"
      :text="error"
      action-text="重新加载"
      @action="load"
    />

    <block v-else-if="product">
      <view class="hero" :style="heroStyle">
        <image
          v-if="mainImage && !isBroken(mainImage)"
          class="hero-img"
          :src="thumbUrl(mainImage, 960)"
          mode="aspectFill"
          @error="markBroken(mainImage)"
        />
        <template v-else>
          <view class="hero-scrim" />
          <view class="hero-ring" />
          <view class="hero-ring hero-ring--sm" />
          <view class="hero-mark">
            <mx-icon name="box" :size="120" tone="ondeep" />
          </view>
        </template>
        <text v-if="product.brand" class="hero-tag mono">{{ product.brand }}</text>
        <text class="hero-serial mono">NO. {{ product.id.slice(0, 8).toUpperCase() }}</text>
      </view>

      <view v-if="images.length > 1" class="thumbs">
        <view
          v-for="(img, idx) in images"
          :key="idx"
          class="thumb"
          :class="{ 'thumb--active': mainImage === img }"
          hover-class="is-press"
          @tap="activeImage = img"
        >
          <image
            v-if="!isBroken(img)"
            class="thumb-img"
            :src="thumbUrl(img, 480)"
            mode="aspectFill"
            @error="markBroken(img)"
          />
          <view v-else class="thumb-ph"><mx-icon name="box" :size="40" tone="ink2" /></view>
        </view>
      </view>

      <view class="body">
        <text class="eyebrow">CATALOG</text>
        <view v-if="crumbs" class="crumbs mono">{{ crumbs }}</view>
        <text class="title">{{ product.title }}</text>
        <view class="subtitle">{{ product.subtitle }}</view>

        <view class="price-row">
          <view v-if="inquiry" class="price-main">
            <text class="amount amount--inquiry">询价</text>
            <text class="price-note">联系报价</text>
          </view>
          <view v-else class="price-main">
            <text class="cur mono">¥</text>
            <text class="amount mono">{{ unitPrice }}</text>
            <text v-if="priceUnitLabel(product)" class="price-unit mono">{{ priceUnitLabel(product) }}</text>
            <!-- 源站 disD2N2（商城折扣）：tejiaD2N2 存在时划掉，改展示特价折扣 -->
            <text
              v-if="discountLabel"
              class="price-off mono"
              :class="{ 'price-off--struck': !!tejiaLabel }"
            >{{ discountLabel }}</text>
            <text v-if="tejiaLabel" class="price-off price-off--sale mono">{{ tejiaLabel }}</text>
            <text v-if="product.originalPriceFen > 0" class="price-old mono">¥{{ priceText(product.originalPriceFen) }}</text>
          </view>
          <view v-if="!inquiry" class="amount-col">
            <text class="amount-label mono">金额</text>
            <text class="amount-value mono">¥{{ totalText }}</text>
          </view>
        </view>

        <!-- 千支口径（源站 basePrcD3N2 面价 / disbasePrc 折后千支价）：面价与折扣公开，折后价需登录 -->
        <view v-if="!inquiry && baseThousandText" class="thousand-row">
          <text class="thousand-item mono">千支面价 ¥{{ baseThousandText }}</text>
          <text
            v-if="loginGated"
            class="thousand-item thousand-item--gated mono"
            hover-class="is-press"
            @tap="goLogin"
          >折后千支价 {{ LOGIN_VISIBLE_TEXT }}</text>
          <text v-else-if="discountThousandText" class="thousand-item thousand-item--strong mono">
            折后千支 ¥{{ discountThousandText }}
          </text>
        </view>
        <view v-if="product.packagingDesc" class="pkg-line mono">{{ product.packagingDesc }}</view>
        <!-- 未登录：折后千支价 / 库存 / 库存状态均按源站口径显示「登录可见」 -->
        <text v-if="loginGated" class="hint">登录后查看折后千支价、库存与库存状态（面价与商城折扣公开）。</text>

        <view class="rule section-rule" />

        <!-- 购买方式 / 需求包装数 / 需求支数 -->
        <view class="section">
          <view class="sec-head">
            <text class="sec-label mono">ORDER</text>
            <text class="section-title">购买方式</text>
          </view>

          <view v-if="unitOptions.length > 1" class="unit-row">
            <text class="unit-title">购买方式</text>
            <view class="unit-tabs">
              <view
                v-for="u in unitOptions"
                :key="u.code"
                class="unit-tab"
                :class="{ 'unit-tab--active': selectedUnit === u.code }"
                hover-class="is-press"
                @tap="selectUnit(u.code)"
              >
                <text class="unit-tab-text">{{ u.name }}</text>
              </view>
            </view>
          </view>

          <view v-if="purchasable" class="qty-head">
            <text class="qty-title">需求包装数</text>
            <view class="stepper">
              <view class="step" hover-class="is-press" @tap="dec">
                <text class="step-text mono">−</text>
              </view>
              <text class="count mono">{{ quantity }}</text>
              <view class="step" hover-class="is-press" @tap="inc">
                <text class="step-text mono">+</text>
              </view>
            </view>
          </view>

          <view v-if="purchasable" class="qty-sum">
            <text class="qty-sum-label">需求支数</text>
            <text class="qty-sum-value mono">{{ totalPieces }} {{ product.unit || '支' }}</text>
          </view>

          <view class="delivery-row">
            <text v-if="inquiry" class="delivery-state delivery-state--inquiry mono">询价 · 联系报价</text>
            <!-- 未登录：bpInvQty（库存）与 invStatus（库存状态）同为「登录可见」占位 -->
            <text v-else-if="loginGated" class="delivery-state delivery-state--pending mono">库存 · {{ LOGIN_VISIBLE_TEXT }}</text>
            <text v-else-if="outOfStock" class="delivery-state delivery-state--oos mono">缺货 · 请联系询价</text>
            <text v-else-if="stockUnconfirmed" class="delivery-state delivery-state--pending mono">货源待确认 · 可下单</text>
            <text v-else class="delivery-state delivery-state--stock mono">{{ stockLineText }}</text>
          </view>
          <text v-if="stockUnconfirmed" class="hint">{{ STOCK_UNCONFIRMED_NOTICE }}</text>
          <text v-if="purchasable && purchaseHint" class="hint">{{ purchaseHint }}</text>
        </view>

        <view class="rule section-rule" />

        <!-- 商品规格 / 商品详图 / 商品详情：有内容才出 tab -->
        <view v-if="tabs.length" class="section">
          <view class="tab-bar">
            <view
              v-for="t in tabs"
              :key="t.key"
              class="tab"
              :class="{ 'tab--active': activeTab === t.key }"
              hover-class="is-press"
              @tap="activeTab = t.key"
            >
              <text class="tab-text">{{ t.label }}</text>
            </view>
          </view>

          <view v-if="activeTab === 'spec'" class="tab-body">
            <view class="specs">
              <view v-for="[key, value] in specRows" :key="key" class="spec-row">
                <text class="spec-key">{{ key }}</text>
                <text class="spec-value">{{ value }}</text>
              </view>
            </view>
            <view v-if="product.tags.length" class="tags">
              <text v-for="tag in product.tags" :key="tag" class="tag">{{ tag }}</text>
            </view>
          </view>

          <view v-else-if="activeTab === 'pic'" class="tab-body">
            <image
              v-if="product.specImage && !isBroken(product.specImage)"
              class="spec-img"
              :src="mediaUrl(product.specImage)"
              mode="widthFix"
              @error="markBroken(product.specImage)"
            />
          </view>

          <view v-else class="tab-body">
            <text v-if="product.description" class="desc">{{ product.description }}</text>
            <view v-for="(promo, idx) in promotions" :key="idx" class="promo">
              <text class="promo-text">{{ promo.text }}</text>
              <text v-if="promo.validTo" class="promo-valid mono">有效期至 {{ promo.validTo }}</text>
            </view>

            <!-- 富化内容（0024）：概述 → 结构化规格 → 标准/处理说明 → 包装计价口径 → 溯源 -->
            <template v-if="enrichment">
              <text v-if="enrichment.overview?.trim()" class="desc enrich-overview">
                {{ enrichment.overview }}
              </text>

              <text v-if="enrichment.useCase?.trim()" class="desc enrich-usecase">
                {{ enrichment.useCase }}
              </text>

              <view v-if="specRows.length" class="enrich-specs">
                <view v-for="[key, value] in specRows" :key="key" class="enrich-spec-row">
                  <text class="enrich-spec-key">{{ key }}</text>
                  <text class="enrich-spec-value">{{ value }}</text>
                </view>
              </view>

              <view v-if="enrichment.standardNote?.trim()" class="enrich-note">
                <text class="enrich-note-title">标准与处理说明</text>
                <text class="enrich-note-body">{{ enrichment.standardNote }}</text>
              </view>

              <view v-if="enrichment.packagingNote?.trim()" class="enrich-note">
                <text class="enrich-note-title">包装与计价口径</text>
                <text class="enrich-note-body">{{ enrichment.packagingNote }}</text>
              </view>

              <view v-if="hasProvenance" class="enrich-provenance">
                <text class="enrich-provenance-title">来源溯源</text>
                <view v-if="provenanceSite" class="enrich-prov-row">
                  <text class="enrich-prov-key">来源站点</text>
                  <text class="enrich-prov-value">{{ provenanceSite }}</text>
                </view>
                <view v-if="provenanceSourceUrl" class="enrich-prov-row">
                  <text class="enrich-prov-key">来源链接</text>
                  <text class="enrich-prov-value">{{ provenanceSourceUrl }}</text>
                </view>
                <view v-if="provenanceCapturedText" class="enrich-prov-row">
                  <text class="enrich-prov-key">抓取日期</text>
                  <text class="enrich-prov-value">{{ provenanceCapturedText }}</text>
                </view>
                <text v-if="provenanceDisclaimer" class="enrich-prov-disclaimer">
                  {{ provenanceDisclaimer }}
                </text>
              </view>
            </template>
          </view>
        </view>

        <view v-if="tabs.length" class="rule section-rule" />

        <!-- 商品评论（规范 §3）：公开读、写需登录；正文按纯文本渲染，不解析 HTML -->
        <view class="rule section-rule" />
        <view class="section comments">
          <view class="sec-head">
            <text class="sec-label mono">REVIEWS</text>
            <text class="section-title">商品评论</text>
            <text class="comments-count mono">{{ commentsTotal }} 条</text>
          </view>

          <!-- 发表框：未登录点发布跳登录；已登录可输入并提交 -->
          <view class="comment-composer">
            <template v-if="signedIn">
              <textarea
                v-model="commentDraft"
                class="field field--area comment-textarea"
                maxlength="500"
                placeholder="分享一下使用感受（2–500 字）"
                placeholder-class="field-ph"
              />
              <view class="comment-actions">
                <text class="comment-counter mono">{{ commentDraft.trim().length }}/500</text>
                <view
                  class="btn btn--primary btn--sm"
                  :class="{ 'btn--disabled': commentBusy || !commentDraft.trim() }"
                  hover-class="is-press"
                  @tap="submitComment"
                >
                  <text>{{ commentBusy ? '发布中…' : '发布评论' }}</text>
                </view>
              </view>
            </template>
            <view v-else class="comment-login" hover-class="is-press" @tap="goLogin">
              <text class="comment-login-text">登录后发表评论</text>
              <text class="comment-login-arrow mono">→</text>
            </view>
          </view>

          <!-- 首屏加载态：骨架占位 -->
          <view v-if="commentsLoading" class="comment-list">
            <view v-for="i in 3" :key="i" class="comment-skel">
              <view class="mx-skeleton comment-sk-line" />
              <view class="mx-skeleton comment-sk-line comment-sk-line--short" />
            </view>
          </view>

          <!-- 错误态：接口失败走既有错误归一，提供重试；不塞 mock 评论 -->
          <mx-state
            v-else-if="commentsError"
            variant="error"
            title="评论没加载出来"
            :text="commentsError"
            action-text="重新加载"
            @action="reloadComments"
          />

          <!-- 空态：还没有人评论 -->
          <mx-state
            v-else-if="comments.length === 0"
            variant="empty"
            title="还没有评论"
            text="登录后可以留下第一条使用感受。"
          />

          <block v-else>
            <view class="comment-list">
              <view v-for="c in comments" :key="c.id" class="comment-item">
                <view class="comment-head">
                  <text class="comment-nick">{{ c.nickname || '匿名用户' }}</text>
                  <text v-if="c.mine" class="comment-mine mono">我</text>
                  <text class="comment-time mono">{{ commentRelativeTime(c.createdAt) }}</text>
                </view>
                <!-- 纯文本插值：服务端已剥离标签，前端不再做 HTML 解析 -->
                <text class="comment-body">{{ c.body }}</text>
                <text class="comment-abs mono">{{ formatCommentTime(c.createdAt) }}</text>
              </view>
            </view>
            <view v-if="!commentsNoMore" class="comment-more">
              <text v-if="commentLoadingMore" class="comment-more-text mono">加载中…</text>
              <text v-else class="comment-more-link mono" hover-class="is-press" @tap="loadMoreComments">
                加载更多评论
              </text>
            </view>
          </block>
        </view>

        <!-- 返回由 mx-bar 提供；分享为跨端复制兜底；收藏落默认收藏夹（0019） -->
        <view class="share-row">
          <view class="share-btn" hover-class="is-press" @tap="shareProduct">
            <text class="share-btn-text">分享商品信息</text>
            <text class="share-btn-arrow mono">↗</text>
          </view>
          <view class="share-btn fav-btn" hover-class="is-press" @tap="toggleFavorite">
            <text class="share-btn-text">{{ favorited ? '已收藏（点击取消）' : '收藏商品' }}</text>
            <text class="share-btn-arrow mono">{{ favorited ? '★' : '☆' }}</text>
          </view>
        </view>

        <view class="note">
          <text class="micro mono">MIXMAPP · 精选商品 · 报价以对接确认为准</text>
        </view>
      </view>

      <!-- 未登录：折后价与库存不可见，底部条改为登录入口 -->
      <mx-action-bar v-if="loginGated" primary-text="登录查看" @primary="goLogin">
        <template #before>
          <view class="detail-bar__total">
            <text class="detail-bar__label mono">折后价 / 库存</text>
            <text class="detail-bar__state mono">{{ LOGIN_VISIBLE_TEXT }}</text>
          </view>
        </template>
      </mx-action-bar>

      <mx-action-bar
        v-else-if="purchasable"
        secondary-text="加入购物车"
        primary-text="立即购买"
        @secondary="addToCart"
        @primary="buyNow"
      >
        <template #before>
          <view class="detail-bar__total">
            <text class="detail-bar__label mono">合计</text>
            <text class="detail-bar__price mono">¥{{ totalText }}</text>
          </view>
        </template>
      </mx-action-bar>

      <mx-action-bar v-else-if="outOfStock" secondary-text="询价确认" @secondary="showOutOfStock">
        <template #before>
          <view class="detail-bar__total">
            <text class="detail-bar__label mono">库存状态</text>
            <text class="detail-bar__state mono">缺货</text>
          </view>
        </template>
      </mx-action-bar>

      <mx-action-bar v-else primary-text="询价 / 联系报价" @primary="showInquiry" />
    </block>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import type { MallProductDto } from '../../api/mall';
import {
  breadcrumbLabel,
  fetchMallProduct,
  formatCapturedAt,
  INQUIRY_NOTICE,
  isBulkStock,
  isInquiryProduct,
  isLoginGated,
  isOutOfStock,
  isStockUnconfirmed,
  lineTotalFen,
  LOGIN_VISIBLE_TEXT,
  OUT_OF_STOCK_NOTICE,
  perThousandBaseYuan,
  perThousandDiscountYuan,
  priceText,
  priceUnitLabel,
  specEntries,
  STOCK_UNCONFIRMED_NOTICE,
  unitPriceText,
  yuanText,
} from '../../api/mall';
import { mallApi, mediaUrl, productCover, coverTint, placeholderArt, thumbUrl } from '../../api/client';
import {
  listComments,
  postComment,
  commentRelativeTime,
  formatCommentTime,
  COMMENT_DEFAULT_LIMIT,
  type CommentDto,
} from '../../api/comments';
import { session, isLoggedIn } from '../../stores/session';
import { setProductSeo } from '../../seo';
import { ROUTES } from '../../routes';
import { goTo } from '../../navigation';
import MxIcon from '../../components/mx-icon/mx-icon.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxActionBar from '../../components/mx-action-bar/mx-action-bar.vue';

const product = ref<MallProductDto | null>(null);
const productId = ref('');
/** 需求包装数（默认 1，步长/上限以商品字段为准） */
const quantity = ref(1);
const loading = ref(false);
const error = ref('');
const activeImage = ref('');
/** 当前选中的购买方式（源站单位代码，如 BX/CA/EA） */
const selectedUnit = ref('');
const activeTab = ref<'spec' | 'pic' | 'desc'>('spec');
/** 图片 404 兜底：按原始 src 记录加载失败的地址，命中后回退占位。 */
const brokenImages = reactive(new Set<string>());

/* ---------- 商品评论（规范 §3） ---------- */
const comments = ref<CommentDto[]>([]);
const commentsLoading = ref(false);
const commentsError = ref('');
const commentsTotal = ref(0);
const commentPage = ref(1);
const commentsNoMore = ref(false);
const commentLoadingMore = ref(false);
const commentDraft = ref('');
const commentBusy = ref(false);

/** 登录态与收藏 / 加购同口径：未登录点发布跳登录页，返回后 onShow 不再强制重拉商品。 */
const signedIn = computed(() => isLoggedIn() && Boolean(session.user));

const inquiry = computed(() => (product.value ? isInquiryProduct(product.value) : false));
const outOfStock = computed(() =>
  product.value ? !inquiry.value && isOutOfStock(product.value) : false,
);
/** 货源待确认：匿名视图推断缺货但无停售信号，允许下单，提示人工确认 */
const stockUnconfirmed = computed(() =>
  product.value ? !inquiry.value && isStockUnconfirmed(product.value) : false,
);
const purchasable = computed(() =>
  product.value ? !inquiry.value && !outOfStock.value : false,
);
/** 现货文案：库存超过阈值只显示「现货」，避免暴露大额占位数字。 */
const stockLineText = computed(() => {
  const stock = product.value?.stock;
  return isBulkStock(stock) ? '现货' : `现货 · 余 ${stock ?? 0}`;
});
/**
 * 详情图集：只保留能当图片用的地址（自有商品的 images 可能为空、cover 可能是色值），
 * 没有实物图时退回 cover，两者都没有就交给 hero 占位块。
 */
const images = computed(() => {
  const item = product.value;
  if (!item) return [];
  const list = Array.isArray(item.images)
    ? item.images.map((img) => productCover({ images: [img] }, 0)).filter(Boolean)
    : [];
  if (list.length) return list;
  const cover = productCover({ cover: item.cover }, 0);
  return cover ? [cover] : [];
});
/** 无实物图时：矢量高清占位封面（SVG data URI），兜底底色取 cover 品牌色。 */
const heroStyle = computed(() => {
  if (!product.value) return {};
  const art = placeholderArt({
    images: product.value.images,
    cover: product.value.cover,
    category: product.value.category,
  });
  const tint = coverTint({ images: product.value.images, cover: product.value.cover });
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
const mainImage = computed(() => activeImage.value || images.value[0] || '');
const specs = computed(() => (product.value ? specEntries(product.value.specs) : []));
const crumbs = computed(() => (product.value ? breadcrumbLabel(product.value.categoryPath) : ''));

/** 购买方式：源站 units 原样，箱（CA）优先展示，与源站默认口径一致。 */
const unitOptions = computed(() => {
  const list = product.value && Array.isArray(product.value.unitOptions) ? product.value.unitOptions : [];
  return [...list].sort((a, b) => (a.code === 'CA' ? -1 : b.code === 'CA' ? 1 : 0));
});

/** 当前单位每 1 包装含多少支（EA=1，盒/箱按 convs）。 */
const piecesPerPack = computed(() => {
  const conv = product.value?.unitConversions;
  if (!conv || !selectedUnit.value) return 1;
  const n = conv[selectedUnit.value];
  return n && n > 0 ? n : 1;
});

/** 需求支数 = 包装数 × 每包装支数 */
const totalPieces = computed(() => quantity.value * piecesPerPack.value);

/** 面价（元/支），优先用厘/支精确值；旧数据回落 priceFen。 */
const unitPrice = computed(() => {
  const p = product.value;
  if (!p) return '0.00';
  if (p.priceLi != null) return unitPriceText(p.priceLi);
  return priceText(p.priceFen);
});

/** 金额 = 单价 × 需求支数（服务端同一公式，四舍五入到分）。 */
const totalText = computed(() =>
  product.value ? priceText(lineTotalFen(product.value, totalPieces.value)) : '0.00',
);

/** 折扣标签：100% 等于无折扣，不占位；有真实折扣才显示百分比。 */
const discountLabel = computed(() => {
  const pct = product.value?.discountPct;
  if (pct == null || !Number.isFinite(pct) || pct <= 0 || pct >= 100) return '';
  return `${pct}% 折扣`;
});

/** 登录可见门禁（源站 disbasePrc / bpInvQty / invStatus）：询价商品仍走询价口径 */
const loginGated = computed(() =>
  product.value ? !inquiry.value && isLoginGated(product.value) : false,
);

/** 千支面价（元/千支）：源站列表列 basePrcD3N2 */
const baseThousandText = computed(() =>
  product.value ? yuanText(perThousandBaseYuan(product.value)) : '',
);

/** 折后千支价（元/千支）：源站列 disbasePrc = basePrcD3N2 × disD2N2 / 100 */
const discountThousandText = computed(() =>
  product.value ? yuanText(perThousandDiscountYuan(product.value)) : '',
);

/** 源站特价折扣 tejiaD2N2：有值时商城折扣划掉，改展示特价折扣 */
const tejiaLabel = computed(() => {
  const pct = product.value?.tejiaDiscountPct;
  return pct != null && pct > 0 ? `特价 ${pct}%` : '';
});

const promotions = computed(() =>
  product.value && Array.isArray(product.value.promotions) ? product.value.promotions : [],
);

/** 商品详情富化内容（0024）；旧商品无该字段为 null */
const enrichment = computed(() => product.value?.enrichment ?? null);

/** 溯源快照字段逐条去空，模板按非空行渲染，避免出现空标签行 */
const provenance = computed(() => enrichment.value?.provenance ?? null);
const provenanceSite = computed(() => provenance.value?.site?.trim() ?? '');
const provenanceSourceUrl = computed(() => provenance.value?.sourceUrl?.trim() ?? '');
const provenanceCapturedText = computed(() =>
  provenance.value?.capturedAt ? formatCapturedAt(provenance.value.capturedAt) : '',
);
const provenanceDisclaimer = computed(() => provenance.value?.disclaimer?.trim() ?? '');
const hasProvenance = computed(
  () =>
    Boolean(
      provenanceSite.value ||
        provenanceSourceUrl.value ||
        provenanceCapturedText.value ||
        provenanceDisclaimer.value,
    ),
);

/** 富化是否有任一可展示块：概述 / 用途 / 标准说明 / 包装口径 / 溯源 任一非空即算有内容 */
const enrichmentHasContent = computed(() => {
  const e = enrichment.value;
  if (!e) return false;
  return Boolean(
    e.overview?.trim() ||
      e.useCase?.trim() ||
      e.standardNote?.trim() ||
      e.packagingNote?.trim() ||
      hasProvenance.value,
  );
});

/** 规格 tab 内容：类目属性在前（品牌/等级/材质/标准/牙别/表面处理…），结构化规格在后，同名去重。 */
const specRows = computed<Array<[string, string]>>(() => {
  const rows: Array<[string, string]> = [];
  const seen = new Set<string>();
  const attrs = product.value?.attributes ?? {};
  for (const [key, value] of Object.entries(attrs)) {
    if (!value) continue;
    rows.push([key, value]);
    seen.add(key);
  }
  for (const [key, value] of specs.value) {
    if (seen.has(key)) continue;
    rows.push([key, value]);
  }
  return rows;
});

/** 三个 tab 有内容才出，避免空壳；默认落在第一个有内容的 tab。 */
const tabs = computed<Array<{ key: 'spec' | 'pic' | 'desc'; label: string }>>(() => {
  const list: Array<{ key: 'spec' | 'pic' | 'desc'; label: string }> = [];
  if (specRows.value.length) list.push({ key: 'spec', label: '商品规格' });
  if (product.value?.specImage) list.push({ key: 'pic', label: '商品详图' });
  if (
    product.value?.description?.trim() ||
    promotions.value.length ||
    enrichmentHasContent.value
  ) {
    list.push({ key: 'desc', label: '商品详情' });
  }
  return list;
});

/** 包装数上限：不超过商品上限，也不超过库存能覆盖的整包装数。 */
const maxPackQty = computed(() => {
  const p = product.value;
  if (!p) return 1;
  const byStock = Math.floor((p.stock || 0) / piecesPerPack.value);
  // maxOrderQty 是「支」的上限，与包装数比较前必须先折算成包装数
  const byProduct = Math.floor((p.maxOrderQty ?? 1000000) / piecesPerPack.value);
  return Math.max(1, Math.min(byProduct, byStock || byProduct));
});

const purchaseHint = computed(() => {
  const p = product.value;
  if (!p) return '';
  const parts: string[] = [];
  if (p.packagingDesc) parts.push(p.packagingDesc);
  if (selectedUnit.value && piecesPerPack.value > 1) {
    const name = unitOptions.value.find((u) => u.code === selectedUnit.value)?.name ?? '包装';
    parts.push(`1${name} = ${piecesPerPack.value}${p.unit || '支'}`);
  }
  parts.push(`步长 ${p.qtyStep ?? 1}，单笔上限 ${maxPackQty.value} 包装`);
  return parts.join(' · ');
});

function selectUnit(code: string): void {
  selectedUnit.value = code;
  quantity.value = product.value?.minOrderQty ?? 1;
}

/** 匿名视角折后价 / 库存为「登录可见」，点击占位去登录页；返回后 onShow 重新拉取即可解锁。 */
function goLogin(): void {
  goTo(ROUTES.login);
}

async function load(): Promise<void> {
  if (!productId.value) return;
  loading.value = true;
  error.value = '';
  try {
    // 可选登录态：登录后服务端才下发折后千支价与真实库存（源站 disbasePrc / bpInvQty 口径）
    const res = await fetchMallProduct(productId.value);
    // 离线/网关兜底会返回空值，缺 tags 时补空数组，避免模板读 tags.length 白屏
    product.value =
      res && typeof res === 'object'
        ? { ...res, tags: Array.isArray(res.tags) ? res.tags : [] }
        : null;
    activeImage.value = '';
    quantity.value = product.value?.minOrderQty ?? 1;
    // 商品级 SEO：标题 / 描述 / canonical / Product 结构化数据随接口数据补齐，
    // 列表页与分享卡片拿到的是真实商品名，而不是统一的「商品详情」。
    setProductSeo(
      product.value
        ? {
            id: product.value.id,
            title: product.value.title,
            subtitle: product.value.subtitle,
            description: product.value.description,
            brand: product.value.brand,
            images: images.value,
            categoryPath: product.value.categoryPath,
          }
        : null,
    );
    // 默认购买方式：箱（CA）优先，其次源站 units 第一个
    selectedUnit.value = unitOptions.value[0]?.code ?? '';
    activeTab.value = 'spec';
    if (!tabs.value.some((t) => t.key === activeTab.value)) {
      activeTab.value = tabs.value[0]?.key ?? 'spec';
    }
    // 收藏态回显：跨夹查询；未登录/失败按未收藏处理，不阻断详情浏览。
    try {
      const state = await mallApi.favoriteState(productId.value);
      favorited.value = Boolean(state?.favorited);
    } catch {
      favorited.value = false;
    }
    // 评论区独立加载：失败只影响评论块，不阻断商品浏览。
    void loadComments();
  } catch (e) {
    error.value = e instanceof Error ? e.message : '商品加载失败';
    // 加载失败时清掉上一件商品的 SEO，避免浏览器标题与结构化数据指向错误商品。
    setProductSeo(null);
  } finally {
    loading.value = false;
  }
}

/**
 * 评论列表：reset=true 拉首屏（第 1 页，limit 10），reset=false 触底追加下一页。
 * 后端未就绪 / 接口失败走既有 ApiError 归一：首屏失败进错误态可重试，翻页失败 toast 提示，
 * 不补 mock 评论。
 */
async function loadComments(reset = true): Promise<void> {
  if (!productId.value) return;
  if (!reset && (commentLoadingMore.value || commentsLoading.value || commentsNoMore.value)) return;
  if (reset) {
    commentLoadingMore.value = false;
    commentPage.value = 1;
    commentsNoMore.value = false;
    commentsLoading.value = true;
    commentsError.value = '';
  } else {
    commentLoadingMore.value = true;
  }
  try {
    const result = await listComments(productId.value, commentPage.value, COMMENT_DEFAULT_LIMIT);
    const rows = Array.isArray(result?.items) ? result.items : [];
    comments.value = reset ? rows : [...comments.value, ...rows];
    commentsTotal.value = typeof result?.total === 'number' ? result.total : rows.length;
    // 到底判定：服务端总数优先；兜底按本页是否满页。
    commentsNoMore.value =
      typeof result?.total === 'number'
        ? comments.value.length >= result.total
        : rows.length < COMMENT_DEFAULT_LIMIT;
    if (!commentsNoMore.value) commentPage.value += 1;
  } catch (e) {
    if (reset) {
      commentsError.value = e instanceof Error ? e.message : '评论加载失败';
      comments.value = [];
      commentsTotal.value = 0;
      commentsNoMore.value = false;
    } else {
      uni.showToast({ title: '下一页评论加载失败，请重试', icon: 'none' });
    }
  } finally {
    commentsLoading.value = false;
    commentLoadingMore.value = false;
  }
}

/** 评论错误态重试：回到首屏重新拉取。 */
function reloadComments(): void {
  void loadComments(true);
}

/** 触底 / 点按「加载更多」：追加下一页评论。 */
function loadMoreComments(): void {
  void loadComments(false);
}

/** 发表评论：未登录跳登录；成功后新评论置顶并刷新计数。 */
async function submitComment(): Promise<void> {
  if (!productId.value || commentBusy.value) return;
  if (!signedIn.value) {
    goLogin();
    return;
  }
  const body = commentDraft.value.trim();
  if (body.length < 2) {
    uni.showToast({ title: '评论至少 2 个字', icon: 'none' });
    return;
  }
  if (body.length > 500) {
    uni.showToast({ title: '评论不能超过 500 字', icon: 'none' });
    return;
  }
  commentBusy.value = true;
  try {
    const created = await postComment(productId.value, { body });
    // 服务端回传完整 DTO（mine=true）；置顶插入，计数 +1，清空输入。
    comments.value = [created, ...comments.value];
    commentsTotal.value += 1;
    commentsNoMore.value = false;
    commentDraft.value = '';
    uni.showToast({ title: '评论已发布', icon: 'success' });
  } catch (e) {
    const message = e instanceof Error ? e.message : '评论发布失败';
    if (message.includes('登录') || message.includes('未授权')) {
      goLogin();
      return;
    }
    uni.showToast({ title: message, icon: 'none' });
  } finally {
    commentBusy.value = false;
  }
}

function inc(): void {
  if (!product.value) return;
  const next = quantity.value + (product.value.qtyStep ?? 1);
  if (next > maxPackQty.value) {
    uni.showToast({ title: '已达可购上限', icon: 'none' });
    return;
  }
  quantity.value = next;
}

function dec(): void {
  const min = product.value?.minOrderQty ?? 1;
  quantity.value = Math.max(min, quantity.value - (product.value?.qtyStep ?? 1));
}

function showInquiry(): void {
  uni.showModal({
    title: '询价商品',
    content: INQUIRY_NOTICE,
    showCancel: false,
    confirmText: '知道了',
  });
}

function showOutOfStock(): void {
  uni.showModal({
    title: '暂时缺货',
    content: OUT_OF_STOCK_NOTICE,
    showCancel: false,
    confirmText: '知道了',
  });
}

/**
 * 跨端分享兜底：uni.share 在 H5 / App / 小程序各端 provider 不一致，
 * 统一复制「商品名 + 来源链接」到剪贴板，用户可粘贴到任意渠道分享。
 */
function shareProduct(): void {
  const p = product.value;
  if (!p) return;
  const text = p.sourceUrl ? `${p.title} — ${p.sourceUrl}` : p.title;
  uni.setClipboardData({
    data: text,
    success: () => uni.showToast({ title: '商品信息已复制，可粘贴分享', icon: 'none' }),
  });
}

/**
 * 收藏 / 取消收藏（0019）：收藏落默认收藏夹，服务端同夹重复收藏幂等。
 * 未登录时接口回 401，这里引导去登录页。
 */
const favorited = ref(false);
const favoriteBusy = ref(false);

async function toggleFavorite(): Promise<void> {
  if (!product.value || favoriteBusy.value) return;
  favoriteBusy.value = true;
  try {
    if (favorited.value) {
      await mallApi.removeFavorite(productId.value);
      favorited.value = false;
      uni.showToast({ title: '已取消收藏', icon: 'none' });
    } else {
      await mallApi.addFavorite(productId.value);
      favorited.value = true;
      uni.showToast({ title: '已加入收藏', icon: 'success' });
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : '收藏操作失败';
    // 未登录：与订单页同口径，直接引导登录，不弹红字
    if (message.includes('登录') || message.includes('未授权')) {
      goLogin();
      return;
    }
    uni.showToast({ title: message, icon: 'none' });
  } finally {
    favoriteBusy.value = false;
  }
}

function isBroken(src: string): boolean {
  return brokenImages.has(src);
}

function markBroken(src: string): void {
  brokenImages.add(src);
}

async function addToCart(): Promise<void> {
  if (!product.value) return;
  if (isInquiryProduct(product.value)) {
    uni.showToast({ title: INQUIRY_NOTICE, icon: 'none' });
    return;
  }
  if (isOutOfStock(product.value)) {
    uni.showToast({ title: OUT_OF_STOCK_NOTICE, icon: 'none' });
    return;
  }
  try {
    await mallApi.addToCart(productId.value, totalPieces.value, selectedUnit.value || undefined, quantity.value);
    uni.showToast({ title: '已加入购物车', icon: 'success' });
  } catch (e) {
    const message = e instanceof Error ? e.message : '加入购物车失败';
    if (message.includes('登录')) {
      goTo(ROUTES.login);
      return;
    }
    uni.showToast({ title: message, icon: 'none' });
  }
}

async function buyNow(): Promise<void> {
  if (!product.value) return;
  if (isInquiryProduct(product.value)) {
    uni.showToast({ title: INQUIRY_NOTICE, icon: 'none' });
    return;
  }
  if (isOutOfStock(product.value)) {
    uni.showToast({ title: OUT_OF_STOCK_NOTICE, icon: 'none' });
    return;
  }
  try {
    await mallApi.addToCart(productId.value, totalPieces.value, selectedUnit.value || undefined, quantity.value);
    goTo(ROUTES.cart);
  } catch (e) {
    const message = e instanceof Error ? e.message : '操作失败';
    if (message.includes('登录')) {
      goTo(ROUTES.login);
      return;
    }
    uni.showToast({ title: message, icon: 'none' });
  }
}

onLoad((options) => {
  productId.value = (options?.['id'] as string | undefined) ?? '';
  void load();
});
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
  padding-bottom: calc(240rpx + var(--mx-safe-bottom));
}

/* ---------- 主视觉 ---------- */
.hero {
  position: relative;
  height: 440rpx;
  background:
    radial-gradient(120% 120% at 18% 0%, $brand-wash-strong, transparent 58%),
    linear-gradient(160deg, $deep 0%, $deep-2 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.hero-img {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  width: 100%;
  height: 100%;
}

.hero-scrim {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: linear-gradient(160deg, $on-deep-ghost 10%, $on-deep-soft 100%);
}

.hero-ring {
  position: absolute;
  width: 400rpx;
  height: 400rpx;
  border: 1rpx solid $on-deep-line;
  border-radius: 50%;
}

.hero-ring--sm {
  width: 280rpx;
  height: 280rpx;
  border-color: $on-deep-soft;
}

.hero-tag {
  position: absolute;
  left: $sp-4;
  top: $sp-4;
  z-index: 2;
  font-size: $fs-micro;
  letter-spacing: 3rpx;
  text-transform: uppercase;
  color: $on-deep-2;
  padding: 6rpx 14rpx;
  border: 1rpx solid $on-deep-line;
  border-radius: $r-xs;
  background: $deep-scrim;
}

/* 无实物图时用自有线性图标居中，替代首字，避免大字号汉字被当成品牌字 */
.hero-mark {
  position: relative;
  z-index: 2;
  display: flex;
}

.hero-serial {
  position: absolute;
  right: $sp-4;
  bottom: 60rpx;
  z-index: 2;
  max-width: 60%;
  text-align: right;
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  line-height: 1.5;
  word-break: break-all;
  color: $on-deep-3;
}

/* ---------- 缩略图条 ---------- */
.thumbs {
  display: flex;
  gap: 16rpx;
  padding: $sp-3 $sp-4 0;
  overflow-x: auto;
}

.thumb {
  width: 120rpx;
  height: 120rpx;
  flex-shrink: 0;
  border-radius: $r-control;
  overflow: hidden;
  border: 1rpx solid $paper-3;
  background: $paper-2;
}

.thumb--active {
  border-color: $brand;
}

.thumb-img {
  width: 100%;
  height: 100%;
}

.thumb-ph {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: $paper-2;
}

/* ---------- 正文层 ---------- */
.body {
  position: relative;
  z-index: 3;
  padding: $sp-5 $sp-4 0;
  background: $paper;
}

.crumbs {
  display: block;
  margin-top: 12rpx;
  font-size: $fs-xs;
  letter-spacing: 1rpx;
  line-height: 1.6;
  white-space: pre-line;
  word-break: break-all;
  color: $ink-4;
}

.title {
  display: block;
  margin-top: 14rpx;
  font-family: $font-display;
  font-size: 48rpx;
  font-weight: 800;
  letter-spacing: $ls-tight;
  line-height: 1.28;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  /* 商品标题走墨色：渐变字在长标题上会牺牲可读性，只留给首屏品牌语 */
  color: $ink;
}

.subtitle {
  display: block;
  width: 100%;
  max-width: 100%;
  margin-top: 10rpx;
  font-size: $fs-meta;
  line-height: 1.6;
  white-space: pre-line;
  word-break: break-all;
  overflow-wrap: anywhere;
  color: $acc-6;
}

.price-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-top: $sp-4;
  padding-bottom: $sp-3;
  border-bottom: 1rpx solid $paper-3;
}

.price-main {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  min-width: 0;
}

.cur {
  font-size: $fs-micro;
  color: $ink-2;
  margin-right: 4rpx;
}

.amount {
  font-size: 56rpx;
  font-weight: 800;
  line-height: 1;
  color: $acc-4;
}

.amount--inquiry {
  color: $brand-deep;
}

.price-note {
  margin-left: 12rpx;
  font-size: $fs-micro;
  color: $ink-3;
}

.price-unit {
  margin-left: 8rpx;
  font-size: $fs-xs;
  color: $ink-3;
}

.price-old {
  margin-left: 14rpx;
  font-size: $fs-micro;
  color: $ink-4;
  text-decoration: line-through;
}

.delivery-row {
  display: flex;
  align-items: center;
  margin-top: $sp-3;
}

.delivery-state {
  font-size: $fs-meta;
  letter-spacing: 1rpx;
  color: $ink-3;
}

.delivery-state--stock {
  color: $brand-deep;
}

.delivery-state--oos {
  color: $amber;
}

.delivery-state--pending {
  color: $amber;
  font-weight: 600;
}

.delivery-state--inquiry {
  color: $ink-2;
}

.meta-line {
  display: flex;
  flex-wrap: wrap;
  margin-top: 14rpx;
}

.meta-item {
  margin-right: 24rpx;
  font-size: $fs-micro;
  color: $ink-3;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  margin-top: $sp-3;
}

.tag {
  margin: 0 12rpx 12rpx 0;
}

.section {
  margin-top: $sp-5;
}

.sec-head {
  display: flex;
  flex-direction: column;
}

.sec-label {
  font-family: $font-mono;
  font-size: $fs-micro;
  letter-spacing: $ls-label;
  color: $ink-4;
}

.section-title {
  display: block;
  margin-top: 8rpx;
  font-family: $font-display;
  font-size: $fs-h2;
  font-weight: 800;
  letter-spacing: $ls-tight;
  color: $ink;
}

.section-rule {
  margin-top: $sp-5;
}

/* ---------- 商品评论 ---------- */
.comments .sec-head {
  flex-direction: row;
  align-items: baseline;
  justify-content: space-between;
  gap: $sp-2;
}

.comments-count {
  font-size: $fs-micro;
  color: $ink-4;
}

.comment-composer {
  margin-top: $sp-3;
}

.comment-textarea {
  height: 160rpx;
}

.comment-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: $sp-2;
}

.comment-counter {
  font-size: 22rpx;
  color: $ink-4;
}

.comment-login {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 96rpx;
  padding: 0 $sp-3;
  border: 1rpx dashed $paper-3;
  border-radius: $r-control;
  background: $shell;
}

.comment-login-text {
  font-size: $fs-meta;
  color: $ink-3;
}

.comment-login-arrow {
  font-size: $fs-body;
  color: $brand-deep;
}

.comment-list {
  margin-top: $sp-3;
}

.comment-skel {
  padding: 18rpx 0;
  border-bottom: 1rpx solid $paper-3;
}

.comment-sk-line {
  height: 26rpx;
  margin-bottom: 14rpx;
  width: 60%;
}

.comment-sk-line--short {
  width: 38%;
}

.comment-item {
  padding: 20rpx 0;
  border-bottom: 1rpx solid $paper-3;
}

.comment-item:last-child {
  border-bottom: none;
}

.comment-head {
  display: flex;
  align-items: center;
  gap: 12rpx;
}

.comment-nick {
  font-size: $fs-meta;
  font-weight: 700;
  color: $ink;
}

.comment-mine {
  padding: 2rpx 12rpx;
  border-radius: $r-pill;
  background: $brand-soft;
  color: $brand-deep;
  font-size: 20rpx;
}

.comment-time {
  margin-left: auto;
  font-size: 22rpx;
  color: $ink-4;
}

.comment-body {
  display: block;
  margin-top: 10rpx;
  font-size: $fs-meta;
  line-height: $lh-body;
  white-space: pre-line;
  word-break: break-all;
  color: $ink-2;
}

.comment-abs {
  display: block;
  margin-top: 6rpx;
  font-size: 20rpx;
  color: $ink-4;
}

.comment-more {
  padding: $sp-3 0 0;
  text-align: center;
}

.comment-more-text,
.comment-more-link {
  font-size: $fs-micro;
  letter-spacing: $ls-label;
  color: $ink-4;
}

.comment-more-link {
  color: $brand-deep;
}

.specs {
  margin-top: 18rpx;
}

.spec-row {
  display: flex;
  padding: 18rpx 0;
  border-bottom: 1rpx solid $paper-3;
}

.spec-row:last-child {
  border-bottom: none;
}

.spec-key {
  width: 200rpx;
  flex-shrink: 0;
  font-size: 28rpx;
  color: $ink-3;
}

.spec-value {
  flex: 1;
  font-size: 28rpx;
  color: $acc-2;
  word-break: break-all;
}

.desc {
  display: block;
  margin-top: 14rpx;
  font-size: $fs-meta;
  line-height: 1.8;
  white-space: pre-line;
  color: $ink-2;
}

/* ---------- 详情富化（0024） ---------- */
.enrich-overview {
  /* 段落排版沿用 .desc，这里只承接与上方原文 / 促销块的间距 */
  margin-top: 18rpx;
}

.enrich-usecase {
  /* 用途作为概述的第二段，段落样式与间距同概述段 */
  margin-top: 12rpx;
}

.enrich-specs {
  margin-top: 18rpx;
}

.enrich-spec-row {
  display: flex;
  padding: 14rpx 0;
  border-bottom: 1rpx solid $paper-3;
}

.enrich-spec-row:last-child {
  border-bottom: none;
}

.enrich-spec-key {
  width: 200rpx;
  flex-shrink: 0;
  font-size: 26rpx;
  color: $ink-3;
}

.enrich-spec-value {
  flex: 1;
  font-size: 26rpx;
  color: $acc-2;
  word-break: break-all;
}

.enrich-note {
  margin-top: 18rpx;
  padding: 16rpx;
  background: $paper-2;
  border-radius: $r-control;
}

.enrich-note-title {
  display: block;
  font-size: $fs-meta;
  font-weight: 700;
  color: $ink;
}

.enrich-note-body {
  display: block;
  margin-top: 8rpx;
  font-size: $fs-micro;
  line-height: 1.8;
  white-space: pre-line;
  word-break: break-all;
  color: $ink-2;
}

.enrich-provenance {
  margin-top: 18rpx;
  padding: 16rpx;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
}

.enrich-provenance-title {
  display: block;
  font-size: $fs-micro;
  font-weight: 700;
  letter-spacing: 1rpx;
  color: $ink-3;
}

.enrich-prov-row {
  display: flex;
  margin-top: 10rpx;
}

.enrich-prov-key {
  width: 160rpx;
  flex-shrink: 0;
  font-size: $fs-micro;
  color: $ink-3;
}

.enrich-prov-value {
  flex: 1;
  font-size: $fs-micro;
  color: $acc-2;
  word-break: break-all;
}

.enrich-prov-disclaimer {
  display: block;
  margin-top: 10rpx;
  font-size: 22rpx;
  line-height: 1.7;
  color: $ink-4;
}

.qty-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10rpx;
}

.qty-title {
  font-family: $font-display;
  font-size: $fs-h2;
  font-weight: 800;
  letter-spacing: $ls-tight;
  color: $ink;
}

.hint {
  margin-top: 10rpx;
}

.stepper {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.step {
  width: 88rpx;
  height: 88rpx;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
  background: $paper-2;
  display: flex;
  align-items: center;
  justify-content: center;
}

.step-text {
  font-size: $fs-body;
  color: $ink;
}

.count {
  width: 84rpx;
  text-align: center;
  font-size: $fs-body;
  color: $acc-2;
}

/* ---------- 金额 / 折扣 ---------- */
.amount-col {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-left: $sp-3;
  min-width: 0;
}

.amount-label {
  font-size: 22rpx;
  letter-spacing: 0.12em;
  color: $ink-3;
}

.amount-value {
  font-size: 38rpx;
  font-weight: 800;
  color: $acc-4;
}

.price-off {
  margin-left: 12rpx;
  padding: 2rpx 10rpx;
  border-radius: 6rpx;
  background: $brand-soft;
  color: $brand-deep;
  font-size: 22rpx;
}

/* 源站 tejiaD2N2 存在时：商城折扣划掉，特价折扣用醒目底色 */
.price-off--struck {
  text-decoration: line-through;
  color: $ink-4;
  background: transparent;
}

.price-off--sale {
  background: $sale-soft;
  color: $amber;
}

/* 千支口径行：basePrcD3N2 千支面价 + disbasePrc 折后千支价 */
.thousand-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8rpx 18rpx;
  margin-top: 10rpx;
}

.thousand-item {
  font-size: 22rpx;
  color: $ink-3;
  letter-spacing: 1rpx;
}

.thousand-item--strong {
  color: $brand-deep;
  font-weight: 600;
}

/* 未登录占位：可点击去登录 */
.thousand-item--gated {
  color: $amber;
  text-decoration: underline;
}

.pkg-line {
  margin-top: 10rpx;
  font-size: $fs-xs;
  color: $ink-3;
}

/* ---------- 购买方式 / 需求支数 ---------- */
.unit-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10rpx;
}

.unit-title {
  font-size: 28rpx;
  color: $ink-2;
}

.unit-tabs {
  display: flex;
}

.unit-tab {
  margin-left: 12rpx;
  padding: 10rpx 26rpx;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
  background: $paper-2;
}

.unit-tab--active {
  border-color: $brand-deep;
  background: $brand-soft;
}

.unit-tab-text {
  font-size: $fs-micro;
  color: $ink-2;
}

.unit-tab--active .unit-tab-text {
  color: $brand-deep;
  font-weight: 700;
}

.qty-sum {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 12rpx;
}

.qty-sum-label {
  font-size: 28rpx;
  color: $ink-2;
}

.qty-sum-value {
  font-size: $fs-meta;
  font-weight: 700;
  color: $ink;
}

/* ---------- 规格 / 详图 / 详情 tab ---------- */
.tab-bar {
  display: flex;
  border-bottom: 1rpx solid $paper-3;
}

.tab {
  padding: 16rpx 24rpx;
}

.tab--active {
  border-bottom: 4rpx solid $brand-deep;
}

.tab-text {
  font-size: 28rpx;
  color: $ink-3;
}

.tab--active .tab-text {
  color: $ink;
  font-weight: 700;
}

.tab-body {
  padding-top: $sp-3;
}

.spec-img {
  width: 100%;
  border-radius: $r-control;
}

.promo {
  margin-top: 12rpx;
  padding: 16rpx;
  background: $brand-soft;
  border-radius: $r-control;
}

.promo-text {
  font-size: $fs-micro;
  color: $ink-2;
}

.promo-valid {
  display: block;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: $ink-3;
}

.share-row {
  display: flex;
  flex-direction: column;
  margin-top: $sp-5;
}

/* 收藏按钮与分享按钮之间留一条间距（0019） */
.fav-btn {
  margin-top: 14rpx;
}

.share-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 88rpx;
  padding: 0 $sp-3;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
  background: $shell;
}

.share-btn-text {
  font-size: $fs-meta;
  color: $ink-2;
}

.share-btn-arrow {
  font-size: 32rpx;
  color: $brand-deep;
}

.note {
  margin: $sp-5 0 0;
  padding-top: $sp-4;
  border-top: 1rpx solid $paper-3;
  text-align: center;
}

/* ---------- 底部购买条 ---------- */
.detail-bar__total {
  flex: 0 1 auto;
  min-width: 180rpx;
}

.detail-bar__label {
  display: block;
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $ink-4;
}

.detail-bar__state {
  display: block;
  margin-top: 2rpx;
  font-size: $fs-body;
  font-weight: 800;
  letter-spacing: 1rpx;
  color: $ink;
}

.detail-bar__price {
  display: block;
  margin-top: 4rpx;
  font-size: $fs-h3;
  font-weight: 800;
  line-height: 1.1;
  color: $acc-4;
}

.bar-total {
  flex: 1;
}

.bar-label {
  display: block;
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $ink-4;
}

.bar-state {
  display: block;
  margin-top: 2rpx;
  font-size: $fs-body;
  font-weight: 800;
  letter-spacing: 1rpx;
  color: $ink;
}

.bar-price {
  display: block;
  margin-top: 4rpx;
  font-size: $fs-h3;
  font-weight: 800;
  line-height: 1.1;
  color: $acc-4;
}

/* 借鉴电商吸底购买栏：左价格、右双按钮；主按钮用品牌深青，
 * 与页面里唯一的强调色一致，深浅主题都保持可读。 */
.bar-btn {
  height: 88rpx;
  padding: 0 34rpx;
  border-radius: $r-pill;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: 14rpx;
}

.bar-btn--block {
  flex: 1;
  margin-left: 0;
}

.bar-btn--ghost {
  background: $shell;
  border: 1rpx solid $paper-3;
}

.bar-btn--primary {
  background: $brand-deep;
  box-shadow: $shadow-card;
}

.bar-btn-text {
  font-size: $fs-meta;
  font-weight: 600;
  letter-spacing: 0.5rpx;
  color: $on-solid;
}

.bar-btn-text--ghost {
  color: $ink;
}

/* ---------- 骨架 / 空态 ---------- */
.loading {
  padding-bottom: 40rpx;
}

.hero-sk {
  height: 470rpx;
  border-radius: 0;
}

.loading-body {
  padding: $sp-5 $sp-4 0;
  background: $paper;
}

.line-xl {
  height: 56rpx;
  width: 70%;
  margin-bottom: 22rpx;
}

.line {
  height: 26rpx;
  width: 50%;
  margin-bottom: 16rpx;
}

.short {
  width: 32%;
}

/* ---------- 平板 / 折叠屏展开态：左图右文双栏 ---------- */
@media (min-width: 1000px) {
  .page {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    column-gap: $sp-6;
    align-items: start;
  }

  .loading,
  .empty {
    grid-column: 1 / -1;
  }

  .hero {
    grid-column: 1;
    grid-row: 1;
    height: 760rpx;
  }

  .thumbs {
    grid-column: 1;
    grid-row: 2;
  }

  .body {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
}
</style>
