<template>
  <view class="page page--danger mx-ime-pad">
    <mx-bar title="注销账号" />

    <view class="head">
      <text class="eyebrow">DELETE ACCOUNT</text>
      <text class="hint">注销操作不可恢复，请先仔细阅读以下后果与订单保留范围。</text>
    </view>

    <!-- 风险与后果 -->
    <view class="sheet block">
      <mx-section-header title="注销后会发生什么" hint="以下后果不可恢复，请逐条确认。" />
      <view class="rule" />
      <view class="consequence">
        <text class="consequence-dot mono">!</text>
        <text class="consequence-text">服务端账号及个人数据将被永久删除，不可恢复，也无法找回。</text>
      </view>
      <view class="consequence">
        <text class="consequence-dot mono">!</text>
        <text class="consequence-text">全部登录会话立即失效，包括其它设备上的登录，注销后需重新登录。</text>
      </view>
      <view class="consequence">
        <text class="consequence-dot mono">!</text>
        <text class="consequence-text">订单仅保留交易凭证必需字段；收货人姓名、电话、地址、备注等可识别信息将不可逆清除。</text>
      </view>
      <view class="consequence">
        <text class="consequence-dot mono">!</text>
        <text class="consequence-text">本机保存的登录态与账号相关缓存将在注销完成后清空。</text>
      </view>
    </view>

    <!-- 服务端仍保留什么：保留/清除口径由后端决定，页面只做说明 -->
    <view class="sheet block">
      <mx-section-header
        title="服务端仍保留的订单凭证"
        hint="为履约、售后与对账需要，订单不会删行，仅保留以下最小字段。"
      />
      <view class="rule" />
      <view class="keep-row"><text class="keep-k mono">保留</text><text class="keep-v">订单号、金额（含优惠与实付）、商品快照（商品、标题、数量、单价）</text></view>
      <view class="keep-row"><text class="keep-k mono">保留</text><text class="keep-v">下单 / 支付 / 发货 / 完成时间、订单状态、支付流水号与金额</text></view>
      <view class="keep-row keep-row--last"><text class="keep-k mono">清除</text><text class="keep-v">姓名、手机号、地址文本、备注、经纬度等可定位字段，以及账号资料、绑定标识、收货地址、收藏、购物车、设备快照与登录凭证</text></view>
    </view>

    <!-- 身份校验 + 二次确认：加载 / 错误 / 方式表单三态 -->
    <view class="sheet form">
      <mx-state v-if="optionsLoading" variant="loading" title="正在读取可用的校验方式…" />
      <mx-state
        v-else-if="!methods.length"
        variant="error"
        title="校验方式读取失败"
        :text="error || '服务端未返回可用的校验方式'"
        action-text="重试"
        @action="loadOptions"
      />
      <block v-else>
        <view v-if="methods.length > 1" class="mode">
          <mx-chip
            v-for="m in methods"
            :key="m"
            :label="METHOD_LABEL[m]"
            :active="method === m"
            @select="switchMethod(m)"
          />
        </view>

        <!-- 密码方式 -->
        <mx-field
          v-if="method === 'password'"
          v-model="password"
          label="当前密码"
          :password="true"
          placeholder="请输入当前账号密码"
          confirm-type="done"
          class="form-field"
          @enter="submit"
        />

        <!-- 短信验证码方式 -->
        <block v-else-if="method === 'sms'">
          <mx-list-row title="绑定手机" :value="options?.phone ?? '未绑定手机号'" />
          <view class="code-row">
            <mx-field
              v-model="code"
              label="短信验证码"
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
          <text v-if="devCode" class="dev-hint">开发态验证码：{{ devCode }}</text>
        </block>

        <!-- 设备确认方式：读取最近登录设备快照，缺快照时明确提示，不伪造通过 -->
        <block v-else>
          <view v-if="deviceInfo" class="device-card">
            <mx-list-row title="机型" :value="deviceInfo.model || '—'" />
            <mx-list-row title="系统" :value="deviceOsText" />
            <mx-list-row title="网络" :value="networkTypeLabel(deviceInfo.networkType)" />
            <mx-list-row title="最近在线" :value="lastSeenText" />
          </view>
          <mx-state
            v-else
            variant="empty"
            title="未读取到最近登录设备快照"
            text="请确认当前设备即常用设备后继续。"
          />
          <view
            class="btn btn--ghost btn--sm device-challenge"
            :class="{ 'btn--disabled': challengeReady }"
            role="button"
            aria-label="确认本机为最近登录设备"
            :aria-disabled="challengeReady || undefined"
            hover-class="is-press"
            @tap="requestChallenge"
          >
            <text class="btn-text">{{ challengeReady ? '设备确认已通过' : '确认本机为最近登录设备' }}</text>
          </view>
        </block>

        <!-- 二次确认口令 -->
        <mx-field
          v-model="confirmText"
          label="二次确认"
          hint="请逐字输入「注销」，确认你已知晓上述后果并申请永久删除账号。"
          placeholder="输入「注销」二字"
          confirm-type="done"
          class="form-field confirm-block"
          @enter="submit"
        />

        <mx-state v-if="error" variant="error" :text="error" />
        <text class="foot-note">提交后服务端将校验身份；校验失败不会删除任何数据，可原地重试。</text>
      </block>
    </view>

    <!-- 吸底危险提交：校验失败不删数据，由服务端返回后原地重试 -->
    <mx-action-bar
      primary-text="确认注销账号"
      primary-kind="danger"
      :primary-disabled="submitting"
      @primary="submit"
    />

    <text class="foot mono">MIXMAPP · ACCOUNT DELETION</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import {
  accountApi,
  ApiError,
  authApi,
  clearTokens,
  deviceApi,
  type AccountDeletionMethod,
  type AccountDeletionOptions,
  type DeleteAccountBody,
  type DeleteAccountResult,
  type DeviceContextDto,
} from '../../api/client';
import { getDeviceSnapshot, networkTypeLabel } from '../../device';
import { session } from '../../stores/session';
import { ROUTES } from '../../routes';
import MxSectionHeader from '../../components/mx-section-header/mx-section-header.vue';
import MxChip from '../../components/mx-chip/mx-chip.vue';
import MxField from '../../components/mx-field/mx-field.vue';
import MxListRow from '../../components/mx-list-row/mx-list-row.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxActionBar from '../../components/mx-action-bar/mx-action-bar.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('注销账号', '确认账号注销方式与数据级联删除后果。');

