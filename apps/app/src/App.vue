<script setup lang="ts">
import { onLaunch, onPageNotFound } from '@dcloudio/uni-app';
import { restore } from './stores/session';
import { PRIVACY_GATE_MODE, resolvePrivacyConsent } from './privacy';
import { ROUTES } from './routes';
import { canUseDom } from './platform';

/**
 * H5 短路径别名表（Wave 5 修复：HTTP 200 但渲染成 404 兜底页）。
 *
 * pages.json 注册的是 /pages/xxx/index，而构建期 SEO 快照只覆盖 mall / detail /
 * category / privacy。用户手输、外链分享、旧文档里的 /cart、/orders、/login 等
 * 会经 nginx try_files 回退到 index.html，随后命中 onPageNotFound 被 reLaunch 到
 * 兜底页——curl 看到的是 200，真实用户看到的却是「地址不在路由表内」。
 * 这里把站点约定的短路径统一重定向到真实注册路径；仅 H5 生效，小程序/App 不受影响。
 */
const H5_ROUTE_ALIASES: Record<string, string> = {
  '/mall': ROUTES.mall,
  '/cart': ROUTES.cart,
  '/orders': ROUTES.orders,
  '/favorites': ROUTES.favorites,
  '/me': ROUTES.me,
  '/login': ROUTES.login,
  '/register': ROUTES.register,
  '/about': ROUTES.about,
  '/account-delete': ROUTES.accountDelete,
  '/local-data': ROUTES.localData,
  '/admin': ROUTES.admin,
  '/research': ROUTES.research,
  '/assistant': ROUTES.assistant,
  '/privacy': ROUTES.legalPrivacy,
};

// 冷启动时的原始路径：onPageNotFound 触发时 uni-app 可能已改写 location，
// 因此同时保留一份启动快照，避免别名解析拿到 /pages/error/not-found。
let initialH5Path = '';
if (canUseDom()) {
  initialH5Path = window.location.pathname.replace(/\/+$/, '') || '/';
}

function resolveH5Alias(): string {
  const current = canUseDom() ? window.location.pathname.replace(/\/+$/, '') || '/' : '';
  return H5_ROUTE_ALIASES[current] || H5_ROUTE_ALIASES[initialH5Path] || '';
}

// 未注册 / 不存在的页面路径：先尝试短路径别名，仍不认识才落到独立兜底页。
onPageNotFound(() => {
  uni.reLaunch({ url: resolveH5Alias() || ROUTES.notFound });
});

onLaunch(async () => {
  restore();
  // 记录一次冷启动，便于“关于”页展示运行环境
  const launch = uni.getSystemInfoSync();
  uni.setStorageSync('mixmapp:lastLaunch', {
    platform: launch.uniPlatform,
    model: launch.model,
    at: new Date().toISOString(),
  });
  // 隐私门禁：默认在注册环节取得同意（privacy.ts 的 PRIVACY_GATE_MODE='register'），
  // 启动直接进首页/通行证，不再弹窗。若商店审核要求首次运行即展示，
  // 把开关改成 'launch' 即可恢复下面的启动拦截。
  if (PRIVACY_GATE_MODE !== 'launch') return;
  const consented = await resolvePrivacyConsent();
  if (!consented) {
    uni.reLaunch({ url: `${ROUTES.legalPrivacy}?mode=gate` });
  }
});
</script>

<style lang="scss">
@import './styles/theme.scss';
/* App 壳层：安全区变量、二级页头部骨架、按压/三态/吸附底栏/键盘避让。
 * 必须排在 theme.scss 之后：它读 --mx-* 令牌，并给出安全区变量的 env() 回落值。 */
@import './styles/app-shell.scss';

page {
  background-color: $paper;
  color: $ink;
  font-family: $font-body;
  font-size: $fs-body;
  line-height: $lh-body;
  -webkit-font-smoothing: antialiased;
}

view,
text,
input,
textarea,
button {
  box-sizing: border-box;
}

image {
  display: block;
}

/* ---------- 备案页脚（H5 全站注入，见 src/site-footer.ts） ---------- */
/* 颜色全部走 --mx-* 变量，深色模式自动跟随；两个号不允许截断，窄屏换行堆叠。 */
.mx-beian {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8rpx $sp-2;
  box-sizing: border-box;
  max-width: 100%;
  margin-top: $sp-6;
  padding-top: $sp-3;
  border-top: 1rpx solid $paper-3;
  text-align: center;
}

