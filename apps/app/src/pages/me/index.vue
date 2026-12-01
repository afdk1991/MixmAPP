<template>
  <view class="page mx-ime-pad">
    <mx-bar title="通行证" />

    <view class="page-head">
      <text class="eyebrow">INTERSTELLAR FEDERATION</text>
    </view>

    <block v-if="user">
      <!-- ---------- 深场通行证：页面唯一强视觉块，下沿直接切纸面 ---------- -->
      <view class="pass">
        <view class="pass-foil" />

        <view class="pass-head">
          <view class="pass-word">
            <text class="pass-word-mark">MixmAPP</text>
            <text class="pass-word-sub mono">INTERSTELLAR FEDERATION</text>
          </view>
          <view class="tag tag--dark pass-state" :class="{ 'pass-state--guest': user.isGuest }">
            <text class="pass-state-text mono">{{ user.isGuest ? 'GUEST' : 'CITIZEN' }}</text>
          </view>
        </view>

        <text class="pass-label mono">公民编号 / CITIZEN NO.</text>
        <text class="pass-no mono">{{ user.accountNo }}</text>
        <text class="pass-id mono">数字 ID · {{ user.id }}</text>

        <view class="pass-perf">
          <view class="notch notch--l" />
          <view class="notch notch--r" />
        </view>

        <view class="pass-meta">
          <view class="pass-cell">
            <text class="pass-k mono">持证人</text>
            <text class="pass-v">{{ holderText }}</text>
          </view>
          <view class="pass-cell">
            <text class="pass-k mono">签发方</text>
            <text class="pass-v">MixmAPP 发号中心</text>
          </view>
          <view class="pass-cell">
            <text class="pass-k mono">状态</text>
            <text class="pass-v pass-v--ok">{{ statusText }}</text>
          </view>
          <view class="pass-cell">
            <text class="pass-k mono">有效期</text>
            <text class="pass-v">长期有效</text>
          </view>
        </view>

        <view v-if="refreshError" class="mx-deep-error">
          <text class="mx-deep-error__text mono">资料未能刷新 · {{ refreshError }}</text>
          <view class="mx-deep-error__action" role="button" aria-label="重试" hover-class="is-press" @tap="reload">
            <text class="mx-deep-error__action-text mono">重试</text>
          </view>
        </view>

        <view class="pass-actions">
          <view class="pass-btn" role="button" aria-label="复制公民编号" hover-class="is-press" @tap="copyId">
            <text class="pass-btn-text">复制编号</text>
          </view>
          <view class="pass-btn" role="button" aria-label="刷新资料" hover-class="is-press" @tap="reload">
            <text class="pass-btn-text">刷新资料</text>
          </view>
        </view>
        <text class="pass-foot mono">该编号全局唯一，可直接作为登录账号使用</text>
      </view>

      <!-- ---------- 设备与网络（契约 docs/39 §6，仅登录态渲染） ---------- -->
      <view class="sec">
        <mx-section-header title="设备与网络" hint="仅在登录态采集，用于设备风控与售后定位。" />
        <view class="rule" />
        <mx-list-row title="设备号">
          <template #action>
            <view class="device-id">
              <text class="device-id-text mono">{{ shortDeviceId(deviceSnapshot?.deviceId) }}</text>
              <text class="device-copy mono" role="button" aria-label="复制设备号" hover-class="is-press" @tap="copyDeviceId">复制</text>
            </view>
          </template>
        </mx-list-row>
        <mx-list-row title="机型" :value="deviceSnapshot?.model || '—'" />
        <mx-list-row title="系统" :value="deviceOsText || '—'" />
        <mx-list-row title="IP 地址" :value="deviceIpText" />
        <mx-list-row title="网络类型" :value="deviceNetworkText" />
        <mx-list-row v-if="deviceSnapshot?.carrier" title="运营商" :value="deviceSnapshot.carrier" />
        <mx-list-row title="采集时间" :value="deviceUpdatedText" />
      </view>

      <!-- ---------- 身份 ---------- -->
      <view class="sec">
        <mx-section-header title="身份" hint="账号身份与第三方绑定状态。" />
        <view class="rule" />
        <mx-list-row title="昵称" :value="user.nickname" />
        <mx-list-row title="用户名" :value="user.username ?? '未设置'" />
        <mx-list-row title="手机号" :value="user.phone ?? '未绑定'" />
        <mx-list-row title="邮箱" :value="user.email ?? '未绑定'" />
        <mx-list-row title="第三方绑定" :value="bindingText" />
        <view v-if="user.bindings.length" class="bind-actions">
          <mx-chip
            v-for="b in user.bindings"
            :key="b"
            :label="`解绑 ${bindingLabel(b)}`"
            @select="unbind(b)"
          />
        </view>
      </view>

      <!-- ---------- 资料编辑 ---------- -->
      <view class="sec">
        <mx-section-header title="资料编辑" hint="头像、昵称与简介；头像走现有媒体上传链路。" />
        <view class="rule" />

        <view class="avatar-row">
          <view class="avatar">
            <mx-image
              v-if="avatarPreview"
              class="avatar-img"
              :src="avatarPreview"
              mode="aspectFill"
              fallback-icon="user"
              label="用户头像"
            />
            <view v-else class="avatar-mark">
              <mx-icon name="user" :size="56" tone="brand" />
            </view>
          </view>
          <view class="avatar-actions">
            <view
              class="btn btn--ghost btn--sm btn--block"
              :class="{ 'btn--disabled': avatarUploading }"
              role="button"
              aria-label="更换头像"
              :aria-disabled="avatarUploading"
              hover-class="is-press"
              @tap="pickAvatar"
            >
              <text class="btn-text">{{ avatarUploading ? '上传中…' : '更换头像' }}</text>
            </view>
            <text class="hint">JPG / PNG / WebP，≤ 5MB；未配置云存储时落到本机存储回退。</text>
            <text v-if="avatarError" class="mx-field-error">{{ avatarError }}</text>
          </view>
        </view>

        <mx-field
          v-model="profileNickname"
          label="昵称"
          :maxlength="24"
          :error="profileError"
          placeholder="展示昵称（1–24 字）"
          confirm-type="done"
          class="form-field"
          @enter="saveProfile"
        />
        <mx-field
          v-model="profileBio"
          label="简介"
          :maxlength="160"
          multiline
          placeholder="一句话介绍自己（可选）"
          class="form-field"
        />
        <text v-if="profileSaved" class="notice-inline">{{ profileSaved }}</text>
        <view class="btn btn--deep btn--block mt-l" hover-class="is-press" @tap="saveProfile">
          <text class="btn-text">{{ profileSaving ? '保存中…' : '保存资料' }}</text>
        </view>
      </view>

      <!-- ---------- 账号完善：手机 / 邮箱补绑 ---------- -->
      <view v-if="!user.phone || !user.email" class="sec">
        <mx-section-header
          title="账号完善"
          hint="绑定后可凭手机验证码或邮箱密码找回账号；缺一种找回方式存在登录风险。"
        />
        <view class="rule" />

        <!-- 手机补绑 -->
        <view v-if="!user.phone" class="bind-block">
          <mx-field
            v-model="bindPhoneInput"
            label="手机号"
            type="number"
            :maxlength="11"
            placeholder="用于绑定与登录的手机号"
            confirm-type="next"
          />
          <view class="code-row">
            <mx-field
              v-model="bindPhoneCode"
              label="验证码"
              type="number"
              :maxlength="6"
              :error="bindPhoneError"
              placeholder="6 位验证码"
              confirm-type="done"
              class="code-input"
              @enter="bindPhoneSubmit"
            />
            <view
              class="code-btn"
              :class="{ 'code-btn--off': bindPhoneCounting || bindPhoneSending }"
              role="button"
              aria-label="获取短信验证码"
              :aria-disabled="(bindPhoneCounting || bindPhoneSending) || undefined"
              hover-class="is-press"
              @tap="sendBindCode"
            >
              <text class="code-btn-text mono">
                {{ bindPhoneCounting ? `${bindPhoneCountdown}s` : bindPhoneSending ? '发送中' : '获取验证码' }}
              </text>
            </view>
          </view>
          <text v-if="bindPhoneDevCode" class="dev-hint">开发态验证码：{{ bindPhoneDevCode }}（正式环境不显示）</text>
          <view class="btn btn--ghost btn--block mt-s" hover-class="is-press" @tap="bindPhoneSubmit">
            <text class="btn-text btn-text--dark">{{ bindPhoneSubmitting ? '绑定中…' : '绑定手机号' }}</text>
          </view>
        </view>

        <!-- 邮箱补绑 -->
        <view v-if="!user.email" class="bind-block">
          <mx-field
            v-model="bindEmailInput"
            label="邮箱"
            :maxlength="254"
            placeholder="用于绑定与登录的邮箱"
            confirm-type="next"
          />
          <mx-field
            v-model="bindEmailPassword"
            label="账号密码"
            :password="true"
            :error="bindEmailError"
            placeholder="校验当前账号密码（至少 8 位，含字母与数字）"
            confirm-type="done"
            class="form-field"
            @enter="bindEmailSubmit"
          />
          <view class="btn btn--ghost btn--block mt-s" hover-class="is-press" @tap="bindEmailSubmit">
            <text class="btn-text btn-text--dark">{{ bindEmailSubmitting ? '绑定中…' : '绑定邮箱' }}</text>
          </view>
        </view>
      </view>

      <!-- ---------- 资产 ---------- -->
      <view class="sec">
        <mx-section-header title="资产" hint="通行证编号与注册时间。" />
        <view class="rule" />
        <mx-list-row title="通行证公民编号" :value="user.accountNo" />
        <mx-list-row title="数字 ID" :value="user.id" />
        <mx-list-row title="注册时间" :value="createdText" />
      </view>

      <!-- ---------- 游客升级 ---------- -->
      <view v-if="user.isGuest" class="sec upgrade">
        <mx-section-header
          title="升级为正式账号"
          hint="补设用户名与密码后，换设备也能用「用户名 + 密码」登录。"
        />
        <view class="rule" />
        <mx-field
          v-model="upUsername"
          label="用户名"
          :maxlength="20"
          placeholder="用户名（2–20 个字符，中文/字母/数字/下划线）"
          confirm-type="next"
        />
        <mx-field
          v-model="upPassword"
          label="密码"
          :password="true"
          :error="upError"
          hint="不得使用管理员、官方、政府机关等名称。"
          placeholder="密码（至少 8 位，含字母与数字）"
          confirm-type="done"
          class="form-field"
          @enter="upgradeGuest"
        />
        <view class="btn btn--deep btn--block mt-l" hover-class="is-press" @tap="upgradeGuest">
          <text class="btn-text">{{ upgrading ? '提交中…' : '设置用户名与密码' }}</text>
        </view>
      </view>

      <!-- ---------- 入口 ---------- -->
      <view class="sec">
        <mx-section-header title="入口" hint="常用购物、助手与设置入口。" />
        <view class="rule" />
        <!-- 借鉴电商/社区个人页的「四宫格入口」：高频购物动作先做成磁贴，
             低频设置仍保留为下面的列表行，两类信息的密度分开。 -->
        <view class="tile-grid">
          <view class="tile" role="button" aria-label="去商城" hover-class="is-press" @tap="go(ROUTES.mall)">
            <view class="tile-glyph">
              <mx-icon name="bag" :size="30" tone="brand" />
            </view>
            <text class="tile-label">去商城</text>
            <text class="tile-desc">挑商品 · 看分类</text>
          </view>
          <view class="tile" role="button" aria-label="购物车" hover-class="is-press" @tap="go(ROUTES.cart)">
            <view class="tile-glyph">
              <mx-icon name="cart" :size="30" tone="brand" />
            </view>
            <text class="tile-label">购物车</text>
            <text class="tile-desc">已选商品与结算</text>
            <text v-if="cartBadgeText" class="tile-badge mono">{{ cartBadgeText }}</text>
          </view>
          <view class="tile" role="button" aria-label="通行证订单" hover-class="is-press" @tap="go(ROUTES.orders)">
            <view class="tile-glyph">
              <mx-icon name="receipt" :size="30" tone="brand" />
            </view>
            <text class="tile-label">通行证订单</text>
            <text class="tile-desc">下单后看进度</text>
            <text v-if="orderBadgeText" class="tile-badge mono">{{ orderBadgeText }}</text>
          </view>
          <view class="tile" role="button" aria-label="收藏夹" hover-class="is-press" @tap="go(ROUTES.favorites)">
            <view class="tile-glyph">
              <mx-icon name="bookmark" :size="30" tone="brand" />
            </view>
            <text class="tile-label">收藏夹</text>
            <text class="tile-desc">商品与分类整理</text>
            <text v-if="favoriteBadgeText" class="tile-badge mono">{{ favoriteBadgeText }}</text>
          </view>
        </view>

        <mx-list-row v-if="aiLive" title="智能助手" hint="通用 AI 对话（开发态回显）" arrow @select="go(ROUTES.assistant)" />
        <mx-list-row v-if="adminVisible" title="管理后台" hint="渠道注册 · 合并审计 · 目录导入" arrow @select="go(ROUTES.admin)" />
        <mx-list-row title="隐私政策与权限说明" hint="收集范围 · 权限用途 · 你的权利" arrow @select="go(ROUTES.legalPrivacy)" />
        <mx-list-row title="关于与能力" hint="能力矩阵与版本" arrow @select="go(ROUTES.about)" />
      </view>

      <view class="logout" role="button" aria-label="退出登录" hover-class="is-press" @tap="doLogout">
        <text class="logout-text">退出登录</text>
      </view>
    </block>

    <block v-else>
      <view class="guest">
        <text class="eyebrow">NO PASS</text>
        <text class="guest-title">未领取通行证</text>
        <text class="guest-lede">登录已有通行证，或注册即签发星际联邦通行证，并分配唯一的 MixmAPP 公民编号。</text>
      </view>

      <view class="guest-actions">
        <view class="btn btn--deep btn--block" hover-class="is-press" @tap="go(ROUTES.login)">
          <text class="btn-text">登录已有通行证</text>
        </view>
        <view class="btn btn--ghost btn--block mt-s" hover-class="is-press" @tap="go(ROUTES.register)">
          <text class="btn-text btn-text--dark">创建新的通行证</text>
        </view>
      </view>

      <view class="sec">
        <mx-section-header title="浏览" hint="未登录也可浏览商城与查看说明。" />
        <view class="rule" />
        <mx-list-row title="去商城" hint="商品 · 结算 · 订单" arrow @select="go(ROUTES.mall)" />
        <mx-list-row title="设备与网络" hint="登录后查看设备与网络" arrow @select="go(ROUTES.login)" />
        <mx-list-row title="隐私政策与权限说明" hint="收集范围 · 权限用途 · 你的权利" arrow @select="go(ROUTES.legalPrivacy)" />
        <mx-list-row title="关于与能力" hint="能力矩阵与版本" arrow @select="go(ROUTES.about)" />
      </view>
    </block>

    <!-- ---------- 显示与外观：三态主题切换（登录/未登录都可见） ---------- -->
    <view class="sec">
      <mx-section-header title="显示与外观" hint="主题偏好保存在本机。" />
      <view class="rule" />
      <view class="theme-opts" role="radiogroup" aria-label="主题模式">
        <mx-chip
          v-for="opt in THEME_OPTIONS"
          :key="opt.key"
          :label="opt.label"
          :active="themePref === opt.key"
          @select="chooseTheme(opt.key)"
        />
      </view>
      <text class="hint theme-hint mt">{{ themeHint }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import type { OAuthProviderId } from '@mixmapp/contracts';
import { session, logout, refreshProfile, applySession } from '../../stores/session';
import { cartBadgeText, clearCartBadge, refreshCartBadge } from '../../stores/cart-badge';
import {
  meApi,
  mallApi,
  authApi,
  ApiError,
  applyMetaThirdParty,
  metaApi,
  providerLive,
  readAdminToken,
  uploadImageBlob,
  mediaUrl,
  deviceApi,
  type DeviceContextDto,
} from '../../api/client';
import { getDeviceSnapshot, networkTypeLabel, type DeviceSnapshot } from '../../device';
import { ROUTES } from '../../routes';
import { goTo } from '../../navigation';
import {
  getSystemTheme,
  getThemePref,
  setThemePref,
  subscribeSystemTheme,
  type ThemeMode,
  type ThemePref,
} from '../../theme';
import MxIcon from '../../components/mx-icon/mx-icon.vue';
import MxSectionHeader from '../../components/mx-section-header/mx-section-header.vue';
import MxListRow from '../../components/mx-list-row/mx-list-row.vue';
import MxField from '../../components/mx-field/mx-field.vue';
import MxChip from '../../components/mx-chip/mx-chip.vue';
import MxImage from '../../components/mx-image/mx-image.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('通行证', '账号资料、绑定方式、订单入口与主题偏好。');

/* 主题三态：默认「跟随系统」，与历史行为一致；手动选择由 theme.ts 持久化。 */
const THEME_OPTIONS: Array<{ key: ThemePref; label: string }> = [
  { key: 'auto', label: '跟随系统' },
  { key: 'light', label: '浅色' },
  { key: 'dark', label: '深色' },
];
const themePref = ref<ThemePref>(getThemePref());
const systemTheme = ref<ThemeMode>(getSystemTheme());
const themeHint = computed(() => {
  if (themePref.value === 'light') return '始终使用浅色，不再跟随系统。';
  if (themePref.value === 'dark') return '始终使用深色，不再跟随系统。';
  return systemTheme.value === 'dark' ? '跟随系统 · 当前系统为深色。' : '跟随系统 · 当前系统为浅色。';
});
function chooseTheme(next: ThemePref): void {
  setThemePref(next);
  themePref.value = next;
}

/** AI 能力真实装配或存在安全回退时展示助手入口；off/disabled 或 meta 未读到时隐藏。 */
const aiLive = ref(false);

async function loadMeta(): Promise<void> {
  try {
    const meta = await metaApi.get();
    applyMetaThirdParty(meta);
    aiLive.value = providerLive('ai');
  } catch {
    aiLive.value = false;
  }
}

/** 已配置过后台令牌才在通行证页露出后台入口；未配置时走关于页隐藏手势进入。 */
const adminVisible = computed(() => Boolean(readAdminToken()));

// ===== 头像上传（全端：uni.chooseImage + 运行时分流读取字节）=====
// 说明：小程序 / App(Android、Harmony) 的 <input> 不支持 type=file，旧的裸 DOM
// input + HTMLInputElement.files 在这些端会静默失效。改用 uni-app 全端标准 API
// chooseImage 取图：H5/Capacitor 壳拿到的是 blob: URL，小程序/App 拿到的是本地临时
// 文件路径，按前缀运行时分流读取字节，再喂给既有 uploadImageBlob 上传链路。
const avatarUploading = ref(false);
const avatarError = ref('');
const avatarPreview = computed(() => (user.value?.avatarUrl ? mediaUrl(user.value.avatarUrl) : ''));

/** 把 chooseImage 的 tempFilePath 读成 ArrayBuffer + MIME；跨端按 URL 形态分流。 */
async function readPickedImage(path: string): Promise<{ buffer: ArrayBuffer; type: string }> {
  // H5 / Capacitor 壳：tempFilePath 形如 blob:http://… 或 data:，用 fetch 取字节。
  if (/^(blob:|https?:|data:)/i.test(path) && typeof fetch === 'function') {
    const resp = await fetch(path);
    const blob = await resp.blob();
    return { buffer: await blob.arrayBuffer(), type: blob.type || 'image/jpeg' };
  }
  // 小程序 / App / Harmony：tempFilePath 是本地临时文件，走文件系统 API 读字节。
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    uni.getFileSystemManager().readFile({
      filePath: path,
      success: (res) => resolve(res.data as ArrayBuffer),
      fail: (err) => reject(new Error(err.errMsg || '读取图片失败')),
    });
  });
  const lower = path.toLowerCase();
  const type = lower.endsWith('.png')
    ? 'image/png'
    : lower.endsWith('.webp')
      ? 'image/webp'
      : lower.endsWith('.gif')
        ? 'image/gif'
        : 'image/jpeg';
  return { buffer, type };
}

