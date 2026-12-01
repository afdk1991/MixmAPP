<template>
  <view class="page page--auth mx-ime-pad">
    <mx-bar compact title="注册" />

    <view class="head">
      <text class="eyebrow">NEW CITIZEN</text>
      <text class="hint">注册即签发星际联邦通行证，并分配唯一的 MixmAPP 星际联邦通行证公民编号，可作为登录名与对外展示 ID。</text>
    </view>

    <view class="mode">
      <mx-mode-tabs v-model="mode" :options="MODE_OPTIONS" label="注册方式" />
    </view>

    <view class="sheet form">
      <block v-if="mode === 'phone'">
        <mx-field
          v-model="phone"
          label="手机号"
          type="number"
          :maxlength="11"
          placeholder="请输入 11 位手机号"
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
        <text v-if="devCode" class="dev-hint">开发态验证码：{{ devCode }}（正式环境不会显示）</text>
        <!-- internal:end -->
      </block>

      <block v-else-if="mode === 'email'">
        <mx-field
          v-model="email"
          label="邮箱"
          placeholder="you@example.com"
          confirm-type="next"
        />
        <mx-field
          v-model="password"
          label="密码"
          :password="true"
          placeholder="至少 8 位，含字母与数字"
          confirm-type="done"
          class="form-field"
          @enter="submit"
        />
      </block>

      <block v-else-if="mode === 'username'">
        <mx-field
          v-model="username"
          label="用户名"
          :maxlength="20"
          placeholder="2–20 个字符，中文/字母/数字/下划线"
          confirm-type="next"
        />
        <mx-field
          v-model="password"
          label="密码"
          :password="true"
          placeholder="至少 8 位，含字母与数字"
          confirm-type="done"
          class="form-field"
          @enter="submit"
        />
        <text class="hint note">注册后可用「用户名 + 密码」直接登录，无需手机号。</text>
        <text class="hint note">不得使用管理员、官方、政府机关等名称，违者注册会被拒绝。</text>
      </block>

      <!-- internal:start -->
      <block v-else>
        <mx-field
          v-model="onekeyToken"
          label="本机号码"
          hint="点下方按钮唤起本机号码认证，一次完成注册与登录。"
          placeholder="本机号码认证凭证（开发态填 dev:手机号）"
          confirm-type="done"
          @enter="submit"
        />
        <text class="hint note">同一手机号已注册时直接登录，不会重复建号。</text>
      </block>
      <!-- internal:end -->

      <mx-field
        v-model="nickname"
        label="昵称（选填）"
        :maxlength="24"
        placeholder="不填则自动生成"
        confirm-type="done"
        class="form-field"
      />

      <mx-state v-if="error" variant="error" :text="error" />

      <!-- 隐私同意：注册提交前必须勾选；未勾选点提交会被拦下并高亮 -->
      <view
        class="consent"
        :class="{ 'consent--error': consentError }"
        role="checkbox"
        :aria-checked="consent"
        aria-label="同意《隐私政策与权限说明》"
        hover-class="is-press"
        @tap="toggleConsent"
      >
        <view class="consent-box" :class="{ 'consent-box--on': consent }">
          <text v-if="consent" class="consent-tick mono">✓</text>
        </view>
        <view class="consent-text">
          <text class="consent-line">我已阅读并同意</text>
          <text class="consent-link" role="link" aria-label="打开《隐私政策与权限说明》" @tap.stop="openPrivacy">《隐私政策与权限说明》</text>
          <text class="consent-line">（版本 {{ privacyVersion }}），授权按说明处理我的账号与设备信息。</text>
        </view>
      </view>
      <text v-if="consentError" class="consent-hint">请先勾选同意《隐私政策与权限说明》后再注册</text>
    </view>

    <view class="guest">
      <view class="rule" />
      <text class="eyebrow">GUEST</text>
      <text class="guest-title">先逛逛</text>
      <text class="hint">游客账号在同一设备上直接可用，之后可在「星际联邦通行证」绑定手机号或补设用户名升级。</text>
      <view
        class="guest-btn"
        :class="{ 'btn--disabled': submitting }"
        role="button"
        aria-label="游客身份进入"
        :aria-disabled="submitting || undefined"
        hover-class="is-press"
        @tap="guestStart"
      >
        <text class="guest-btn-text">{{ submitting ? '创建中…' : '游客身份进入' }}</text>
        <text class="guest-btn-arrow mono">→</text>
      </view>
    </view>

    <!-- 第三方渠道：只展示服务端下发的已开通渠道，缺 code / 渠道未配置给明确提示 -->
    <view v-if="visibleProviders.length" class="sheet oauth">
      <mx-section-header title="第三方账号" hint="仅展示已开通渠道；首次授权会自动建号并绑定。" />
      <view class="oauth-grid">
        <view
          v-for="p in visibleProviders"
          :key="p.key"
          class="oauth-btn"
          role="button"
          :aria-label="`使用 ${p.label} 注册或登录`"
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
      title="第三方渠道暂不可达"
      text="手机号 / 邮箱 / 用户名注册不受影响。"
    />
    <mx-state
      v-else
      variant="empty"
      title="暂无已开通的第三方渠道"
      text="服务端配置后会在这里出现。"
    />

    <!-- 吸底动作：注册并登录 / 去登录 -->
    <mx-action-bar
      primary-text="注册并登录"
      secondary-text="去登录"
      :primary-disabled="submitting"
      @primary="submit"
      @secondary="goLogin"
    />

    <text class="foot mono">MIXMAPP · ISSUING DESK</text>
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
  loginByOAuth,
} from '../../stores/session';
import { ROUTES } from '../../routes';
import {
  PRIVACY_POLICY_VERSION,
  buildPrivacyConsent,
  recordPrivacyConsent,
  resolvePrivacyConsent,
} from '../../privacy';
import MxModeTabs from '../../components/mx-mode-tabs/mx-mode-tabs.vue';
import MxField from '../../components/mx-field/mx-field.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxSectionHeader from '../../components/mx-section-header/mx-section-header.vue';
import MxActionBar from '../../components/mx-action-bar/mx-action-bar.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('注册通行证', '创建 MixmAPP 通行证，分配唯一公民编号。');