/* 挂在 .page 外侧（如 .halo）时页面没有内边距，由页脚补左右与底部安全区 */
.mx-beian--edge {
  padding-left: $sp-4;
  padding-right: $sp-4;
  padding-bottom: calc(#{$sp-4} + var(--mx-safe-bottom, 0px));
}

.mx-beian-link {
  font-family: $font-mono;
  font-size: $fs-micro;
  line-height: 1.6;
  letter-spacing: 0.5rpx;
  /* 页脚链接走彩色前景（靛蓝），浅/深两套 token 均 ≥ 4.5:1。 */
  color: $acc-2;
  text-decoration: none;
  overflow-wrap: anywhere;
}

@media (hover: hover) {
  .mx-beian-link:hover {
    color: $acc-1;
  }
}

.mx-beian-link:active {
  color: $acc-1;
}

/* ---------- 右侧浮动滚动按钮组（H5 全站注入，见 src/site-scroll-buttons.ts） ---------- */
/* 尺寸用 px：这是贴视口控件，不能跟随 750 设计稿缩放（320px 屏上 rpx 会把 44px 缩到 37px），
 * 颜色全部走 --mx-* 变量，深色模式自动跟随；right / bottom 由脚本按版心、底部条与页脚实时改写。 */
.mx-scroll-fab {
  position: fixed;
  right: var(--mx-fab-right, 12px);
  bottom: var(--mx-fab-bottom, 24px);
  /* 高于商城结算条 / 操作坞，低于 tabBar 与弹层，避免盖住模态框 */
  z-index: 95;
  display: flex;
  flex-direction: column;
  gap: 8px;
  opacity: 0;
  visibility: hidden;
  transform: translateY(6px);
  pointer-events: none;
  transition: opacity 0.18s ease, transform 0.18s ease, visibility 0.18s;
}

/* 至少有一枚按钮需要出现时整组淡入 */
.mx-scroll-fab.is-on {
  opacity: 1;
  visibility: visible;
  transform: none;
  pointer-events: auto;
}

.mx-scroll-fab__btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  width: 44px;
  height: 44px;
  margin: 0;
  padding: 0;
  appearance: none;
  -webkit-appearance: none;
  -webkit-tap-highlight-color: transparent;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
  background: $shell;
  box-shadow: $shadow-card;
  font-family: $font-body;
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease, transform 0.12s ease;
}

/* 已在顶部 / 已到底时单独隐藏对应按钮，位置随之收紧 */
.mx-scroll-fab__btn[data-off] {
  display: none;
}

.mx-scroll-fab__btn:focus-visible {
  outline: 2px solid $brand;
  outline-offset: 2px;
}

.mx-scroll-fab__arrow {
  font-family: $font-mono;
  font-size: 14px;
  line-height: 1;
  color: $brand;
}

.mx-scroll-fab__text {
  font-size: 10px;
  line-height: 1.2;
  letter-spacing: 0.5px;
  color: $ink-3;
}

@media (hover: hover) {
  .mx-scroll-fab__btn:hover {
    border-color: $ink-4;
  }

  .mx-scroll-fab__btn:hover .mx-scroll-fab__text {
    color: $ink;
  }
}

.mx-scroll-fab__btn:active {
  transform: scale(0.96);
}

/* 系统开启「减少动态效果」时不再做淡入与按压动画 */
@media (prefers-reduced-motion: reduce) {
  .mx-scroll-fab,
  .mx-scroll-fab__btn {
    transition: none;
  }
}

/* 购物车 Tab 角标：沿用品牌青底 + 实心白字，与首页头部、我的页入口角标同一套令牌，
 * 不新造色值；深浅色下白字在品牌青底上对比度均成立。 */
.uni-tabbar__badge {
  background: $brand !important;
  color: $on-solid !important;
}

/* 桌面宽屏（≥1000px）改用 mx-bar 顶部导航，隐藏 uni-app 生成的底部 tabBar，
 * 避免标签栏在宽屏中央悬浮；移动端保持原样，不受影响。 */
@media (min-width: 1000px) {
  uni-tabbar {
    display: none !important;
  }
}
</style>