function pickAvatar(): void {
  if (avatarUploading.value) return;
  avatarError.value = '';
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      const path = (res.tempFilePaths || [])[0];
      if (path) void runAvatarUpload(path);
    },
    fail: () => {
      /* 用户取消选图，不打扰 */
    },
  });
}

async function runAvatarUpload(path: string): Promise<void> {
  avatarUploading.value = true;
  avatarError.value = '';
  try {
    const { buffer, type } = await readPickedImage(path);
    if (buffer.byteLength > 5 * 1024 * 1024) {
      avatarError.value = '图片不能超过 5MB';
      return;
    }
    // uploadImageBlob 只消费 .type 与 .arrayBuffer()；小程序端没有 Blob 构造器，
    // 这里给一个满足该接口的最小对象，不引入 polyfill、不改上传链路。
    const blobLike = { type, arrayBuffer: async () => buffer } as unknown as Blob;
    const { publicUrl } = await uploadImageBlob(blobLike, 'avatar');
    await meApi.update({ avatarUrl: publicUrl });
    await refreshProfile();
    uni.showToast({ title: '头像已更新', icon: 'none' });
  } catch (e) {
    avatarError.value = e instanceof ApiError ? e.message : '头像上传失败，请稍后重试';
  } finally {
    avatarUploading.value = false;
  }
}
let stopSystemTheme = (): void => {};

