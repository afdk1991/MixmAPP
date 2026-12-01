<template>
  <view class="page admin-page mx-ime-pad">
    <mx-bar title="管理后台" />

    <!-- ---------- 门禁：未通过令牌校验前整组后台不可见 ---------- -->
    <mx-state
      v-if="!unlocked"
      :variant="gateLoading ? 'loading' : gateError ? 'error' : 'empty'"
      :mark="gateLoading ? '' : gateError ? '!' : '锁'"
      :title="gateLoading ? '正在校验管理令牌' : gateError ? '管理面未开放' : '管理后台已锁定'"
      :text="
        gateLoading
          ? '读取数据库落点以确认令牌有效。'
          : gateError || '未配置 ADMIN_TOKEN 时整组后台不可见；输入本机保存的管理令牌后读取落点。'
      "
    >
      <view class="gate-form">
        <mx-field
          v-model="token"
          label="管理令牌"
          type="text"
          placeholder="x-admin-token（服务端 ADMIN_TOKEN）"
          :password="true"
          :disabled="gateLoading"
          @enter="refresh"
        />
        <view class="gate-actions">
          <view
            class="btn btn--deep gate-btn"
            :class="{ 'btn--disabled': gateLoading || !token.trim() }"
            role="button"
            aria-label="读取后台落点"
            :aria-disabled="(gateLoading || !token.trim()) || undefined"
            hover-class="is-press"
            @tap="refresh"
          >
            <text>读取落点</text>
          </view>
          <view class="btn btn--ghost gate-btn" role="button" aria-label="记住管理令牌" hover-class="is-press" @tap="saveToken">
            <text>记住令牌</text>
          </view>
        </view>
        <text class="hint">令牌只保存在本机；服务端未设置 ADMIN_TOKEN 时相关接口一律 404，不暴露后台是否存在。</text>
        <text v-if="notice" class="notice">{{ notice }}</text>
      </view>
    </mx-state>

    <template v-else>
    <!-- ---------- 深场页头 ---------- -->
    <view class="head">
      <view class="head-row">
        <view class="head-text">
          <text class="head-eyebrow mono">ADMIN SURFACE</text>
          <text class="head-title">数据库落点</text>
          <text class="head-sub mono">本机 PG 权威 · 云 PG 备援</text>
        </view>
        <view class="head-chip" :class="{ 'head-chip--off': !status }">
          <text class="head-chip-text mono">{{ status ? 'CONNECTED' : 'LOCKED' }}</text>
        </view>
      </view>
    </view>

    <view class="body">
      <!-- ---------- 数字档案：2×2 指标 ---------- -->
      <view v-if="status" class="metrics">
        <view class="metric">
          <text class="metric-k mono">CURRENT</text>
          <text class="metric-v mono">{{ currentLabel }}</text>
        </view>
        <view class="metric">
          <text class="metric-k mono">DRIVER</text>
          <text class="metric-v mono">{{ status.driver }}</text>
        </view>
        <view class="metric">
          <text class="metric-k mono">BACKUP</text>
          <text class="metric-v mono" :class="{ 'metric-v--warn': !status.available.cloudbase.configured }">
            {{ backupLabel }}
          </text>
        </view>
        <view class="metric">
          <text class="metric-k mono">SWEEP</text>
          <text class="metric-v mono">{{ sweepCount }}</text>
        </view>
      </view>

      <!-- ---------- 令牌状态：通过后仅保留切换入口 ---------- -->
      <view class="unlock-bar">
        <text class="hint unlock-hint">管理令牌校验通过 · 服务端管理面已开放</text>
        <view class="btn btn--ghost btn--sm" role="button" aria-label="切换管理令牌" hover-class="is-press" @tap="lock">
          <text>切换令牌</text>
        </view>
      </view>

      <!-- ---------- 落点档案 ---------- -->
      <view v-if="status" class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">CURRENT</text>
            <text class="sec-title">{{ status.target === 'cloudbase' ? 'CloudBase 云 PG（备援）' : '云服务器本机 PG（权威）' }}</text>
          </view>
        </view>
        <view class="row"><text class="k">驱动</text><text class="v mono">{{ status.driver }}</text></view>
        <view class="row"><text class="k">实际主机</text><text class="v mono">{{ status.host }}</text></view>
        <view class="row"><text class="k">连接串来源</text><text class="v mono">{{ status.source }}</text></view>
        <view class="row row--last row--stack">
          <text class="k">云 PG 已配置</text>
          <text class="v v--wrap mono" :class="{ warn: !status.available.cloudbase.configured }">
            {{ status.available.cloudbase.configured ? status.available.cloudbase.host : '未配置连接串' }}
          </text>
        </view>
      </view>

      <!-- ---------- 切换落点 ---------- -->
      <view v-if="status" class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">SWITCH</text>
            <text class="sec-title">切换落点</text>
          </view>
        </view>
        <text class="hint">热切换，不重启进程。切换前会先建连接并 ping 验证，连不通就不切，旧库继续服务。</text>
        <view class="btn-row">
          <view class="btn btn--deep btn--block" :class="{ 'btn--disabled': loading }" role="button" aria-label="切换到 CloudBase 云 PG" :aria-disabled="loading" hover-class="is-press" @tap="switchTo('cloudbase')">
            <text>{{ loading ? '处理中…' : '切到云 PG' }}</text>
          </view>
          <view class="btn btn--ghost btn--block" :class="{ 'btn--disabled': loading }" role="button" aria-label="切换到服务器 PG" :aria-disabled="loading" hover-class="is-press" @tap="switchTo('server')">
            <text>{{ loading ? '处理中…' : '切到服务器 PG' }}</text>
          </view>
        </view>
      </view>

      <!-- ---------- 超时订单扫描 ---------- -->
      <view v-if="status" class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">ORDERS</text>
            <text class="sec-title">超时订单扫描</text>
          </view>
        </view>
        <text class="hint">待支付订单超过 TTL 会被取消并归还库存；这里可以手动触发一次。</text>
        <view class="btn btn--ghost btn--block" :class="{ 'btn--disabled': loading }" role="button" aria-label="立刻扫描超时订单" :aria-disabled="loading" hover-class="is-press" @tap="sweep">
          <text>{{ loading ? '处理中…' : '立刻扫描' }}</text>
        </view>
        <view v-if="sweepResult" class="row row--last sweep-row">
          <text class="k">本次取消</text>
          <text class="v mono">{{ sweepResult.count }} 单 · TTL {{ sweepResult.ttlMinutes }} 分钟</text>
        </view>
      </view>

      <!-- ---------- OAuth 渠道注册表 ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">OAUTH</text>
            <text class="sec-title">登录渠道注册表</text>
          </view>
        </view>
        <text class="hint">全量渠道状态、缺失配置与运行时开关；缺凭证渠道不可启用，C 类渠道不开放。</text>
        <view class="btn-row">
          <view class="btn btn--ghost" :class="{ 'btn--disabled': oauthLoading }" role="button" aria-label="读取 OAuth 登录渠道" :aria-disabled="oauthLoading" hover-class="is-press" @tap="loadOauth">
            <text>{{ oauthLoading ? '读取中…' : '读取渠道' }}</text>
          </view>
        </view>
        <view v-if="oauthSummary" class="row">
          <text class="k">渠道总数</text>
          <text class="v">{{ oauthSummary.total }} · 就绪 {{ oauthSummary.ready.length }}</text>
        </view>
        <view v-for="p in oauthProviders" :key="p.key" class="prov-row">
          <view class="prov-main">
            <text class="prov-name">{{ p.name }}</text>
            <text class="prov-meta mono">{{ p.key }} · {{ PROVIDER_STATUS_TEXT[p.status] }}</text>
            <text v-if="p.reason" class="prov-reason">{{ p.reason }}</text>
          </view>
          <view
            v-if="p.status !== 'unavailable'"
            class="prov-toggle"
            :class="{ 'prov-toggle--on': p.enabled }"
            role="switch"
            :aria-checked="p.enabled"
            :aria-label="`${p.name} 渠道${p.enabled ? '停用' : '启用'}`"
            hover-class="is-press"
            @tap="toggleProvider(p)"
          >
            <text class="prov-toggle-text">{{ p.enabled ? '停用' : '启用' }}</text>
          </view>
        </view>
      </view>

      <!-- ---------- 账号合并审计 ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">MERGES</text>
            <text class="sec-title">账号合并审计</text>
          </view>
        </view>
        <text class="hint">同一第三方身份落在多个账号的候选，以及历史合并记录；回滚按合并前快照还原。</text>
        <view class="btn-row">
          <view class="btn btn--ghost" :class="{ 'btn--disabled': mergesLoading }" role="button" aria-label="读取账号合并记录" :aria-disabled="mergesLoading" hover-class="is-press" @tap="loadMerges">
            <text>{{ mergesLoading ? '读取中…' : '读取合并记录' }}</text>
          </view>
        </view>
        <view class="row">
          <text class="k">重复身份候选</text>
          <text class="v">{{ mergeCandidateCount }} 组</text>
        </view>
        <view v-if="!merges.length" class="hint">暂无合并记录。</view>
        <view v-for="m in merges" :key="m.id" class="prov-row">
          <view class="prov-main">
            <text class="prov-name">{{ m.reason }} · {{ m.status }}</text>
            <text class="prov-meta mono">{{ m.id }}</text>
            <text class="prov-reason">
              完成 {{ fmtTime(m.completedAt) }}<text v-if="m.rolledBackAt"> · 已回滚 {{ fmtTime(m.rolledBackAt) }}</text>
            </text>
          </view>
          <view
            v-if="m.status === 'completed' && !m.rolledBackAt"
            class="prov-toggle"
            role="button"
            :aria-label="`回滚合并记录 ${m.id}`"
            hover-class="is-press"
            @tap="rollbackMerge(m)"
          >
            <text class="prov-toggle-text">回滚</text>
          </view>
        </view>
      </view>

      <!-- ---------- 登录设备与网络（契约 docs/39 §3.3 / §6） ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">DEVICES</text>
            <text class="sec-title">登录设备与网络</text>
          </view>
        </view>
        <text class="hint">按用户 ID 查询最近登录会话的设备号、IP 与网络；会话 id 只展示后端下发的哈希前缀。</text>
        <view class="btn-row">
          <input class="field session-input" aria-label="用户 ID" placeholder="用户 ID" v-model="sessionUserId" @confirm="loadUserSessions" />
          <view class="btn btn--ghost" :class="{ 'btn--disabled': sessionsLoading }" role="button" aria-label="查询用户登录会话" :aria-disabled="sessionsLoading" hover-class="is-press" @tap="loadUserSessions">
            <text>{{ sessionsLoading ? '查询中…' : '查询' }}</text>
          </view>
        </view>

        <block v-if="latestSession">
          <view class="row">
            <text class="k">设备号</text>
            <text class="v mono">{{ latestSession.deviceId || '—' }}</text>
          </view>
          <view class="row">
            <text class="k">机型</text>
            <text class="v">{{ latestSession.model || '—' }}</text>
          </view>
          <view class="row">
            <text class="k">系统</text>
            <text class="v">{{ latestOsText }}</text>
          </view>
          <view class="row">
            <text class="k">IP 地址</text>
            <text class="v mono">{{ latestSession.ip || '—' }}</text>
          </view>
          <view class="row">
            <text class="k">网络类型</text>
            <text class="v">{{ latestNetworkText }}<text v-if="latestSession.carrier"> · {{ latestSession.carrier }}</text></text>
          </view>
          <view class="row row--last">
            <text class="k">采集时间</text>
            <text class="v mono">{{ fmtTime(latestSession.lastSeenAt) }}</text>
          </view>
        </block>

        <text v-if="sessionsLoaded && !latestSession && !sessionsError" class="hint">暂无该用户的登录会话记录。</text>
        <text v-if="sessionsError" class="hint sessions-error">{{ sessionsError }}</text>

        <view v-for="s in sessions" :key="s.id || s.deviceId" class="prov-row">
          <view class="prov-main">
            <text class="prov-name">{{ s.deviceId || '未记录设备' }}</text>
            <text class="prov-meta mono">{{ s.id || '—' }} · {{ s.ip || '无 IP' }}</text>
            <text class="prov-reason">{{ sessionLineText(s) }}</text>
          </view>
        </view>
      </view>

      <!-- ---------- 目录导入 ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">IMPORT</text>
            <text class="sec-title">目录导入</text>
          </view>
        </view>
        <text class="hint">按仓库内 catalog.json 路径批量导入商品；路径限制在仓库根目录内。</text>
        <mx-field v-model="importFile" label="catalog 文件路径" placeholder="如 tools/.../catalog.json" />
        <mx-field v-model="importBatch" label="批次号（可选）" placeholder="批次标记，留空自动生成" class="import-field" />
        <view class="btn-row">
          <view class="btn btn--deep btn--block" :class="{ 'btn--disabled': importLoading }" role="button" aria-label="触发目录导入" :aria-disabled="importLoading" hover-class="is-press" @tap="runImport">
            <text>{{ importLoading ? '导入中…' : '触发导入' }}</text>
          </view>
        </view>
        <view v-if="importReport" class="row row--last">
          <text class="k">导入报告</text>
          <text class="v mono">{{ reportText }}</text>
        </view>
      </view>

      <text v-if="error" class="err">{{ error }}</text>
      <text v-if="notice" class="notice">{{ notice }}</text>

      <text class="foot mono">ADMIN SURFACE · 仅内部使用</text>
    </view>
    </template>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onLoad } from '@dcloudio/uni-app';
