<template>
  <view class="page">
    <mx-bar title="我的收藏" />
    <view class="head">
      <text class="eyebrow">FAVORITES</text>
      <text class="sub mono">{{ totalText }}</text>
    </view>

    <!-- 收藏夹切换：默认夹带「默认」角标；切换即重新拉条目 -->
    <!-- 外层 view 承载 group/aria-label，mx-chip 自身已带 aria-pressed 表示选中态 -->
    <view v-if="folders.length" role="group" aria-label="收藏夹筛选">
      <scroll-view scroll-x class="folders">
        <mx-chip
          v-for="folder in folders"
          :key="folder.id"
          :label="folder.name"
          :active="folder.id === activeId"
          @select="selectFolder(folder.id)"
        >
          <text class="folder-count mono">{{ folder.itemCount }}</text>
          <view v-if="folder.isDefault && !folder.name.includes('默认')" class="folder-flag">
            <text class="folder-flag-text mono">默认</text>
          </view>
        </mx-chip>
      </scroll-view>
    </view>

    <!-- 夹级操作：新建 / 设默认 / 重命名 / 复制 / 删除 / 清空（默认夹不可删） -->
    <view v-if="activeFolder" class="ops">
      <view class="btn btn--ghost btn--sm op" role="button" aria-label="新建收藏夹" hover-class="is-press" @tap="askCreate">新建夹</view>
      <view
        v-if="!activeFolder.isDefault"
        class="btn btn--ghost btn--sm op"
        role="button"
        aria-label="将当前收藏夹设为默认"
        hover-class="is-press"
        @tap="askSetDefault"
      >
        设为默认
      </view>
      <view
        v-if="!activeFolder.isDefault"
        class="btn btn--ghost btn--sm op"
        role="button"
        aria-label="重命名当前收藏夹"
        hover-class="is-press"
        @tap="askRename"
      >
        重命名
      </view>
      <view class="btn btn--ghost btn--sm op" role="button" aria-label="复制当前收藏夹" hover-class="is-press" @tap="askCopy">复制收藏夹</view>
      <view
        v-if="!activeFolder.isDefault"
        class="btn btn--ghost btn--sm op"
        role="button"
        aria-label="删除当前收藏夹"
        hover-class="is-press"
        @tap="askDelete"
      >
        删除夹
      </view>
      <view class="btn btn--ghost btn--sm op" role="button" aria-label="清空当前收藏夹" hover-class="is-press" @tap="askClear">
        {{ busy === 'clear' ? '清空中…' : '清空' }}
      </view>
    </view>

    <mx-skeleton-list v-if="loading" :count="2" type="row" />

    <mx-state
      v-else-if="error"
      variant="error"
      title="收藏没打开"
      :text="error"
      action-text="重新加载"
      @action="loadAll"
    />

    <mx-state
      v-else-if="items.length === 0"
      variant="empty"
      title="这个收藏夹还是空的"
      text="去商品详情页点「收藏商品」就会出现在这里。"
    >
      <view class="btn btn--deep empty-btn" role="button" aria-label="去商城浏览商品" hover-class="is-press" @tap="goMall">去商城</view>
    </mx-state>

    <view v-else class="list">
      <view v-for="item in visibleItems" :key="item.id" class="sheet fav">
        <view class="fav-cover" :style="tintOf(item)" role="button" :aria-label="`查看「${item.title}」商品详情`" hover-class="is-press" @tap="openDetail(item)">
          <image
            v-if="coverOf(item)"
            class="fav-cover-img"
            :src="coverOf(item)"
            mode="aspectFill"
            lazy-load
            @error="markBroken(coverOf(item))"
          />
          <view v-else class="fav-cover-placeholder">
            <mx-icon name="box" :size="52" tone="ink2" :on-tint="coverTint({ cover: item.cover })" />
          </view>
        </view>
        <view class="fav-body">
          <text class="fav-title" role="button" :aria-label="`查看「${item.title}」商品详情`" hover-class="is-press" @tap="openDetail(item)">{{ item.title }}</text>
          <view class="fav-foot">
            <text v-if="item.available" class="fav-price mono">¥{{ price(item.priceFen) }}<text v-if="item.unit" class="fav-unit"> / {{ item.unit }}</text></text>
            <text v-else class="fav-off mono">商品已下架</text>
            <view class="fav-actions">
              <view class="fav-remove" role="button" :aria-label="`把「${item.title}」移动到其它收藏夹`" hover-class="is-press" @tap="askMove(item)">
                <text class="fav-remove-text mono">移动</text>
              </view>
              <view class="fav-remove" role="button" :aria-label="`从收藏夹移除「${item.title}」`" hover-class="is-press" @tap="askRemove(item)">
                <text class="fav-remove-text mono">移除</text>
              </view>
            </view>
          </view>
        </view>
      </view>
      <!-- C5：触底 / 按钮分页，沿用商城 PAGE_SIZE + noMore + loadMore 口径 -->
      <view class="list-foot">
        <view
          v-if="!noMore"
          class="btn btn--ghost btn--sm load-more"
          role="button"
          aria-label="加载更多收藏"
          hover-class="is-press"
          @tap="loadMore"
        >加载更多</view>
        <text v-else class="micro mono">已展示全部 {{ items.length }} 件收藏</text>
      </view>
    </view>

    <view v-if="items.length" class="foot">
      <text class="micro mono">收藏夹由服务端保存 · 价格以商品页实时价为准</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onReachBottom, onShow } from '@dcloudio/uni-app';