onMounted(() => {
  themePref.value = getThemePref();
  systemTheme.value = getSystemTheme();
  stopSystemTheme = subscribeSystemTheme((next) => {
    systemTheme.value = next;
  });
});

onUnmounted(() => {
  stopSystemTheme();
});

const user = computed(() => session.user);
/** 手机号脱敏：138****8000，未绑定时不展示占位，避免通行证上出现「未绑定」这种后台口径。 */
const maskedPhone = computed(() => {
  const phone = user.value?.phone;
  if (!phone) return '';
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
});
const holderText = computed(() => {
  if (!user.value) return '';
  return maskedPhone.value ? `${user.value.nickname} · ${maskedPhone.value}` : user.value.nickname;
});
const statusText = computed(() => (user.value?.isGuest ? '有效 · 游客' : '有效'));
const refreshError = ref('');

// ===== 订单 / 收藏磁贴角标：服务端摘要口径，未登录归零 =====
const orderCount = ref(0);
const favoriteCount = ref(0);
const badgeText = (n: number): string => {
  const v = Math.max(0, Math.round(n));
  if (v <= 0) return '';
  return v >= 100 ? '99+' : String(v);
};
const orderBadgeText = computed(() => badgeText(orderCount.value));
const favoriteBadgeText = computed(() => badgeText(favoriteCount.value));