import MxState from '../../components/mx-state/mx-state.vue';
import MxField from '../../components/mx-field/mx-field.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('管理后台', '仅内部令牌校验后可见的数据库落点与运营审计入口。');
import {
  adminApi,
  ApiError,
  readAdminToken,
  writeAdminToken,
  type AccountMergeDto,
  type AdminUserSessionDto,
  type ImportReportDto,
  type ProviderStateDto,
  type ProviderSummaryDto,
} from '../../api/client';
import { networkTypeLabel } from '../../device';

type DbStatus = Awaited<ReturnType<typeof adminApi.db>>;
type SweepResult = { ttlMinutes: number; cancelled: string[]; count: number };

const token = ref('');
const status = ref<DbStatus | null>(null);
const sweepResult = ref<SweepResult | null>(null);
const loading = ref(false);
const error = ref('');
const notice = ref('');

// 门禁：只有令牌通过服务端校验后，整组后台才渲染；否则只留锁态与令牌入口。
const unlocked = ref(false);
const gateLoading = ref(false);
const gateError = ref('');

// ===== OAuth 渠道注册表 =====
const oauthSummary = ref<ProviderSummaryDto | null>(null);
const oauthProviders = ref<ProviderStateDto[]>([]);
const oauthLoading = ref(false);

// ===== 账号合并 =====
const merges = ref<AccountMergeDto[]>([]);
const mergeCandidateCount = ref(0);
const mergesLoading = ref(false);