import type { FavoriteFolderDto, FavoriteItemDto } from '@mixmapp/contracts';
import { mallApi, productCover, coverTint } from '../../api/client';
import { usePageMeta } from '../../composables/use-page-meta';
import { ROUTES } from '../../routes';
import { goTo } from '../../navigation';
import { showDangerModal } from '../../modal';
import MxIcon from '../../components/mx-icon/mx-icon.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxChip from '../../components/mx-chip/mx-chip.vue';
import MxSkeletonList from '../../components/mx-skeleton-list/mx-skeleton-list.vue';

usePageMeta('我的收藏', '按收藏夹管理已收藏的商品，价格以商品页实时价为准。');

const folders = ref<FavoriteFolderDto[]>([]);
const items = ref<FavoriteItemDto[]>([]);
const activeId = ref('');
const loading = ref(false);
const error = ref('');

/** C5：接口一次性下发全量条目，这里只按页渲染，避免长列表一次铺开（取数口径不变）。 */
const PAGE_SIZE = 20;
const visibleCount = ref(PAGE_SIZE);
const visibleItems = computed(() => items.value.slice(0, visibleCount.value));
const noMore = computed(() => visibleCount.value >= items.value.length);

function resetPage(): void {
  visibleCount.value = PAGE_SIZE;
}

function loadMore(): void {
  if (noMore.value) return;
  visibleCount.value = Math.min(visibleCount.value + PAGE_SIZE, items.value.length);
}

onReachBottom(() => loadMore());
/** 正在进行的夹级操作：set-default / copy / clear，用于按钮态与防重 */
const busy = ref('');
/** 取图失败的封面，退回自有占位图标（色值 cover 不能直接塞进 image） */
const broken = ref<Set<string>>(new Set());

const activeFolder = computed<FavoriteFolderDto | undefined>(() =>
  folders.value.find((f) => f.id === activeId.value),
);

const totalText = computed(() => {
  if (!folders.value.length) return 'NO FOLDERS';
  const total = folders.value.reduce((sum, f) => sum + f.itemCount, 0);
  return `${folders.value.length} FOLDERS · ${total} ITEMS`;
});

function price(fen: number): string {
  return (fen / 100).toFixed(2);
}

/** 有图用图；无图（cover 是色值或空）退回自有占位图标，与商城列表同口径 */
function coverOf(item: FavoriteItemDto): string {
  const src = productCover(item);
  if (!src) return '';
  return broken.value.has(src) ? '' : src;
}

function markBroken(src: string): void {
  if (!src) return;
  broken.value = new Set(broken.value).add(src);
}