async function loadEntryBadges(): Promise<void> {
  try {
    const [orders, favs] = await Promise.all([
      mallApi.orderSummary().catch(() => null),
      mallApi.favoriteSummary().catch(() => null),
    ]);
    orderCount.value = orders?.total ?? 0;
    favoriteCount.value = favs?.total ?? 0;
  } catch {
    orderCount.value = 0;
    favoriteCount.value = 0;
  }
}

// ===== 设备与网络（契约 docs/39 §5/§6） =====
const deviceSnapshot = ref<DeviceSnapshot | null>(null);
const deviceContext = ref<DeviceContextDto | null>(null);
const deviceReporting = ref(false);
const deviceFailed = ref(false);

/** 系统展示值：osName + osVersion；缺版本号时只显示系统名。 */
const deviceOsText = computed(() => {
  const s = deviceSnapshot.value;
  if (!s) return '';
  return s.osVersion ? `${s.osName} ${s.osVersion}` : s.osName;
});

/** IP 只取服务端响应；上报中显示「获取中」，失败显示「不可用」，不用本地编造值。 */
const deviceIpText = computed(() => {
  if (deviceContext.value?.ip) return deviceContext.value.ip;
  if (deviceReporting.value) return '获取中';
  return deviceFailed.value ? '不可用' : '—';
});