// ===== 登录设备与网络（后台 Cookie 会话） =====
const sessionUserId = ref('');
const sessions = ref<AdminUserSessionDto[]>([]);
const sessionsLoading = ref(false);
const sessionsLoaded = ref(false);
const sessionsError = ref('');

// ===== 目录导入 =====
const importFile = ref('');
const importBatch = ref('');
const importReport = ref<ImportReportDto | null>(null);
const importLoading = ref(false);

const PROVIDER_STATUS_TEXT: Record<ProviderStateDto['status'], string> = {
  ready: '已就绪',
  unconfigured: '缺配置',
  disabled: '已停用',
  unavailable: '不可用',
};

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

/** 导入报告：把返回对象拍平成单行键值串便于展示。 */
const reportText = computed(() => {
  const r = importReport.value;
  if (!r) return '';
  return Object.entries(r)
    .map(([k, v]) => `${k}=${typeof v === 'object' && v !== null ? JSON.stringify(v) : v}`)
    .join(' · ');
});

const currentLabel = computed(() => (status.value?.target === 'cloudbase' ? 'CLOUDBASE' : 'SERVER'));
const backupLabel = computed(() =>
  status.value?.available.cloudbase.configured ? 'READY' : 'NONE',
);
const sweepCount = computed(() => (sweepResult.value ? String(sweepResult.value.count) : '—'));