const H5 = typeof window !== 'undefined';

const mode = ref<'phone' | 'email' | 'username' | 'onekey'>('phone');
const MODE_OPTIONS: Array<{ value: typeof mode.value; label: string }> = [
  { value: 'phone', label: '手机号' },
  { value: 'email', label: '邮箱' },
  { value: 'username', label: '用户名' },
  { value: 'onekey', label: '一键' },
];
const phone = ref('');
const code = ref('');
const email = ref('');
const username = ref('');
const password = ref('');
// internal:start
const onekeyToken = ref('');
// internal:end
const nickname = ref('');
const devCode = ref('');
const error = ref('');
const submitting = ref(false);
const sending = ref(false);
const counting = ref(false);
const countdown = ref(0);
/** 隐私政策同意：默认不勾选，注册提交前必须由用户主动勾选。 */
const consent = ref(false);
const consentError = ref(false);
const privacyVersion = PRIVACY_POLICY_VERSION;

/** 同意来源：标明注册方式与端，随请求上报服务端落库。 */
function consentSource(kind: string): string {
  const native = Boolean((globalThis as { Capacitor?: any }).Capacitor?.isNativePlatform?.());
  return `register:${kind}/${native ? 'android' : 'web'}`;
}

function toggleConsent(): void {
  consent.value = !consent.value;
  if (consent.value) consentError.value = false;
}

function openPrivacy(): void {
  uni.navigateTo({ url: ROUTES.legalPrivacy });
}

/** 未勾选同意时拦下注册，并高亮勾选行。 */
function requireConsent(): boolean {
  if (consent.value) return true;
  consentError.value = true;
  toast('请先勾选同意隐私政策与权限说明');
  return false;
}