const deviceNetworkText = computed(() =>
  networkTypeLabel(deviceSnapshot.value?.networkType ?? 'none'),
);

const deviceUpdatedText = computed(() => {
  const at = deviceContext.value?.updatedAt;
  if (!at) return '—';
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : d.toLocaleString();
});

/** 本地取快照 → 上报服务端 → 用响应里的 ip / updatedAt 回填；失败不阻塞页面。 */
async function loadDeviceContext(): Promise<void> {
  const snapshot = getDeviceSnapshot();
  deviceSnapshot.value = snapshot;
  deviceContext.value = null;
  deviceFailed.value = false;
  deviceReporting.value = true;
  try {
    deviceContext.value = await deviceApi.reportContext(snapshot);
  } catch {
    // 未登录 / 接口失败：保留本地快照字段，IP 与采集时间走占位文案
    deviceContext.value = null;
    deviceFailed.value = true;
  } finally {
    deviceReporting.value = false;
  }
}

/** 设备号只在中段省略展示，完整值仍由「复制」拿到，避免 UUID 在行尾折断成两行 */
function shortDeviceId(id?: string): string {
  if (!id) return '—';
  return id.length <= 22 ? id : `${id.slice(0, 8)}…${id.slice(-6)}`;
}

function copyDeviceId(): void {
  const id = deviceSnapshot.value?.deviceId;
  if (!id) return;
  uni.setClipboardData({
    data: id,
    success: () => uni.showToast({ title: '设备号已复制', icon: 'success' }),
  });
}
const createdText = computed(() =>
  user.value ? new Date(user.value.createdAt).toLocaleString() : '',
);
const BINDING_LABEL: Record<string, string> = {
  wechat: '微信',
  wechat_mp: '微信公众号',
  qq: 'QQ',
  weibo: '微博',
  alipay: '支付宝',
  douyin: '抖音',
  dingtalk: '钉钉',
  wecom: '企业微信',
  apple: 'Apple',
  google: 'Google',
  facebook: 'Facebook',
  github: 'GitHub',
  gitee: 'Gitee',
};

function bindingLabel(key: string): string {
  return BINDING_LABEL[key] ?? key;
}
const bindingText = computed(() => {
  if (!user.value) return '';
  const list = user.value.bindings;
  if (!list.length) return '暂无';
  return list.map((b) => BINDING_LABEL[b] ?? b).join(' / ');
});
const upUsername = ref('');
const upPassword = ref('');
const upError = ref('');
const upgrading = ref(false);

// ===== 资料编辑（昵称 / 简介） =====
const profileNickname = ref('');
const profileBio = ref('');
const profileSaving = ref(false);
const profileError = ref('');
const profileSaved = ref('');