// ===== 登录设备与网络 =====
const latestSession = computed(() => sessions.value[0] ?? null);
const latestOsText = computed(() => {
  const s = latestSession.value;
  if (!s) return '—';
  return s.osVersion ? `${s.osName} ${s.osVersion}` : s.osName || '—';
});
const latestNetworkText = computed(() =>
  latestSession.value ? networkTypeLabel(latestSession.value.networkType) : '—',
);

function sessionLineText(s: AdminUserSessionDto): string {
  const parts = [networkTypeLabel(s.networkType), fmtTime(s.lastSeenAt)];
  if (s.revokedAt) parts.push('已登出');
  return parts.join(' · ');
}

async function loadUserSessions(): Promise<void> {
  if (!unlocked.value) return;
  const userId = sessionUserId.value.trim();
  if (!userId) {
    sessionsError.value = '请输入用户 ID';
    return;
  }
  sessionsLoading.value = true;
  sessionsError.value = '';
  try {
    sessions.value = await adminApi.userSessions(userId);
    sessionsLoaded.value = true;
  } catch (e) {
    sessions.value = [];
    sessionsLoaded.value = true;
    sessionsError.value = e instanceof ApiError ? `读取失败：${e.message}（${e.status}）` : '读取失败';
  } finally {
    sessionsLoading.value = false;
  }
}