/** 服务端只下发已配置渠道；前端不再维护静态渠道表，渠道关闭时不露出可点入口。 */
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

/** 设备标识：游客账号按设备复用，避免同一台机器每次进来都新建号。 */
function getDeviceId(): string {
  const key = 'mixmapp:deviceId';
  const cached = uni.getStorageSync(key) as string | '';
  if (cached) return cached;
  const next = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  uni.setStorageSync(key, next);
  return next;
}

function goLogin(): void {
  uni.redirectTo({ url: ROUTES.login });
}

function toast(title: string, icon: 'none' | 'success' = 'none'): void {
  uni.showToast({ title, icon, duration: 2200 });
}

/** 进入注册页即处理第三方授权回跳：缺 code / 渠道标识时给明确提示。 */
function readOAuthReturn(): void {
  if (!H5) return;
  const oauthError = getOAuthError();
  if (oauthError) {
    error.value = `第三方授权被取消或失败：${oauthError}`;
    return;
  }
  const hasCode = Boolean(new URLSearchParams(window.location.search).get('code'));
  const provider = getOAuthProvider();
  if (hasCode && !provider) {
    error.value = '第三方授权回跳缺少渠道标识，请从注册页重新发起。';
    return;
  }
  if (provider && hasCode) void completeOAuth(provider);
}

/** OAuth 回跳完成：隐私同意按本机记录校验，不绕过隐私门禁。 */
async function completeOAuth(provider: OAuthProviderId): Promise<void> {
  const consented = await resolvePrivacyConsent();
  if (!consented) {
    error.value = '请先返回注册页勾选同意《隐私政策与权限说明》后再继续。';
    return;
  }
  try {
    const result = await loginByOAuth(provider);
    await recordPrivacyConsent(consentSource(`oauth-${provider}`));
    uni.showToast({
      title: result.isNewUser ? '第三方账号已注册' : '登录成功',
      icon: 'none',
    });
    setTimeout(() => uni.switchTab({ url: ROUTES.me }), 600);
  } catch (e) {
    toast(e instanceof Error ? e.message : '第三方登录不可用');
  }
}

onMounted(() => {
  void loadProviders();
  readOAuthReturn();
});

async function sendCode(): Promise<void> {
  if (counting.value || sending.value) return;
  if (!/^1[3-9]\d{9}$/.test(phone.value)) {
    error.value = '请输入正确的手机号';
    return;
  }
  sending.value = true;
  error.value = '';
  try {
    const res = await authApi.requestSmsCode(phone.value, 'register');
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
    toast('验证码已发送');
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : '发送失败';
  } finally {
    sending.value = false;
  }
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  if (!requireConsent()) return;
  error.value = '';
  submitting.value = true;
  const source = consentSource(mode.value);
  const privacyConsent = buildPrivacyConsent(source);
  try {
    let data: AuthResult;
    if (mode.value === 'phone') {
      data = await authApi.registerByPhone({
        phone: phone.value,
        code: code.value,
        ...(nickname.value ? { nickname: nickname.value } : {}),
        privacyConsent,
      });
    } else if (mode.value === 'email') {
      data = await authApi.registerByEmail({
        email: email.value,
        password: password.value,
        ...(nickname.value ? { nickname: nickname.value } : {}),
        privacyConsent,
      });
    } else if (mode.value === 'username') {
      data = await authApi.registerByUsername({
        username: username.value,
        password: password.value,
        ...(nickname.value ? { nickname: nickname.value } : {}),
        privacyConsent,
      });
    }
    // internal:start
    else {
      data = await authApi.oneKey({
        token: onekeyToken.value,
        ...(nickname.value ? { nickname: nickname.value } : {}),
        privacyConsent,
      });
    }
    // internal:end
    await applyAuth(data);
    // 服务端已随请求落库；本地再记一份，保证离线冷启动也有记录
    await recordPrivacyConsent(source);
    // 重复注册由服务端按 isNewUser 区分：已存在账号直接登录，不伪造“新建”成功
    const title = data.isNewUser
      ? `注册成功 ${data.user.accountNo}`
      : `账号已存在，已为你登录 ${data.user.accountNo}`;
    uni.showToast({ title, icon: 'none', duration: 2500 });
    setTimeout(() => uni.switchTab({ url: ROUTES.me }), 800);
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : '注册失败，请稍后重试';
  } finally {
    submitting.value = false;
  }
}