const METHOD_ORDER: AccountDeletionMethod[] = ['password', 'sms', 'device'];

const METHOD_LABEL: Record<AccountDeletionMethod, string> = {
  password: '密码',
  sms: '手机验证码',
  device: '设备确认',
};

/** 错误码 → 中文提示；校验类失败不得删除数据，保留输入供原地重试。 */
const ERROR_TEXT: Record<string, string> = {
  DELETE_CONFIRM_REQUIRED: '确认口令不正确，请逐字输入「注销」后再提交。',
  DELETE_VERIFY_FAILED: '密码或验证码不正确，未删除任何数据；请核对后原地重试。',
  DELETE_CHALLENGE_REQUIRED: '设备校验票据缺失，请先完成本机设备确认。',
  DELETE_CHALLENGE_INVALID: '设备校验票据已过期或失效，请重新发起设备确认。',
  DELETE_DEVICE_MISMATCH: '当前设备与最近登录设备不一致，无法通过设备校验。',
  DELETE_METHOD_NOT_ALLOWED: '当前账号不支持该校验方式，请更换可用方式。',
  ACCOUNT_ALREADY_DELETED: '账号已注销或不存在，请返回登录页重新登录。',
  NETWORK: '网络异常，请稍后重试。',
};

const options = ref<AccountDeletionOptions | null>(null);
const optionsLoading = ref(true);
const method = ref<AccountDeletionMethod>('password');
const password = ref('');
const code = ref('');
const confirmText = ref('');
const challenge = ref('');
const challengeDeviceId = ref('');
const deviceInfo = ref<DeviceContextDto | null>(null);
const submitting = ref(false);
const sending = ref(false);
const counting = ref(false);
const countdown = ref(0);
const devCode = ref('');
const error = ref('');

