/**
 * 统一平台判断层（docs/53 C7）。
 *
 * 背景：全项目 18 页 0 处条件编译，跨端差异靠散落的运行时守卫
 * （`typeof window !== 'undefined'`、`globalThis.Capacitor.isNativePlatform()`）。
 * 这里把判断收敛到一处，页面只读语义化常量，不再各自探测宿主对象。
 *
 * 约束：零新依赖、零编译期宏；**不改变已上线的运行时行为**，只做可复用封装。
 * 现有页面的守卫可逐步迁移，迁移前后真值必须一致。
 */

export type MxPlatform = 'h5' | 'mp' | 'app' | 'unknown';

interface CapacitorLike {
  isNativePlatform?: () => boolean;
}

function readCapacitor(): CapacitorLike | undefined {
  const g = globalThis as unknown as { Capacitor?: CapacitorLike };
  return g.Capacitor;
}

/** 是否处于浏览器 / H5 宿主（含 Capacitor WebView，其本质仍是 H5 运行时）。 */
export function isH5(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/** 是否运行在 Capacitor / App 原生壳内（WebView 有原生桥）。 */
export function isApp(): boolean {
  const cap = readCapacitor();
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

/** 是否微信小程序运行时（存在 wx 全局且无 document）。 */
export function isMp(): boolean {
  if (isH5()) return false;
  const g = globalThis as unknown as { wx?: unknown };
  return Boolean(g.wx);
}

/** 当前平台，供需要分支的页面统一取值。 */
export function currentPlatform(): MxPlatform {
  if (isApp()) return 'app';
  if (isH5()) return 'h5';
  if (isMp()) return 'mp';
  return 'unknown';
}

/** 是否可直接写入 document（页面级 SEO meta 等 H5 专属逻辑的守卫）。 */
export function canUseDom(): boolean {
  return isH5();
}