// ===== 手机补绑 =====
const bindPhoneInput = ref('');
const bindPhoneCode = ref('');
const bindPhoneDevCode = ref('');
const bindPhoneSending = ref(false);
const bindPhoneCounting = ref(false);
const bindPhoneCountdown = ref(0);
const bindPhoneSubmitting = ref(false);
const bindPhoneError = ref('');

// ===== 邮箱补绑 =====
const bindEmailInput = ref('');
const bindEmailPassword = ref('');
const bindEmailSubmitting = ref(false);
const bindEmailError = ref('');

/** 用当前账号资料回填资料表单；刷新后保持表单与通行证一致。 */
function syncProfileForm(): void {
  if (!user.value) return;
  profileNickname.value = user.value.nickname;
  profileBio.value = user.value.bio ?? '';
}

function go(url: string): void {
  goTo(url);
}

function copyId(): void {
  if (!user.value) return;
  uni.setClipboardData({
    data: user.value.accountNo,
    success: () => uni.showToast({ title: '已复制', icon: 'success' }),
  });
}

/** 解绑前二次确认；服务端会拒绝「解绑后没有任何登录方式」的操作。 */
function unbind(provider: string): void {
  uni.showModal({
    title: '解绑确认',
    content: `确定解绑 ${bindingLabel(provider)}？解绑后将不能用它登录。`,
    success: async (res) => {
      if (!res.confirm) return;
      try {
        await meApi.unbindOAuth(provider as OAuthProviderId);
        await refreshProfile();
        uni.showToast({ title: '已解绑', icon: 'none' });
      } catch (e) {
        uni.showToast({ title: e instanceof ApiError ? e.message : '解绑失败', icon: 'none' });
      }
    },
  });
}

async function reload(): Promise<void> {
  try {
    await refreshProfile();
    refreshError.value = '';
    syncProfileForm();
    uni.showToast({ title: '已刷新', icon: 'none' });
  } catch (e) {
    refreshError.value = e instanceof ApiError ? e.message : '网络异常';
    uni.showToast({ title: '刷新失败，请重新登录', icon: 'none' });
  }
}

async function upgradeGuest(): Promise<void> {
  if (upgrading.value) return;
  upError.value = '';
  upgrading.value = true;
  try {
    await meApi.bindUsername(upUsername.value.trim(), upPassword.value);
    await refreshProfile();
    uni.showToast({ title: '已升级为正式账号', icon: 'none' });
  } catch (e) {
    upError.value = e instanceof ApiError ? e.message : '设置失败，请稍后重试';
  } finally {
    upgrading.value = false;
  }
}

async function saveProfile(): Promise<void> {
  if (profileSaving.value) return;
  profileError.value = '';
  profileSaved.value = '';
  const nickname = profileNickname.value.trim();
  if (!nickname) {
    profileError.value = '昵称不能为空';
    return;
  }
  profileSaving.value = true;
  try {
    await meApi.update({ nickname, bio: profileBio.value.trim() });
    await refreshProfile();
    syncProfileForm();
    profileSaved.value = '资料已保存';
  } catch (e) {
    profileError.value = e instanceof ApiError ? e.message : '保存失败，请稍后重试';
  } finally {
    profileSaving.value = false;
  }
}

async function sendBindCode(): Promise<void> {
  if (bindPhoneCounting.value || bindPhoneSending.value) return;
  if (!/^1[3-9]\d{9}$/.test(bindPhoneInput.value)) {
    bindPhoneError.value = '请输入正确的手机号';
    return;
  }
  bindPhoneSending.value = true;
  bindPhoneError.value = '';
  try {
    const res = await authApi.requestSmsCode(bindPhoneInput.value, 'bind');
    if (res.devCode) bindPhoneDevCode.value = res.devCode;
    bindPhoneCounting.value = true;
    bindPhoneCountdown.value = 60;
    const timer = setInterval(() => {
      bindPhoneCountdown.value -= 1;
      if (bindPhoneCountdown.value <= 0) {
        clearInterval(timer);
        bindPhoneCounting.value = false;
      }
    }, 1000);
  } catch (e) {
    bindPhoneError.value = e instanceof ApiError ? e.message : '验证码发送失败';
  } finally {
    bindPhoneSending.value = false;
  }
}

async function bindPhoneSubmit(): Promise<void> {
  if (bindPhoneSubmitting.value) return;
  bindPhoneError.value = '';
  if (!/^1[3-9]\d{9}$/.test(bindPhoneInput.value)) {
    bindPhoneError.value = '请输入正确的手机号';
    return;
  }
  if (!/^\d{6}$/.test(bindPhoneCode.value)) {
    bindPhoneError.value = '验证码为 6 位数字';
    return;
  }
  bindPhoneSubmitting.value = true;
  try {
    const res = await meApi.bindPhone(bindPhoneInput.value, bindPhoneCode.value);
    // 手机号归属其他账号时会触发合并：返回主账号资料与新令牌，必须换用新令牌。
    await applySession(res.user, res.tokens);
    uni.showToast({ title: res.merged ? '已合并到主账号' : '手机号已绑定', icon: 'none' });
  } catch (e) {
    bindPhoneError.value = e instanceof ApiError ? e.message : '绑定失败，请稍后重试';
  } finally {
    bindPhoneSubmitting.value = false;
  }
}