const methods = computed<AccountDeletionMethod[]>(() => {
  const list = options.value?.methods ?? [];
  return METHOD_ORDER.filter((m) => list.includes(m));
});

const challengeReady = computed(() => Boolean(challenge.value && challengeDeviceId.value));

const deviceOsText = computed(() => {
  const info = deviceInfo.value;
  if (!info) return '—';
  return info.osVersion ? `${info.osName} ${info.osVersion}` : info.osName;
});

const lastSeenText = computed(() => {
  const at = deviceInfo.value?.updatedAt;
  if (!at) return '—';
  try {
    return new Date(at).toLocaleString();
  } catch {
    return at;
  }
});

onLoad(() => {
  void loadOptions();
});

async function loadOptions(): Promise<void> {
  optionsLoading.value = true;
  error.value = '';
  try {
    const res = await accountApi.deletionOptions();
    options.value = res;
    const ordered = METHOD_ORDER.filter((m) => res.methods.includes(m));
    method.value = ordered[0] ?? res.methods[0] ?? 'device';
    if (method.value === 'device') void loadDevice();
  } catch (e) {
    error.value = mapError(e);
  } finally {
    optionsLoading.value = false;
  }
}

function switchMethod(next: AccountDeletionMethod): void {
  if (method.value === next) return;
  method.value = next;
  error.value = '';
  password.value = '';
  code.value = '';
  challenge.value = '';
  challengeDeviceId.value = '';
  if (next === 'device') void loadDevice();
}

async function loadDevice(): Promise<void> {
  try {
    const res = await deviceApi.getContext();
    deviceInfo.value = res.device;
  } catch {
    deviceInfo.value = null;
  }
}

async function sendCode(): Promise<void> {
  if (counting.value || sending.value) return;
  const phone = options.value?.phone;
  if (!phone) {
    error.value = '当前账号没有绑定手机号，请更换校验方式。';
    return;
  }
  sending.value = true;
  error.value = '';
  try {
    const res = await authApi.requestSmsCode(phone, 'delete');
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
    error.value = mapError(e);
  } finally {
    sending.value = false;
  }
}

async function requestChallenge(): Promise<void> {
  if (submitting.value || challengeReady.value) return;
  error.value = '';
  const snapshot = getDeviceSnapshot();
  try {
    const res = await accountApi.deleteChallenge(snapshot.deviceId);
    challenge.value = res.challenge;
    challengeDeviceId.value = snapshot.deviceId;
    uni.showToast({ title: '设备确认已通过', icon: 'none' });
  } catch (e) {
    error.value = mapError(e);
  }
}

function validate(): string {
  if (confirmText.value !== '注销') return '请逐字输入「注销」以确认注销账号。';
  if (method.value === 'password' && !password.value) return '请输入当前账号密码。';
  if (method.value === 'sms' && !/^\d{6}$/.test(code.value)) return '请输入 6 位短信验证码。';
  if (method.value === 'device' && !challengeReady.value) return '请先完成本机设备确认。';
  return '';
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  const invalid = validate();
  if (invalid) {
    error.value = invalid;
    return;
  }
  submitting.value = true;
  error.value = '';
  try {
    const body: DeleteAccountBody = { confirm: '注销', method: method.value };
    if (method.value === 'password') body.password = password.value;
    else if (method.value === 'sms') body.code = code.value;
    else {
      body.deviceId = challengeDeviceId.value;
      body.challenge = challenge.value;
    }
    const res = await accountApi.delete(body);
    onDeleted(res);
  } catch (e) {
    error.value = mapError(e);
  } finally {
    submitting.value = false;
  }
}

