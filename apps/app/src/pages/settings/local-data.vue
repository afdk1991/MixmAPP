<template>
  <view class="page">
    <mx-bar title="本机数据" />

    <view class="sheet block">
      <mx-section-header
        title="本机存储自助清理"
        hint="本页只读取与清理本机保存的数据，不请求网络；占用按字符串长度估算，与系统实际占用可能存在偏差。"
      />
      <view class="rule" />
      <text class="hint note">清理「登录态」后需要重新登录；清理「隐私同意记录」后，下次注册或相关流程会重新征得同意。</text>
    </view>

    <view v-for="cat in categories" :key="cat.key" class="sheet block">
      <mx-section-header :title="cat.label" :hint="cat.description">
        <template #action>
          <text class="cat-meta mono">{{ cat.count }} 项 · 估算 {{ formatBytes(cat.bytes) }}</text>
        </template>
      </mx-section-header>
      <view class="rule" />

      <view v-if="cat.items.length" class="item-list">
        <mx-list-row
          v-for="item in cat.items"
          :key="`${cat.key}-${item.label}`"
          :title="item.label"
          :hint="channelLabel(item.channel)"
          :value="formatBytes(item.bytes)"
        />
      </view>
      <mx-state v-else variant="empty" title="暂无本机记录" />

      <text class="cat-consequence">{{ cat.consequence }}</text>

      <view class="cat-actions">
        <view
          class="btn btn--ghost btn--sm"
          :class="{ 'btn--disabled': cat.count === 0 }"
          hover-class="is-press"
          @tap="askClearCategory(cat)"
        >
          <text class="btn-text">清理本类</text>
        </view>
      </view>
    </view>

    <view class="sheet block danger-block">
      <mx-section-header
        title="一键清空本机数据"
        hint="清除上面全部分类在本机保存的记录；服务端账号与订单数据不受影响。"
      />
      <view class="rule" />
      <text class="hint">当前共 {{ totalCount }} 项本机记录。</text>
    </view>

    <!-- 吸底危险动作：无本机记录时禁用，不伪造清理成功 -->
    <mx-action-bar
      primary-text="一键清空"
      primary-kind="danger"
      :primary-disabled="totalCount === 0"
      @primary="askClearAll"
    />

    <text class="foot mono">© 2026 MIXMAPP</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import {
  STORAGE_CATEGORY_META,
  STORAGE_CATEGORY_ORDER,
  clearCategory,
  formatBytes,
  scanStorage,
  type StorageCategoryKey,
  type StorageChannel,
  type StorageItemStat,
} from '../../storage-map';
import { clearTokens } from '../../api/client';
import { session } from '../../stores/session';
import { showDangerModal } from '../../modal';
import MxSectionHeader from '../../components/mx-section-header/mx-section-header.vue';
import MxListRow from '../../components/mx-list-row/mx-list-row.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxActionBar from '../../components/mx-action-bar/mx-action-bar.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('本机数据', '查看与清理本机保存的账号、缓存与设备记录。');

type CategoryView = {
  key: StorageCategoryKey;
  label: string;
  description: string;
  consequence: string;
  count: number;
  bytes: number;
  items: { label: string; channel: StorageChannel; bytes: number }[];
};

const stats = ref<StorageItemStat[]>([]);

const CHANNEL_LABEL: Record<StorageChannel, string> = {
  uni: '本机存储',
  local: '网页存储',
  preferences: '原生偏好',
};

function channelLabel(channel: StorageChannel): string {
  return CHANNEL_LABEL[channel];
}

/** 同一 key 在多通道落盘时按条目合并计数，避免一次记录重复累加。 */
const categories = computed<CategoryView[]>(() => {
  const byCategory = new Map<StorageCategoryKey, Map<string, { channel: StorageChannel; bytes: number }>>();
  for (const stat of stats.value) {
    if (!stat.exists) continue;
    const bucket = byCategory.get(stat.entry.category) ?? new Map();
    const prev = bucket.get(stat.entry.label) ?? { channel: stat.channel, bytes: 0 };
    prev.bytes += stat.bytes;
    bucket.set(stat.entry.label, prev);
    byCategory.set(stat.entry.category, bucket);
  }

  return STORAGE_CATEGORY_ORDER.map((key) => {
    const meta = STORAGE_CATEGORY_META[key];
    const bucket = byCategory.get(key) ?? new Map();
    const items = [...bucket.entries()].map(([label, item]) => ({ label, ...item }));
    const bytes = items.reduce((sum, item) => sum + item.bytes, 0);
    return {
      key,
      label: meta.label,
      description: meta.description,
      consequence: meta.consequence,
      count: items.length,
      bytes,
      items,
    };
  });
});

const totalCount = computed(() => categories.value.reduce((sum, cat) => sum + cat.count, 0));

async function refresh(): Promise<void> {
  stats.value = await scanStorage();
}

onShow(() => {
  void refresh();
});

/** 清理登录态后同步重置内存会话，避免页面仍持有已失效的账号资料。 */
function resetLocalSession(): void {
  clearTokens();
  uni.removeStorageSync('mixmapp:user');
  uni.removeStorageSync('mixmapp:adminToken');
  session.user = null;
  session.accessToken = null;
}

function askClearCategory(cat: CategoryView): void {
  if (cat.count === 0) return;
  showDangerModal({
    title: `清理「${cat.label}」`,
    content: cat.consequence,
    cancelText: '取消',
    confirmText: '清理',
    success: (res) => {
      if (!res.confirm) return;
      clearCategory(cat.key);
      if (cat.key === 'auth') resetLocalSession();
      void refresh();
      uni.showToast({ title: '已清理', icon: 'none' });
    },
  });
}

function askClearAll(): void {
  if (totalCount.value === 0) return;
  showDangerModal({
    title: '一键清空本机数据',
    content: '将清除登录态、隐私同意记录及其它本机保存的数据；清理后需要重新登录，服务端账号与订单不受影响。',
    cancelText: '取消',
    confirmText: '全部清空',
    success: (res) => {
      if (!res.confirm) return;
      for (const key of STORAGE_CATEGORY_ORDER) clearCategory(key);
      resetLocalSession();
      void refresh();
      uni.showToast({ title: '本机数据已清空', icon: 'none' });
    },
  });
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
  /* 吸底一键清空占用底部空间：给 mx-action-bar 与安全区留位 */
  padding: $sp-4 $page-x calc(200rpx + var(--mx-safe-bottom) + var(--mx-ime-bottom));
}

.block {
  margin-top: $sp-3;
  padding: $sp-4;
}

.block .rule {
  margin-top: $sp-2;
  margin-bottom: $sp-2;
}

.note {
  margin-top: 12rpx;
}

.cat-meta {
  font-size: $fs-micro;
  color: $ink-3;
  text-align: right;
}

.item-list {
  margin-top: $sp-2;
}

.cat-consequence {
  display: block;
  margin-top: $sp-2;
  font-size: $fs-micro;
  line-height: 1.6;
  color: $ink-3;
}

.cat-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: $sp-3;
}

.danger-block {
  margin-top: $sp-4;
}

.btn-text {
  font-size: $fs-meta;
  color: $acc-2;
}

.foot {
  display: block;
  margin-top: $sp-6;
  text-align: center;
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $ink-4;
}
</style>