async function bindEmailSubmit(): Promise<void> {
  if (bindEmailSubmitting.value) return;
  bindEmailError.value = '';
  const email = bindEmailInput.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    bindEmailError.value = '邮箱格式不正确';
    return;
  }
  if (bindEmailPassword.value.length < 8) {
    bindEmailError.value = '密码至少 8 位，需包含字母与数字';
    return;
  }
  bindEmailSubmitting.value = true;
  try {
    await meApi.bindEmail(email, bindEmailPassword.value);
    await refreshProfile();
    uni.showToast({ title: '邮箱已绑定', icon: 'none' });
  } catch (e) {
    bindEmailError.value = e instanceof ApiError ? e.message : '绑定失败，请稍后重试';
  } finally {
    bindEmailSubmitting.value = false;
  }
}

async function doLogout(): Promise<void> {
  await logout();
  clearCartBadge();
  orderCount.value = 0;
  favoriteCount.value = 0;
  uni.showToast({ title: '已退出', icon: 'none' });
}

onShow(() => {
  void loadMeta();
  void refreshCartBadge();
  if (session.user) {
    void refreshProfile()
      .then(() => { refreshError.value = ''; syncProfileForm(); })
      .catch((e) => { refreshError.value = e instanceof ApiError ? e.message : '网络异常'; });
    void loadDeviceContext();
    void loadEntryBadges();
  } else {
    orderCount.value = 0;
    favoriteCount.value = 0;
    deviceSnapshot.value = null;
    deviceContext.value = null;
    deviceFailed.value = false;
    deviceReporting.value = false;
  }
});
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
  /* tabBar 页面：为原生底部标签栏 + 安全区 + 软键盘留距离 */
  padding: $sp-4 $page-x calc(140rpx + var(--mx-tabbar-h) + var(--mx-safe-bottom) + var(--mx-ime-bottom));
}

/* 页头只留 eyebrow：页面名在 mx-bar，全局 .page-head 的 $sp-5 顶距收紧到 $sp-4 */
.page-head {
  padding: $sp-4 $sp-4 $sp-3;
}

/* ---------- 深场通行证 ---------- */
.pass {
  position: relative;
  overflow: hidden;
  padding: $sp-4;
  background:
    radial-gradient(130% 100% at 92% -16%, $brand-wash-strong, transparent 56%),
    radial-gradient(90% 80% at 0% 110%, $on-deep-ghost, transparent 60%),
    linear-gradient(152deg, $deep 0%, $deep-2 58%, $deep-3 128%);
  border: 1rpx solid $on-deep-line;
  border-radius: $r-shell $r-shell 0 0;
}

.pass-foil {
  position: absolute;
  top: -40%;
  left: 0;
  width: 30%;
  height: 180%;
  background: linear-gradient(90deg, transparent, $brand-on-deep-soft, transparent);
  animation: foil 9s ease-in-out 1s infinite;
  pointer-events: none;
}

.pass-head {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

/* 通行证卡内的字标：与顶栏共用同一枚品牌信息，但不再重复 mx-logo 胶囊 */
.pass-word {
  position: relative;
  z-index: 2;
}

.pass-word-mark {
  display: block;
  font-family: $font-display;
  font-size: $fs-h2;
  font-weight: 800;
  letter-spacing: $ls-tight;
  line-height: 1.05;
  color: $on-deep;
}

.pass-word-sub {
  display: block;
  margin-top: 6rpx;
  font-size: $fs-micro;
  letter-spacing: $ls-label;
  color: $on-deep-2;
}

.pass-state {
  border-radius: $r-pill;
}

.pass-state--guest {
  border-color: $amber-on-deep;
}

.pass-state--guest .pass-state-text {
  color: $amber-on-deep;
}

.pass-state-text {
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $on-deep-2;
}

.pass-label {
  position: relative;
  z-index: 2;
  display: block;
  margin-top: $sp-6;
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $on-deep-3;
}

.pass-no {
  position: relative;
  z-index: 2;
  display: block;
  margin-top: 10rpx;
  font-size: $fs-h3;
  font-weight: 700;
  line-height: 1.4;
  letter-spacing: 0;
  color: $acc-on-deep-1;
  word-break: break-all;
}

.pass-id {
  position: relative;
  z-index: 2;
  display: block;
  margin-top: 6rpx;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $on-deep-3;
  word-break: break-all;
}

.pass-perf {
  position: relative;
  height: 1rpx;
  margin: $sp-4 (-$sp-4) $sp-3;
  border-top: 1rpx dashed $on-deep-line;
}

.notch {
  position: absolute;
  top: -13rpx;
  width: 26rpx;
  height: 26rpx;
  border-radius: 50%;
  background: $paper;
}

.notch--l {
  left: -13rpx;
}

.notch--r {
  right: -13rpx;
}

.pass-meta {
  position: relative;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  row-gap: $sp-3;
}

.pass-cell {
  flex: 1 1 50%;
  min-width: 0;
  max-width: 50%;
  padding-right: 16rpx;
  box-sizing: border-box;
}

.pass-cell:nth-child(even) {
  padding-right: 0;
}

.pass-v--ok {
  color: $brand-on-deep;
}

.pass-k {
  display: block;
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $on-deep-3;
}

.pass-v {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  margin-top: 8rpx;
  font-size: $fs-meta;
  line-height: 1.35;
  color: $on-deep;
  overflow: hidden;
}

.pass-actions {
  position: relative;
  z-index: 2;
  display: flex;
  margin-top: $sp-4;
}

.pass-btn {
  min-height: 88rpx;
  padding: 0 26rpx;
  margin-right: 14rpx;
  border: 1rpx solid $on-deep-line;
  border-radius: $r-control;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pass-btn-text {
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $on-deep;
}

.pass-foot {
  position: relative;
  z-index: 2;
  display: block;
  max-width: 74%;
  margin-top: $sp-3;
  font-size: $fs-micro;
  letter-spacing: 0.5rpx;
  color: $on-deep-3;
}

/* ---------- 分节（身份 / 资产 / 入口） ---------- */
.sec {
  margin-top: $sp-5;
}

.rule {
  height: 1rpx;
  background: $paper-3;
}

.bind-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  padding: 0 0 18rpx;
}

/* ---------- 设备与网络 ---------- */
.device-id {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14rpx;
}

.device-id-text {
  user-select: text;
  -webkit-user-select: text;
  word-break: break-all;
}

.device-copy {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  flex-shrink: 0;
  font-size: $fs-micro;
  color: $acc-2;
}

/* ---------- 升级 ---------- */
.upgrade {
  .hint {
    margin-top: 12rpx;
  }
}

.mt {
  margin-top: $sp-3;
}

.mt-s {
  margin-top: 16rpx;
}

.mt-l {
  margin-top: $sp-4;
}

.btn-text {
  font-size: $fs-meta;
  font-weight: 600;
  letter-spacing: 2rpx;
  /* 跟随按钮底色：deep 为反白，ghost 为墨色，避免白字落在白底上 */
  color: inherit;
}

.btn-text--dark {
  color: $acc-2;
}

/* ---------- 头像上传 ---------- */
.avatar-row {
  display: flex;
  align-items: center;
  gap: $sp-3;
  margin-top: $sp-3;
}

.avatar {
  width: 112rpx;
  height: 112rpx;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: $shell;
  border: 1rpx solid $paper-3;
}

.avatar-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  background: $brand-soft;
}