/** 注销成功：清空本机登录态与账号缓存，回登录页。 */
function clearLocalSession(): void {
  clearTokens();
  uni.removeStorageSync('mixmapp:user');
  uni.removeStorageSync('mixmapp:adminToken');
  session.user = null;
  session.accessToken = null;
}

function onDeleted(res: DeleteAccountResult): void {
  clearLocalSession();
  const content = `已注销账号：失效 ${res.revokedSessions} 个登录会话，${res.ordersAnonymized} 笔订单完成脱敏。`;
  uni.showModal({
    title: '账号已注销',
    content,
    showCancel: false,
    confirmText: '返回登录页',
    success: () => {
      uni.reLaunch({ url: ROUTES.login });
    },
  });
}

function mapError(e: unknown): string {
  if (e instanceof ApiError) return ERROR_TEXT[e.code] ?? (e.message || '注销申请提交失败，请稍后重试。');
  return '注销申请提交失败，请稍后重试。';
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background: $paper;
  /* 吸底确认注销占用底部空间 */
  padding: $sp-4 $sp-4 calc(200rpx + var(--mx-safe-bottom) + var(--mx-ime-bottom));
}

.head {
  margin-bottom: $sp-4;
}

.head .hint {
  margin-top: 8rpx;
}

.block {
  margin-top: $sp-3;
  padding: $sp-4;
}

.block .rule {
  margin-top: $sp-2;
  margin-bottom: $sp-2;
}

/* ---------- 后果清单 ---------- */
.consequence {
  display: flex;
  align-items: flex-start;
  padding: 16rpx 0;
  border-bottom: 1rpx solid $paper-2;
}

.consequence:last-child {
  border-bottom: none;
}

.consequence-dot {
  flex-shrink: 0;
  width: 32rpx;
  height: 32rpx;
  margin-right: 12rpx;
  border-radius: 50%;
  background: $signal;
  color: $shell;
  font-size: $fs-micro;
  line-height: 32rpx;
  text-align: center;
}

.consequence-text {
  flex: 1;
  min-width: 0;
  font-size: $fs-meta;
  line-height: 1.6;
  color: $ink-2;
}

/* ---------- 保留清单 ---------- */
.keep-row {
  display: flex;
  align-items: flex-start;
  padding: 16rpx 0;
  border-bottom: 1rpx solid $paper-2;
}

.keep-row--last {
  border-bottom: none;
}

.keep-k {
  flex-shrink: 0;
  width: 64rpx;
  font-size: $fs-micro;
  letter-spacing: $ls-label;
  color: $brand-deep;
}

.keep-row--last .keep-k {
  color: $signal;
}

.keep-v {
  flex: 1;
  min-width: 0;
  font-size: $fs-meta;
  line-height: 1.6;
  color: $ink-2;
}

/* ---------- 表单 ---------- */
.form {
  margin-top: $sp-4;
  padding: $sp-4;
}

.mode {
  display: flex;
  flex-wrap: wrap;
  gap: $sp-2;
  margin-bottom: $sp-4;
}

.form-field {
  margin-top: $sp-3;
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

/* ---------- 设备快照（mx-list-row 组合） ---------- */
.device-card {
  margin-top: $sp-2;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
  background: $shell;
  overflow: hidden;
}

.device-challenge {
  margin-top: $sp-3;
}

.btn-text {
  font-size: $fs-meta;
  color: $acc-2;
}

.confirm-block {
  padding-top: $sp-3;
  border-top: 1rpx solid $paper-3;
}

.foot-note {
  display: block;
  margin-top: $sp-3;
  font-size: $fs-micro;
  line-height: 1.6;
  color: $ink-3;
  text-align: center;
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
