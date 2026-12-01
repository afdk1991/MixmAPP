<template>
  <view class="page page--auth mx-ime-pad">
    <mx-bar compact title="登录" />

    <view class="head">
      <text class="eyebrow">SIGN IN</text>
      <text class="hint">支持邮箱、用户名、MixmAPP 号码登录；也可用手机验证码登录。</text>
    </view>

    <view class="mode">
      <mx-mode-tabs v-model="mode" :options="MODE_OPTIONS" label="登录方式" />
    </view>

    <view class="sheet form">
      <block v-if="mode === 'password'">
        <mx-field
          v-model="account"
          label="账号"
          placeholder="邮箱、用户名或 MixmAPP 号码"
          confirm-type="next"
        />
        <mx-field
          v-model="password"
          label="密码"
          :password="true"
          placeholder="请输入密码"
          confirm-type="done"
          class="form-field"
          @enter="submit"
        />
      </block>

      <block v-else-if="mode === 'sms'">
        <mx-field
          v-model="phone"
          label="手机号"
          type="number"
          :maxlength="11"
          placeholder="请输入手机号"
          confirm-type="next"
        />
        <view class="code-row">
          <mx-field
            v-model="code"
            label="验证码"
            type="number"
            :maxlength="6"
            placeholder="6 位验证码"
            confirm-type="done"
            class="code-input"
            @enter="submit"
          />
          <view
            class="code-btn"
            :class="{ 'code-btn--off': counting || sending }"
            role="button"
            aria-label="获取短信验证码"
            :aria-disabled="(counting || sending) || undefined"
            hover-class="is-press"
            @tap="sendCode"
          >
            <text class="code-btn-text mono">
              {{ counting ? `${countdown}s` : sending ? '发送中' : '获取验证码' }}
            </text>
          </view>
        </view>
        <!-- internal:start -->
        <text v-if="devCode" class="dev-hint">开发态验证码：{{ devCode }}</text>
        <!-- internal:end -->
        <text class="hint note">未注册的手机号登录时将自动创建账号。</text>
      </block>

      <!-- internal:start -->
      <block v-else>
        <mx-field
          v-model="onekeyToken"
          label="本机号码"
          hint="唤起本机号码认证后自动登录；未注册手机号会直接建号。"
          placeholder="本机号码认证凭证（开发态填 dev:手机号）"
          confirm-type="done"
          @enter="submit"
        />
      </block>
      <!-- internal:end -->

      <mx-state v-if="error" variant="error" :text="error" />

      <!-- 隐私入口：登录不是新的数据收集环节，只提供查阅入口，不伪造“同意”动作 -->
      <view class="privacy-entry" role="button" aria-label="查阅《隐私政策与权限说明》" hover-class="is-press" @tap="openPrivacy">
        <text class="privacy-text">查阅</text>
        <text class="privacy-link">《隐私政策与权限说明》</text>
      </view>
    </view>

    <view v-if="visibleProviders.length" class="sheet oauth">
      <mx-section-header title="第三方登录" hint="仅展示已开通的渠道；未配置的渠道不会出现在这里。" />
      <view class="oauth-grid">
        <view
          v-for="p in visibleProviders"
          :key="p.key"
          class="oauth-btn"
          role="button"
          :aria-label="`使用 ${p.label} 登录`"
          hover-class="is-press"
          @tap="oauthLogin(p)"
        >
          <text class="oauth-name">{{ p.label }}</text>
          <text class="oauth-arrow mono">↗</text>
        </view>
      </view>
    </view>
    <mx-state
      v-else-if="providersFailed"
      variant="error"
      title="第三方登录服务暂不可达"
      text="请稍后重试，密码与验证码登录不受影响。"
    />
    <mx-state
      v-else
      variant="empty"
      title="暂无已开通的第三方渠道"
      text="可使用密码或验证码登录。"
    />

    <!-- 吸底动作：登录 / 去注册；OAuth 回跳失败时保持页面可重试 -->
    <mx-action-bar
      primary-text="登录"
      secondary-text="去注册"
      :primary-disabled="submitting"
      @primary="submit"
      @secondary="goRegister"
    />

    <text class="foot mono">MIXMAPP · SINGLE SIGN-ON</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue';
import type { AuthResult, OAuthProviderId } from '@mixmapp/contracts';
import {
  authApi,
  ApiError,
  oauthApi,
  oauthStartUrl,
  type OAuthProviderOption,
} from '../../api/client';
import {
  applyAuth,
  getOAuthError,
  getOAuthProvider,
  getPostLoginTarget,
  loginByOAuth,
  loginByPassword,
  loginBySms,
} from '../../stores/session';
import { ROUTES } from '../../routes';
import MxModeTabs from '../../components/mx-mode-tabs/mx-mode-tabs.vue';
import MxField from '../../components/mx-field/mx-field.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxSectionHeader from '../../components/mx-section-header/mx-section-header.vue';
import MxActionBar from '../../components/mx-action-bar/mx-action-bar.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('登录', '使用账号密码、手机验证码或已开通的第三方渠道登录。');

const H5 = typeof window !== 'undefined';
const TAB_ROUTES = new Set<string>([ROUTES.home, ROUTES.mall, ROUTES.cart, ROUTES.me]);

const mode = ref<'password' | 'sms' | 'onekey'>('password');
const MODE_OPTIONS: Array<{ value: typeof mode.value; label: string }> = [
  { value: 'password', label: '密码' },
  { value: 'sms', label: '验证码' },
  { value: 'onekey', label: '一键登录' },
];
const account = ref('');
const password = ref('');
const phone = ref('');
const code = ref('');
// internal:start
const onekeyToken = ref('');
// internal:end
const devCode = ref('');
const error = ref('');
const submitting = ref(false);
const sending = ref(false);
const counting = ref(false);
const countdown = ref(0);