/** 无图商品的占位底色：cover 是十六进制色值时直接用 */
function tintOf(item: FavoriteItemDto): Record<string, string> {
  const tint = coverTint(item);
  return tint ? { background: tint } : {};
}

function toast(title: string): void {
  uni.showToast({ title, icon: 'none' });
}

function goMall(): void {
  goTo(ROUTES.mall);
}

function openDetail(item: FavoriteItemDto): void {
  if (!item.available) {
    toast('商品已下架，暂无详情');
    return;
  }
  goTo(`${ROUTES.mallDetail}?id=${encodeURIComponent(item.productId)}`);
}

/** 拉收藏夹列表：首次访问服务端会懒创建「默认收藏夹」 */
async function loadFolders(): Promise<void> {
  const list = await mallApi.listFavoriteFolders();
  folders.value = Array.isArray(list) ? list : [];
  // 保持当前选中；失效时回落到默认夹，再退回第一个
  const stillThere = folders.value.some((f) => f.id === activeId.value);
  if (!stillThere) {
    activeId.value =
      folders.value.find((f) => f.isDefault)?.id ?? folders.value[0]?.id ?? '';
  }
}

async function loadItems(): Promise<void> {
  if (!activeId.value) {
    items.value = [];
    resetPage();
    return;
  }
  const list = await mallApi.listFavoriteItems(activeId.value);
  items.value = Array.isArray(list) ? list : [];
  resetPage();
}

async function loadAll(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    await loadFolders();
    await loadItems();
  } catch (e) {
    const message = e instanceof Error ? e.message : '收藏夹加载失败';
    if (message.includes('登录') || message.includes('未授权')) {
      uni.navigateTo({ url: ROUTES.login });
      return;
    }
    error.value = message;
  } finally {
    loading.value = false;
  }
}

async function selectFolder(folderId: string): Promise<void> {
  if (folderId === activeId.value) return;
  activeId.value = folderId;
  loading.value = true;
  error.value = '';
  try {
    await loadItems();
  } catch (e) {
    error.value = e instanceof Error ? e.message : '收藏条目加载失败';
  } finally {
    loading.value = false;
  }
}

function askRemove(item: FavoriteItemDto): void {
  showDangerModal({
    title: '移除收藏',
    content: `把「${item.title}」移出当前收藏夹？`,
    confirmText: '移除',
    success: (res) => {
      if (res.confirm) void doRemove(item);
    },
  });
}

async function doRemove(item: FavoriteItemDto): Promise<void> {
  try {
    await mallApi.removeFavorite(item.productId, activeId.value);
    items.value = items.value.filter((i) => i.id !== item.id);
    // 同步各夹计数，避免退回列表时角标还是旧值
    await loadFolders();
    toast('已移除');
  } catch (e) {
    toast(e instanceof Error ? e.message : '移除失败');
  }
}

function askSetDefault(): void {
  const folder = activeFolder.value;
  if (!folder || busy.value) return;
  uni.showModal({
    title: '设为默认收藏夹',
    content: `之后收藏的商品会默认进入「${folder.name}」。`,
    confirmText: '设为默认',
    success: (res) => {
      if (res.confirm) void doSetDefault();
    },
  });
}

async function doSetDefault(): Promise<void> {
  if (!activeFolder.value || busy.value) return;
  busy.value = 'set-default';
  try {
    await mallApi.setDefaultFavoriteFolder(activeFolder.value.id);
    await loadFolders();
    toast('已设为默认');
  } catch (e) {
    toast(e instanceof Error ? e.message : '设置失败');
  } finally {
    busy.value = '';
  }
}

function askCopy(): void {
  if (!activeFolder.value || busy.value) return;
  uni.showModal({
    title: '复制收藏夹',
    content: `把「${activeFolder.value.name}」复制一份（含全部条目）？`,
    confirmText: '复制',
    success: (res) => {
      if (res.confirm) void doCopy();
    },
  });
}