function saveToken(): void {
  writeAdminToken(token.value.trim());
  notice.value = '令牌已保存在本机存储';
}

/** 令牌校验通过才解锁整组后台；失败一律保持锁态，不泄露任何后台内容。 */
async function refresh(): Promise<void> {
  const t = token.value.trim();
  if (!t) {
    gateError.value = '先填入管理令牌';
    return;
  }
  gateLoading.value = true;
  gateError.value = '';
  notice.value = '';
  try {
    status.value = await adminApi.db(t);
    unlocked.value = true;
    error.value = '';
  } catch (e) {
    status.value = null;
    unlocked.value = false;
    gateError.value = e instanceof ApiError ? `未开放：${e.message}（${e.status}）` : '未开放：令牌校验失败';
  } finally {
    gateLoading.value = false;
  }
}

/** 回到锁态并清空已读取的后台数据，避免切令牌时残留旧结果。 */
function lock(): void {
  unlocked.value = false;
  status.value = null;
  sweepResult.value = null;
  oauthSummary.value = null;
  oauthProviders.value = [];
  merges.value = [];
  mergeCandidateCount.value = 0;
  sessions.value = [];
  sessionsLoaded.value = false;
  sessionsError.value = '';
  importReport.value = null;
  gateError.value = '';
  error.value = '';
  notice.value = '';
}

