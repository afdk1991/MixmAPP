/**
 * H5 页面级 SEO meta（docs/53 C9）。
 *
 * SPA 路由切换时 index.html 的全局 title/description 不会变，分享卡片一律是首页信息。
 * 这里在页面 onMounted 时按页面写入 title 与 description，离开时恢复基线，
 * 非 H5 端（小程序 / App）直接 no-op，不触碰宿主不存在的 document。
 *
 * 零新依赖；不改动构建期 SEO 静态快照（scripts/generate-seo.mjs）既有产物。
 */
import { onMounted, onUnmounted } from 'vue';
import { canUseDom } from '../platform';

const BASE_TITLE = 'MixmAPP 五金商城 · 工业标准件 B2B 在线采购';
const BASE_DESCRIPTION = '分类、规格与项目号检索贯通手机网页与安卓端；账号、购物车和订单在各端同步。';
const DESCRIPTION_SELECTOR = 'meta[name="description"]';

function readBaseline(): { title: string; description: string } {
  const meta = document.querySelector<HTMLMetaElement>(DESCRIPTION_SELECTOR);
  return {
    title: document.title || BASE_TITLE,
    description: meta?.getAttribute('content') || BASE_DESCRIPTION,
  };
}

function write(title: string, description: string): void {
  document.title = title;
  let meta = document.querySelector<HTMLMetaElement>(DESCRIPTION_SELECTOR);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'description');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', description);
}

/**
 * @param title 页面标题；会自动拼上站点名，避免每页重复写品牌后缀。
 * @param description 可选页面描述；不传时沿用当前 meta 或站点基线描述。
 */
export function usePageMeta(title: string, description?: string): void {
  if (!canUseDom()) return;

  let baseline = { title: BASE_TITLE, description: BASE_DESCRIPTION };

  onMounted(() => {
    baseline = readBaseline();
    const fullTitle = title.includes('MixmAPP') ? title : `${title} · MixmAPP`;
    write(fullTitle, description || baseline.description);
  });

  onUnmounted(() => {
    write(baseline.title, baseline.description);
  });
}