.avatar-img {
  width: 100%;
  height: 100%;
}

.avatar-actions {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10rpx;
}

/* ---------- 四宫格入口：借鉴电商/社区个人页的磁贴 ---------- */
.tile-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: $sp-2;
  margin: $sp-3 0 $sp-4;
}

.tile {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  padding: $sp-3;
  background: $shell;
  border-radius: $r-card;
  box-shadow: $shadow-card;
}

.tile-glyph {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56rpx;
  height: 56rpx;
  margin-bottom: 6rpx;
  background: $brand-soft;
  border-radius: $r-control;
}

.tile-label {
  font-size: $fs-meta;
  font-weight: 700;
  line-height: 1.3;
  color: $ink;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tile-desc {
  font-size: $fs-micro;
  line-height: 1.4;
  color: $ink-3;
}

.tile-badge {
  position: absolute;
  right: 18rpx;
  top: 18rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 32rpx;
  height: 32rpx;
  padding: 0 10rpx;
  background: $brand-deep;
  border-radius: $r-pill;
  font-size: 16rpx;
  line-height: 1;
  color: $on-solid;
}

/* ---------- 显示与外观：三态分段选择 ---------- */
.theme-opts {
  display: flex;
  gap: 12rpx;
  margin-top: $sp-3;
}

/* 说明文案：默认 .hint 用的 ink-3 在浅色纸面上只有 4.43:1，低于 AA；
 * 这里单独提到 ink-2（浅色 11.7:1 / 深色 10.8:1），不影响全站其它 hint。 */
.theme-hint {
  color: $ink-2;
}

/* ---------- 退出 ---------- */
.logout {
  margin-top: $sp-5;
  padding: $sp-3;
  text-align: center;
}

.logout-text {
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $signal;
}

/* 共享 mx-field 之间的纵向间距 */
.form-field {
  margin-top: $sp-3;
}

/* ---------- 账号完善表单 ---------- */
.bind-block {
  margin-top: $sp-3;
  padding-top: $sp-3;
  border-top: 1rpx solid $paper-2;
}

.code-row {
  display: flex;
  align-items: center;
  margin-top: $sp-2;
}

.code-input {
  flex: 1;
  min-width: 0;
}

.code-btn {
  margin-left: 14rpx;
  height: 96rpx;
  padding: 0 24rpx;
  border-radius: $r-control;
  background: $solid;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.code-btn--off {
  background: $paper-3;
}

.code-btn--off .code-btn-text {
  color: $ink-3;
}

.code-btn-text {
  font-size: $fs-micro;
  letter-spacing: 0.5rpx;
  color: $on-solid;
}

.dev-hint {
  display: block;
  margin-top: 14rpx;
  font-size: $fs-micro;
  color: $amber;
}

.notice-inline {
  display: block;
  margin-top: 14rpx;
  font-size: $fs-meta;
  color: $brand-deep;
}

/* ---------- 未登录（纸面） ---------- */
.guest {
  padding: $sp-5 0 $sp-3;
}

.guest-title {
  display: block;
  margin-top: $sp-3;
  font-family: $font-display;
  font-size: $fs-h1;
  font-weight: 800;
  letter-spacing: $ls-tight;
  line-height: 1.25;
  @include mx-gradient-text;
}

.guest-lede {
  display: block;
  margin-top: $sp-3;
  font-size: $fs-meta;
  line-height: $lh-body;
  color: $ink-3;
}

.guest-actions {
  margin-top: $sp-4;
}

/* 窄屏通行证编号降一级，避免 24 位编号被折断 */
@media (max-width: 420px) {
  .pass-no {
    font-size: 36rpx;
  }
}
</style>