/** 游客入口：不填任何资料，用设备号建号（同设备重复点会恢复原账号）。 */
async function guestStart(): Promise<void> {
  if (submitting.value) return;
  if (!requireConsent()) return;
  error.value = '';
  submitting.value = true;
  const source = consentSource('guest');
  try {
    const data = await authApi.registerGuest({
      deviceId: getDeviceId(),
      privacyConsent: buildPrivacyConsent(source),
    });
    await applyAuth(data);
    await recordPrivacyConsent(source);
    uni.showToast({
      title: data.isNewUser ? `游客账号 ${data.user.accountNo}` : '已恢复游客账号',
      icon: 'none',
      duration: 2500,
    });
    setTimeout(() => uni.switchTab({ url: ROUTES.me }), 800);
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : '游客账号创建失败，请稍后重试';
  } finally {
    submitting.value = false;
  }
}

/** 发起第三方授权：勾选同意后先落地本机同意记录，回跳时才能校验通过。 */
async function oauthLogin(provider: OAuthProviderOption): Promise<void> {
  if (!requireConsent()) return;
  if (!H5) {
    toast('该端请在对应 App 内接入 SDK 后使用');
    return;
  }
  await recordPrivacyConsent(consentSource(`oauth-${provider.key}`));
  window.location.assign(oauthStartUrl(provider.key));
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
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

/* ---------- 隐私同意（注册前置条件） ---------- */
.consent {
  display: flex;
  align-items: flex-start;
  gap: $sp-2;
  margin-top: $sp-4;
  padding: $sp-3;
  border: 1rpx solid $paper-3;
  border-radius: $r-sm;
  background: $paper-2;
}

.consent--error {
  border-color: $signal;
}

.consent-box {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34rpx;
  height: 34rpx;
  margin-top: 2rpx;
  border: 2rpx solid $ink-4;
  border-radius: $r-xs;
  background: $shell;
}

.consent-box--on {
  border-color: $brand;
  background: $brand;
}

.consent-tick {
  font-size: 22rpx;
  line-height: 1;
  color: $shell;
}

.consent-text {
  flex: 1;
  min-width: 0;
  font-size: $fs-micro;
  line-height: 1.6;
  color: $ink-3;
}

.consent-link {
  color: $brand;
}

.consent-hint {
  display: block;
  margin-top: 12rpx;
  font-size: $fs-micro;
  color: $signal;
}

/* ---------- 游客侧门 ---------- */
.guest {
  margin-top: $sp-4;
  padding: $sp-4 $sp-1 0;
}

.guest .rule {
  margin-bottom: $sp-4;
}

.guest-title {
  display: block;
  margin-top: 12rpx;
  font-family: $font-display;
  font-size: $fs-h2;
  font-weight: 800;
  letter-spacing: $ls-tight;
  @include mx-gradient-text;
}

.guest .hint {
  margin-top: 10rpx;
}

.guest-btn {
  display: flex;
  align-items: center;
  margin-top: $sp-3;
  min-height: 88rpx;
  padding: 0 $sp-1;
}

.guest-btn-text {
  font-size: $fs-meta;
  font-weight: 600;
  letter-spacing: 1rpx;
  color: $brand-deep;
}

.guest-btn-arrow {
  margin-left: 12rpx;
  font-size: $fs-meta;
  color: $brand-deep;
}

/* ---------- 第三方 ---------- */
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