async function switchTo(target: 'cloudbase' | 'server'): Promise<void> {
  if (!unlocked.value || loading.value) return;
  const label = target === 'cloudbase' ? '云 PG（备援）' : '服务器 PG（权威）';
  uni.showModal({
    title: '切换数据库落点',
    content: `确定切到 ${label}？切换前会先建连并 ping 验证，失败则保持旧库。`,
    success: async (res) => {
      if (!res.confirm) return;
      loading.value = true;
      error.value = '';
      notice.value = '';
      try {
        const result = await adminApi.switchDb(token.value.trim(), target);
        status.value = result;
        notice.value = `已切到 ${result.target}（${result.host}）`;
      } catch (e) {
        error.value = e instanceof ApiError ? `切换失败：${e.message}` : '切换失败';
      } finally {
        loading.value = false;
      }
    },
  });
}

async function sweep(): Promise<void> {
  if (!unlocked.value || loading.value) return;
  uni.showModal({
    title: '超时订单扫描',
    content: '确定立刻扫描并取消超时未支付订单？该操作会归还库存，取消后不可撤销。',
    success: async (res) => {
      if (!res.confirm) return;
      loading.value = true;
      error.value = '';
      notice.value = '';
      try {
        sweepResult.value = await adminApi.sweepOrders(token.value.trim());
        notice.value = `扫描完成：取消 ${sweepResult.value.count} 单`;
      } catch (e) {
        error.value = e instanceof ApiError ? `扫描失败：${e.message}` : '扫描失败';
      } finally {
        loading.value = false;
      }
    },
  });
}

// ===== OAuth 渠道注册表 =====
async function loadOauth(): Promise<void> {
  if (!unlocked.value) return;
  oauthLoading.value = true;
  error.value = '';
  notice.value = '';
  try {
    const data = await adminApi.oauthProviders(token.value.trim());
    oauthSummary.value = data.summary;
    oauthProviders.value = data.providers;
  } catch (e) {
    error.value = e instanceof ApiError ? `渠道读取失败：${e.message}` : '渠道读取失败';
  } finally {
    oauthLoading.value = false;
  }
}

async function toggleProvider(p: ProviderStateDto): Promise<void> {
  if (!unlocked.value) return;
  uni.showModal({
    title: p.enabled ? '停用渠道' : '启用渠道',
    content: `确定${p.enabled ? '停用' : '启用'} ${p.name}（${p.key}）？`,
    success: async (res) => {
      if (!res.confirm) return;
      try {
        const next = await adminApi.toggleOAuthProvider(token.value.trim(), p.key, !p.enabled);
        const idx = oauthProviders.value.findIndex((x) => x.key === p.key);
        if (idx >= 0) oauthProviders.value[idx] = next;
        notice.value = `${next.name} 已${next.enabled ? '启用' : '停用'}`;
      } catch (e) {
        error.value = e instanceof ApiError ? e.message : '渠道切换失败';
      }
    },
  });
}

// ===== 账号合并 =====
async function loadMerges(): Promise<void> {
  if (!unlocked.value) return;
  mergesLoading.value = true;
  error.value = '';
  notice.value = '';
  try {
    const [cand, list] = await Promise.all([
      adminApi.mergesCandidates(token.value.trim()),
      adminApi.merges(token.value.trim()),
    ]);
    mergeCandidateCount.value = cand.count;
    merges.value = list;
  } catch (e) {
    error.value = e instanceof ApiError ? `合并记录读取失败：${e.message}` : '合并记录读取失败';
  } finally {
    mergesLoading.value = false;
  }
}

async function rollbackMerge(m: AccountMergeDto): Promise<void> {
  if (!unlocked.value) return;
  uni.showModal({
    title: '回滚合并',
    content: `回滚合并记录 ${m.id}？按合并前快照还原，刷新令牌无法复活。`,
    success: async (res) => {
      if (!res.confirm) return;
      try {
        await adminApi.rollbackMerge(token.value.trim(), m.id);
        notice.value = '回滚完成';
        await loadMerges();
      } catch (e) {
        error.value = e instanceof ApiError ? e.message : '回滚失败';
      }
    },
  });
}