async function doCopy(): Promise<void> {
  if (!activeFolder.value || busy.value) return;
  busy.value = 'copy';
  try {
    const created = await mallApi.copyFavoriteFolder(activeFolder.value.id);
    await loadFolders();
    activeId.value = created.id;
    await loadItems();
    toast('已复制');
  } catch (e) {
    toast(e instanceof Error ? e.message : '复制失败');
  } finally {
    busy.value = '';
  }
}

function askClear(): void {
  if (!activeFolder.value || busy.value) return;
  if (activeFolder.value.itemCount === 0) {
    toast('收藏夹已经是空的');
    return;
  }
  showDangerModal({
    title: '清空收藏夹',
    content: `清空「${activeFolder.value.name}」里的 ${activeFolder.value.itemCount} 个商品？收藏夹本身会保留。`,
    confirmText: '清空',
    success: (res) => {
      if (res.confirm) void doClear();
    },
  });
}

async function doClear(): Promise<void> {
  if (!activeFolder.value || busy.value) return;
  busy.value = 'clear';
  try {
    await mallApi.clearFavoriteFolder(activeFolder.value.id);
    items.value = [];
    await loadFolders();
    toast('已清空');
  } catch (e) {
    toast(e instanceof Error ? e.message : '清空失败');
  } finally {
    busy.value = '';
  }
}

function askCreate(): void {
  if (busy.value) return;
  uni.showModal({
    title: '新建收藏夹',
    editable: true,
    placeholderText: '输入收藏夹名称（1–40 字）',
    confirmText: '创建',
    success: (res) => {
      const name = (res.content ?? '').trim();
      if (res.confirm && name) void doCreate(name);
    },
  });
}

async function doCreate(name: string): Promise<void> {
  busy.value = 'create';
  try {
    const created = await mallApi.createFavoriteFolder(name);
    await loadFolders();
    activeId.value = created.id;
    await loadItems();
    toast('已创建收藏夹');
  } catch (e) {
    toast(e instanceof Error ? e.message : '创建失败');
  } finally {
    busy.value = '';
  }
}

function askRename(): void {
  const folder = activeFolder.value;
  if (!folder || busy.value) return;
  uni.showModal({
    title: '重命名收藏夹',
    editable: true,
    content: folder.name,
    placeholderText: '输入新名称（1–40 字）',
    confirmText: '保存',
    success: (res) => {
      const name = (res.content ?? '').trim();
      if (res.confirm && name) void doRename(name);
    },
  });
}

async function doRename(name: string): Promise<void> {
  if (!activeFolder.value || busy.value) return;
  busy.value = 'rename';
  try {
    await mallApi.renameFavoriteFolder(activeFolder.value.id, name);
    await loadFolders();
    toast('已重命名');
  } catch (e) {
    toast(e instanceof Error ? e.message : '重命名失败');
  } finally {
    busy.value = '';
  }
}

function askDelete(): void {
  const folder = activeFolder.value;
  if (!folder || busy.value) return;
  showDangerModal({
    title: '删除收藏夹',
    content: `删除「${folder.name}」？夹内 ${folder.itemCount} 个收藏条目会一并移除，不可恢复。`,
    confirmText: '删除',
    success: (res) => {
      if (res.confirm) void doDelete();
    },
  });
}

async function doDelete(): Promise<void> {
  if (!activeFolder.value || busy.value) return;
  busy.value = 'delete';
  try {
    await mallApi.deleteFavoriteFolder(activeFolder.value.id);
    await loadFolders();
    await loadItems();
    toast('已删除收藏夹');
  } catch (e) {
    toast(e instanceof Error ? e.message : '删除失败');
  } finally {
    busy.value = '';
  }
}

function askMove(item: FavoriteItemDto): void {
  const targets = folders.value.filter((f) => f.id !== activeId.value);
  if (!targets.length) {
    toast('暂无其它收藏夹，可先新建一个');
    return;
  }
  uni.showActionSheet({
    itemList: targets.map((t) => t.name),
    success: (res) => {
      const target = targets[res.tapIndex];
      if (target) void doMove(item, target.id);
    },
  });
}

