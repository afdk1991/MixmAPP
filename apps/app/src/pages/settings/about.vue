<template>
  <view class="page">
    <mx-bar title="关于 MixmAPP" />

    <view class="brand">
      <text class="brand-word">MixmAPP</text>
      <view class="brand-meta">
        <text class="brand-ver mono" role="button" aria-label="版本号隐藏入口" hover-class="is-press" @tap="secretTap">V{{ APP_VERSION }}</text>
        <text class="brand-env mono">ENV · {{ envText }}</text>
      </view>
      <text class="brand-lede">uni-app 单码多端 · 内置发号中心</text>
    </view>

    <!-- 服务端能力：加载 / 错误 / 空 / 列表四态由 mx-state 收口；能力口径只认 /meta 下发 -->
    <view class="sheet block">
      <mx-section-header
        title="服务端能力"
        hint="能用什么由服务端下发；未配置的渠道不在页面占位，off / dev / console 按原口径展示。"
      />
      <view class="rule" />
      <mx-state
        v-if="!meta && error"
        variant="error"
        title="服务端能力没读到"
        :text="error"
        action-text="重试"
        @action="reloadMeta"
      />
      <mx-state v-else-if="!meta" variant="loading" title="正在读取服务端能力…" />
      <view v-else-if="capabilities.length" class="cap-list">
        <mx-list-row v-for="cap in capabilities" :key="cap.key" :title="cap.label">
          <template #action>
            <text class="cap-val" :class="{ 'cap-val--off': !cap.on }">{{ cap.value }}</text>
          </template>
        </mx-list-row>
      </view>
      <mx-state
        v-else
        variant="empty"
        title="暂无可展示的第三方能力"
        text="登录、支付等渠道开通后会出现在这里。"
      />
      <text v-if="meta" class="cap-note">发号策略：{{ meta.ids.current }}</text>
    </view>

    <!-- 运行环境 -->
    <view class="sheet block">
      <mx-section-header title="运行环境" hint="同一套代码，按端注入不同的 API 基址与平台信息。" />
      <view class="rule" />
      <mx-list-row title="当前平台" :value="platform" />
      <mx-list-row :title="`API 基址 · ${apiBaseSource}`" :value="apiBase" />
      <mx-list-row title="上次启动" :value="lastLaunch" />
    </view>

    <!-- 本机信息：仅登录态采集，游客态用 mx-state 兜底，不编造设备值 -->
    <view class="sheet block">
      <mx-section-header title="本机信息" hint="仅在登录态采集，用于设备风控与售后定位。" />
      <view class="rule" />
      <block v-if="loggedIn && deviceSnapshot">
        <mx-list-row title="设备号">
          <template #action>
            <view class="device-id">
              <text class="v--mono mono">······{{ deviceSnapshot.deviceId.slice(-6) }}</text>
              <text class="device-copy mono" hover-class="is-press" @tap="copyDeviceId">复制</text>
            </view>
          </template>
        </mx-list-row>
        <mx-list-row title="系统" :value="deviceOsText || '—'" />
        <mx-list-row title="网络类型" :value="deviceNetworkText" />
      </block>
      <mx-state
        v-else
        variant="empty"
        title="登录后查看本机设备信息"
        text="设备快照仅在登录态采集。"
      />
    </view>

    <text class="foot mono">© 2026 MIXMAPP</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import { API_BASE, API_BASE_SOURCE, metaApi, ApiError, applyMetaFlags, applyMetaThirdParty } from '../../api/client';
import { getDeviceSnapshot, networkTypeLabel, type DeviceSnapshot } from '../../device';
import { session } from '../../stores/session';
import { APP_VERSION } from '../../version';
import { ROUTES } from '../../routes';
import { goTo } from '../../navigation';
import MxSectionHeader from '../../components/mx-section-header/mx-section-header.vue';
import MxListRow from '../../components/mx-list-row/mx-list-row.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('关于与能力', '服务端能力开关、运行环境、版本与本机信息。');

type MetaInfo = {
  env: string;
  ids: { strategies: string[]; current: string };
  thirdParty: Record<string, string>;
};

const env = ref('');
const meta = ref<MetaInfo | null>(null);
const error = ref('');
const platform = ref('');
const apiBase = ref(API_BASE);
const API_BASE_SOURCE_TEXT: Record<string, string> = {
  runtime: '运行时注入',
  storage: '本地覆盖',
  build: '构建注入',
  default: '默认同源',
};
const apiBaseSource = ref(API_BASE_SOURCE_TEXT[API_BASE_SOURCE] ?? API_BASE_SOURCE);
const lastLaunch = ref('—');

// ===== 本机信息（契约 docs/39 §6，仅登录态展示） =====
const deviceSnapshot = ref<DeviceSnapshot | null>(null);
const loggedIn = computed(() => Boolean(session.user));
const deviceOsText = computed(() => {
  const s = deviceSnapshot.value;
  if (!s) return '';
  return s.osVersion ? `${s.osName} ${s.osVersion}` : s.osName;
});
const deviceNetworkText = computed(() =>
  networkTypeLabel(deviceSnapshot.value?.networkType ?? 'none'),
);