// ===== 目录导入 =====
async function runImport(): Promise<void> {
  if (importLoading.value || !unlocked.value) return;
  const file = importFile.value.trim();
  if (!file) {
    error.value = '请填写仓库内 catalog.json 文件路径';
    return;
  }
  uni.showModal({
    title: '目录导入',
    content: `按 ${file} 导入目录商品？大批量写入请确认已备份。`,
    success: async (res) => {
      if (!res.confirm) return;
      importLoading.value = true;
      error.value = '';
      notice.value = '';
      try {
        importReport.value = await adminApi.mallImport(token.value.trim(), {
          file,
          ...(importBatch.value.trim() ? { batch: importBatch.value.trim() } : {}),
        });
        notice.value = '目录导入完成';
      } catch (e) {
        error.value = e instanceof ApiError ? `导入失败：${e.message}` : '导入失败';
      } finally {
        importLoading.value = false;
      }
    },
  });
}

onLoad(() => {
  token.value = readAdminToken();
  if (token.value) void refresh();
});
</script>

<style scoped lang="scss">
.page {
  box-sizing: border-box;
  overflow-x: hidden;
  min-height: 100vh;
  background: $paper;
  padding: 0 $page-x calc($sp-8 + var(--mx-safe-bottom));
}

/* ---------- 深场页头：用深场令牌，不在页面里写裸色值 ---------- */
.head {
  box-sizing: border-box;
  padding: $sp-5 0 $sp-4;
  background:
    radial-gradient(120% 90% at 88% -14%, $brand-wash-strong, transparent 58%),
    linear-gradient(158deg, $deep 0%, $deep-2 62%, $deep-3 120%);
  border-bottom: 1rpx solid $on-deep-line;
}

.head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.head-text {
  flex: 1;
  min-width: 0;
}

.head-eyebrow {
  display: block;
  font-size: $fs-micro;
  letter-spacing: $ls-label;
  text-transform: uppercase;
  color: $on-deep-2;
}

.head-title {
  display: block;
  margin-top: 10rpx;
  font-family: $font-display;
  font-size: $fs-h3;
  font-weight: 800;
  line-height: $lh-tight;
  letter-spacing: $ls-tight;
  color: $on-deep;
}

.head-sub {
  display: block;
  word-break: normal;
  overflow-wrap: anywhere;
  margin-top: 10rpx;
  font-size: $fs-meta;
  line-height: $lh-body;
  color: $on-deep-2;
}

/* 状态 chip：本页唯一使用 $r-pill 的控件 */
.head-chip {
  flex-shrink: 0;
  margin-left: $sp-3;
  padding: 8rpx 18rpx;
  border: 1rpx solid $on-deep-line;
  border-radius: $r-pill;
  background: $on-deep-soft;
}

.head-chip--off .head-chip-text {
  color: $amber-on-deep;
}

.head-chip-text {
  font-size: $fs-micro;
  letter-spacing: 1.5rpx;
  color: $on-deep-2;
}

.body {
  padding-top: $sp-4;
}

/* ---------- 数字档案：2×2 卡片，同一套白卡与阴影 ---------- */
.metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.metric {
  width: calc(50% - 8rpx);
  box-sizing: border-box;
  padding: $sp-3;
  background: $shell;
  border-radius: $r-sm;
  box-shadow: $shadow-card;
}

.metric-k {
  display: block;
  font-size: $fs-micro;
  letter-spacing: $ls-label;
  text-transform: uppercase;
  color: $ink-3;
}

.metric-v {
  display: block;
  margin-top: 12rpx;
  font-size: $fs-h3;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0;
  color: $ink;
  word-break: break-word;
}

.metric-v--warn {
  color: $amber;
}

/* ---------- 分节：发丝线分隔，不描卡片 ---------- */
.section {
  margin-top: $sp-6;
  padding-top: $sp-4;
  border-top: 1rpx solid $paper-2;
}

.sec-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: $sp-3;
}