async function doMove(item: FavoriteItemDto, targetFolderId: string): Promise<void> {
  try {
    await mallApi.moveFavoriteItem(item.productId, targetFolderId, activeId.value);
    items.value = items.value.filter((i) => i.id !== item.id);
    await loadFolders();
    toast('已移动');
  } catch (e) {
    toast(e instanceof Error ? e.message : '移动失败');
  }
}

// 从商品详情页收藏后返回本页需要看到最新条目，因此用 onShow 而不是 onLoad
onShow(() => {
  void loadAll();
});
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
  padding: 0 $page-x calc($sp-8 + var(--mx-safe-bottom));
}

/* ---------- 页头：eyebrow + 等宽计数（页面名在 mx-bar，这里不重复） ---------- */
.head {
  padding: $sp-4 0 $sp-4;
}

.sub {
  display: block;
  margin-top: 8rpx;
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $ink-3;
}

/* ---------- 收藏夹 chips ---------- */
.folders {
  display: flex;
  gap: $sp-2;
  white-space: nowrap;
  margin-bottom: $sp-3;
}

.folder {
  display: inline-flex;
  align-items: center;
  height: 72rpx;
  margin-right: 16rpx;
  padding: 0 24rpx;
  border-radius: $r-pill;
  background: $shell;
  box-shadow: $shadow-card;
}

.folder--on {
  background: $brand-deep;
}

.folder-name {
  font-size: $fs-meta;
  color: $ink;
  max-width: 320rpx;
  overflow: hidden;
  text-overflow: ellipsis;
}

.folder--on .folder-name {
  color: $on-solid;
}

.folder-count {
  font-size: $fs-micro;
  color: $ink-4;
}

.folder--on .folder-count {
  color: $on-solid;
  opacity: 0.72;
}

.folder-flag {
  margin-left: 12rpx;
  padding: 2rpx 12rpx;
  border-radius: $r-pill;
  background: $brand-soft;
  display: inline-flex;
  align-items: center;
}

.folder--on .folder-flag {
  background: $on-deep-soft;
}

.folder-flag-text {
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $brand-deep;
}

.folder--on .folder-flag-text {
  color: $on-solid;
}

/* ---------- 夹操作 ---------- */
.ops {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-bottom: $sp-3;
}

.op {
  min-width: 180rpx;
}

/* ---------- 条目 ---------- */
.fav {
  display: flex;
  padding: $sp-3;
  margin-bottom: $sp-3;
}

.fav-cover {
  width: 160rpx;
  height: 160rpx;
  flex-shrink: 0;
  border-radius: $r-sm;
  overflow: hidden;
  background: $paper-2;
}

.fav-cover-img {
  width: 100%;
  height: 100%;
}

.fav-cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.fav-body {
  flex: 1;
  min-width: 0;
  margin-left: $sp-3;
  display: flex;
  flex-direction: column;
}

.fav-title {
  font-size: $fs-meta;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
  color: $ink;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  white-space: normal;
}

.fav-unit {
  margin-left: 6rpx;
  font-size: $fs-micro;
  font-weight: 400;
  color: $ink-4;
}

.fav-foot {
  margin-top: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: $sp-2;
}

.fav-price {
  font-size: 32rpx;
  font-weight: 800;
  color: $acc-4;
}

.fav-off {
  font-size: $fs-micro;
  color: $ink-4;
}

.fav-actions {
  display: flex;
  align-items: center;
}

.fav-remove {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 2rpx 0 2rpx 20rpx;
  background: transparent;
}

.fav-remove-text {
  font-size: $fs-micro;
  color: $ink-4;
}

/* ---------- 分页 / 空态 ---------- */
.list-foot {
  display: flex;
  justify-content: center;
  padding: $sp-2 0 $sp-3;
}

.load-more {
  min-width: 240rpx;
}

.empty-btn {
  margin-top: $sp-1;
  min-width: 240rpx;
}

.foot {
  padding: $sp-3 0 $sp-6;
  text-align: center;
}
</style>