/** 服务端只下发已配置渠道；前端不再维护静态渠道表或「未启用」占位按钮。 */
const providers = ref<OAuthProviderOption[]>([]);
const providersFailed = ref(false);

/** 微信内才展示公众号授权入口，普通浏览器走扫码渠道。 */
function isWechatBrowser(): boolean {
  return H5 && /MicroMessenger/i.test(navigator.userAgent);
}

const visibleProviders = computed(() =>
  H5
    ? providers.value.filter((p) => p.h5 && (p.key !== 'wechat_mp' || isWechatBrowser()))
    : [],
);

async function loadProviders(): Promise<void> {
  try {
    const res = await oauthApi.providers();
    providers.value = res.providers;
    providersFailed.value = false;
  } catch {
    providers.value = [];
    providersFailed.value = true;
  }
}

function readOAuthReturn(): void {
  if (!H5) return;
  const oauthError = getOAuthError();
  if (oauthError) {
    error.value = `第三方授权被取消或失败：${oauthError}`;
    return;
  }
  const provider = getOAuthProvider();
  if (provider && new URLSearchParams(window.location.search).get('code')) {
    void completeOAuth(provider);
  }
}

onMounted(() => {
  void loadProviders();
  readOAuthReturn();
});

function goRegister(): void {
  uni.redirectTo({ url: ROUTES.register });
}

function openPrivacy(): void {
  uni.navigateTo({ url: ROUTES.legalPrivacy });
}

/** 登录成功后回到发起登录前的目标页；只接受站内路径。 */
function goAfterLogin(): void {
  const target = getPostLoginTarget();
  if (!target) {
    uni.switchTab({ url: ROUTES.me });
    return;
  }
  const path = target.split('?')[0] ?? '';
  if (TAB_ROUTES.has(path)) uni.switchTab({ url: path });
  else uni.reLaunch({ url: target });
}

async function completeOAuth(provider: OAuthProviderId): Promise<void> {
  try {
    const result = await loginByOAuth(provider);
    uni.showToast({ title: result.isNewUser ? '已创建账号' : '登录成功', icon: 'none' });
    setTimeout(goAfterLogin, 600);
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : '第三方登录失败，请稍后重试';
  }
}

async function sendCode(): Promise<void> {
  if (counting.value || sending.value) return;
  if (!/^1[3-9]\d{9}$/.test(phone.value)) {
    error.value = '请输入正确的手机号';
    return;
  }
  sending.value = true;
  error.value = '';
  try {
    const res = await authApi.requestSmsCode(phone.value, 'login');
    if (res.devCode) devCode.value = res.devCode;
    counting.value = true;
    countdown.value = 60;
    const timer = setInterval(() => {
      countdown.value -= 1;
      if (countdown.value <= 0) {
        clearInterval(timer);
        counting.value = false;
      }
    }, 1000);
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : '发送失败';
  } finally {
    sending.value = false;
  }
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  error.value = '';
  submitting.value = true;
  try {
    let result: AuthResult;
    if (mode.value === 'password') {
      result = await loginByPassword(account.value.trim(), password.value);
    } else if (mode.value === 'sms') {
      result = await loginBySms(phone.value, code.value);
    }
    // internal:start
    else {
      result = await authApi.oneKey({ token: onekeyToken.value }).then(async (data) => {
        await applyAuth(data);
        return data;
      });
    }
    // internal:end
    uni.showToast({ title: result.user.accountNo, icon: 'none' });
    setTimeout(goAfterLogin, 600);
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : '登录失败，请稍后重试';
  } finally {
    submitting.value = false;
  }
}

function oauthLogin(provider: OAuthProviderOption): void {
  if (!H5) {
    uni.showToast({ title: '该端请在对应 App 内接入 SDK 后使用', icon: 'none' });
    return;
  }
  window.location.assign(oauthStartUrl(provider.key));
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
  /* 吸底动作栏留位 */
  padding: $sp-4 $sp-4 calc(200rpx + var(--mx-safe-bottom) + var(--mx-ime-bottom));
}

.head {
  margin-bottom: $sp-2;
}

.head .hint {
  margin-top: 8rpx;
}

.mode {
  display: flex;
  flex-wrap: wrap;
  gap: $sp-2;
  margin-bottom: $sp-3;
}

.form {
  padding: $sp-4;
}

.form-field {
  margin-top: $sp-3;
}

.note {
  margin-top: 12rpx;
}

.code-row {
  display: flex;
  align-items: flex-end;
  margin-top: $sp-3;
}

.code-input {
  flex: 1;
  min-width: 0;
}

.code-btn {
  margin-left: 14rpx;
  min-height: 88rpx;
  padding: 0 24rpx;
  border-radius: $r-control;
  background: $brand-deep;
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

.privacy-entry {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: $sp-3;
}

.privacy-text {
  font-size: $fs-micro;
  color: $ink-3;
}

.privacy-link {
  font-size: $fs-micro;
  color: $brand-deep;
}

.oauth {
  margin-top: $sp-3;
  padding: $sp-4;
}

.oauth-grid {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  margin-top: $sp-3;
}

.oauth-btn {
  width: 48.5%;
  height: 88rpx;
  margin-bottom: 14rpx;
  padding: 0 24rpx;
  border-radius: $r-control;
  background: $shell;
  box-shadow: $shadow-card;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.oauth-name {
  font-size: $fs-meta;
  color: $ink;
}

.oauth-arrow {
  font-size: $fs-micro;
  color: $ink-4;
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