.sec-head-l {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.sec-title {
  margin-top: 10rpx;
  font-family: $font-display;
  font-size: $fs-h2;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: $ls-tight;
  color: $ink;
}

.field {
  margin-top: $sp-2;
}

.import-field {
  margin-top: $sp-3;
}

.btn-row {
  display: flex;
  gap: $sp-2;
  margin-top: $sp-3;
}

.btn-row .btn {
  flex: 1 1 0;
  min-width: 0;
}

.btn {
  height: auto;
  min-height: 84rpx;
  padding: 14rpx 16rpx;
  line-height: 1.35;
  border-radius: $r-control;
  font-weight: 600;
}

.hint {
  display: block;
  margin-top: $sp-3;
  font-size: $fs-meta;
  line-height: $lh-body;
  color: $ink-3;
}

/* 门禁锁态：令牌输入 + 两个动作，服务端未开放时只有这一组可见 */
.gate-form {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: stretch;
  text-align: left;
}

.gate-actions {
  display: flex;
  gap: $sp-2;
  margin-top: $sp-3;
}

.gate-btn {
  flex: 1 1 0;
  min-width: 0;
  min-height: 80rpx;
}

.unlock-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: $sp-3;
  margin-top: $sp-4;
  padding-top: $sp-3;
  border-top: 1rpx solid $paper-2;
}

.unlock-hint {
  flex: 1;
  min-width: 0;
  margin-top: 0;
}

.session-input {
  flex: 1;
  min-width: 0;
}

.sessions-error {
  color: $signal;
}

/* ---------- 档案行 ---------- */
.row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  min-height: 88rpx;
  box-sizing: border-box;
  padding: 22rpx 0;
  border-bottom: 1rpx solid $paper-2;
}

.row--last {
  border-bottom: none;
  padding-bottom: 0;
}

/* 长连接串单独占一行，避免在窄屏右侧被折成「…:」+「5432」两截 */
.row--stack {
  display: block;
}

.row--stack .k {
  width: auto;
  margin-right: 0;
}

.v--wrap {
  display: block;
  margin-top: 6rpx;
  text-align: left;
  overflow-wrap: anywhere;
}

.k {
  flex-shrink: 0;
  width: 168rpx;
  margin-right: $sp-3;
  font-size: $fs-micro;
  line-height: 1.55;
  color: $ink-3;
}

.v {
  flex: 1;
  min-width: 0;
  font-size: $fs-meta;
  line-height: 1.55;
  color: $ink;
  text-align: right;
  word-break: break-all;
}

.warn {
  color: $amber;
}

/* ---------- 渠道 / 合并记录行 ---------- */
.prov-row {
  display: flex;
  align-items: center;
  gap: $sp-3;
  min-height: 96rpx;
  box-sizing: border-box;
  padding: 22rpx 0;
  border-bottom: 1rpx solid $paper-2;
}

.prov-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6rpx;
}

.prov-name {
  font-size: $fs-meta;
  font-weight: 700;
  color: $ink;
}

.prov-meta {
  font-size: $fs-micro;
  color: $ink-3;
}

.prov-reason {
  font-size: $fs-micro;
  line-height: 1.5;
  color: $amber;
  word-break: break-all;
}

.prov-toggle {
  flex-shrink: 0;
  min-height: 64rpx;
  padding: 0 24rpx;
  border: none;
  border-radius: $r-control;
  background: $paper-2;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: normal;
}

.prov-toggle--on {
  background: $solid;
}

.prov-toggle-text {
  font-size: $fs-micro;
  color: $ink;
}

.prov-toggle--on .prov-toggle-text {
  color: $on-solid;
}

.sweep-row {
  margin-top: $sp-3;
}

.err {
  display: block;
  margin-top: $sp-4;
  font-size: $fs-meta;
  color: $signal;
}

.notice {
  display: block;
  margin-top: $sp-3;
  font-size: $fs-meta;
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

@media (min-width: 768px) {
  .page {
    max-width: 750px;
    margin-left: auto;
    margin-right: auto;
  }
}
</style>