function copyDeviceId(): void {
  const id = deviceSnapshot.value?.deviceId;
  if (!id) return;
  uni.setClipboardData({
    data: id,
    success: () => uni.showToast({ title: '设备号已复制', icon: 'success' }),
  });
}

/** 对外展示的能力项与中文名；顺序即展示顺序，未在 meta 中出现的项自动跳过。 */
const CAP_LABELS: Record<string, string> = {
  sms: '短信验证码',
  wechatOauth: '微信登录',
  qqOauth: 'QQ 登录',
  githubOauth: 'GitHub 登录',
  appleOauth: 'Apple 登录',
  onekey: '一键登录',
  wechatPay: '微信支付',
  alipay: '支付宝',
  map: '地图服务',
  storage: '对象存储',
  push: '消息推送',
  ai: 'AI 能力',
};

const CAP_VALUE_TEXT: Record<string, string> = {
  off: '未启用',
  dev: '开发态',
  local: '本地',
  console: '控制台',
};

const ENV_TEXT: Record<string, string> = {
  production: '生产',
  staging: '预发布',
  development: '开发',
  test: '测试',
};

const envText = computed(() => (env.value ? (ENV_TEXT[env.value] ?? env.value) : '—'));

/** 隐藏入口：连续点击版本号 5 次进入管理后台；后台面仍由 x-admin-token 守卫。 */
const SECRET_TAPS = 5;
let secretCount = 0;
function secretTap(): void {
  secretCount += 1;
  if (secretCount >= SECRET_TAPS) {
    secretCount = 0;
    goTo(ROUTES.admin);
  }
}

/** oauthProviders 是聚合调试串，不对外展示。 */
const capabilities = computed(() => {
  const third = meta.value?.thirdParty ?? {};
  return Object.keys(CAP_LABELS)
    .filter((key) => key in third)
    .map((key) => {
      const raw = third[key] ?? 'off';
      return {
        key,
        label: CAP_LABELS[key] ?? key,
        on: raw !== 'off',
        value: CAP_VALUE_TEXT[raw] ?? raw,
      };
    });
});

onLoad(() => {
  void reloadMeta();
});

async function reloadMeta(): Promise<void> {
  const info = uni.getSystemInfoSync();
  platform.value = `${info.uniPlatform} · ${info.osName ?? info.platform}`;
  const stored = uni.getStorageSync('mixmapp:lastLaunch') as { at?: string } | '';
  if (stored && stored.at) lastLaunch.value = new Date(stored.at).toLocaleString();
  deviceSnapshot.value = session.user ? getDeviceSnapshot() : null;
  try {
    const data = await metaApi.get();
    applyMetaFlags(data);
    applyMetaThirdParty(data);
    meta.value = data;
    // 版本只认构建期 APP_VERSION，不读服务端 meta.version，避免显示旧版串。
    env.value = data.env;
  } catch (e) {
    error.value = e instanceof ApiError ? `无法连接 API：${e.message}` : '无法连接 API';
  }
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
  padding: $sp-4 $page-x calc($sp-8 + var(--mx-safe-bottom));
}

/* ---------- 品牌板 ---------- */
.brand {
  position: relative;
  overflow: hidden;
  padding: $sp-6 $sp-5 $sp-5;
  background:
    radial-gradient(120% 90% at 88% -14%, $brand-wash-strong, transparent 58%),
    linear-gradient(158deg, $deep 0%, $deep-2 62%, $deep-3 120%);
  border-radius: $r-shell;
}

.brand-word {
  display: block;
  font-family: $font-display;
  font-size: $fs-h2;
  font-weight: 800;
  letter-spacing: $ls-tight;
  color: $on-deep;
}

.brand-meta {
  display: flex;
  align-items: center;
  gap: $sp-3;
  margin-top: $sp-4;
}

.brand-ver {
  display: inline-flex;
  align-items: center;
  min-height: 88rpx;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $on-deep;
}

.brand-env {
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $acc-on-deep-2;
}

.brand-lede {
  display: block;
  margin-top: $sp-3;
  font-size: $fs-meta;
  line-height: $lh-body;
  color: $on-deep-2;
}

/* ---------- 内容块 ---------- */
.block {
  margin-top: $sp-3;
  padding: $sp-4;
}

.block .rule {
  margin-top: $sp-2;
  margin-bottom: $sp-2;
}

/* ---------- 能力值：on 用品牌色，off / dev / console 弱化，不伪造联调 ---------- */
.cap-val {
  font-size: $fs-micro;
  letter-spacing: 0.5rpx;
  color: $brand-deep;
  flex-shrink: 0;
}

.cap-val--off {
  color: $ink-4;
}

.cap-note {
  display: block;
  margin-top: $sp-3;
  padding-top: $sp-3;
  border-top: 1rpx solid $paper-2;
  font-size: $fs-micro;
  line-height: 1.6;
  color: $ink-3;
}

/* ---------- 设备号行（mx-list-row 的 action 插槽） ---------- */
.v--mono {
  color: $ink-3;
}

.device-id {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14rpx;
}

.device-copy {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  flex-shrink: 0;
  font-size: $fs-micro;
  color: $brand-deep;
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
