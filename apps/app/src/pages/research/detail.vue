<template>
  <view class="halo">
    <mx-bar title="研究报告" />

    <mx-state
      v-if="metaLoading"
      variant="loading"
      title="正在确认研究能力"
      text="读取服务端能力开关后再加载报告。"
    />

    <mx-state
      v-else-if="!aiLive"
      variant="empty"
      title="研究助手未开通"
      text="AI 服务未在当前环境开通；配置 AI_PROVIDER / AI_API_KEY 后再使用深度研究。"
    />

    <mx-state
      v-else-if="taskLoading"
      variant="loading"
      title="正在读取研究报告"
      text="加载任务章节与进度。"
    />

    <mx-state
      v-else-if="loadError"
      variant="error"
      title="研究报告没打开"
      text="网络可能不可用，请重试；记录仍在列表里。"
      action-text="重新加载"
      @action="reloadTask"
    >
      <view class="btn btn--ghost empty-btn" role="button" aria-label="返回研究记录" hover-class="is-press" @tap="backToList">返回研究记录</view>
    </mx-state>

    <mx-state
      v-else-if="!task"
      variant="empty"
      title="未找到该研究"
      text="记录可能已失效，返回重新发起一次研究。"
      action-text="返回研究记录"
      @action="backToList"
    />

    <view v-else class="rs">
      <!-- ---------- 问题重述 ---------- -->
      <view class="rs-head">
        <view class="rs-head-top">
          <text class="eyebrow">RESEARCH BRIEF</text>
          <text
            class="rs-state mono"
            :class="{ 'rs-state--done': task.status === 'done' }"
          >{{ task.status === 'done' ? '已完成' : '研究中' }}</text>
        </view>
        <text class="rs-query">{{ task.query }}</text>
        <view class="rs-meta">
          <text class="micro">{{ relativeTime(task.createdAt) }}</text>
          <text class="rs-meta-sep">·</text>
          <text class="micro">{{ task.status === 'done' ? `耗时 ${task.durationSec}s` : '多轮搜索进行中' }}</text>
          <text class="rs-meta-sep">·</text>
          <text class="micro">来源占位（模拟）</text>
        </view>

        <!-- 演示模块显式标注：报告与来源均为本地模拟，避免被误认为真实检索结果 -->
        <view class="rs-demo">
          <text class="rs-demo-badge">功能演示</text>
          <text class="rs-demo-text">报告章节与来源均为本地模拟占位，后端 /ai/research 尚未上线，不代表真实检索结果。</text>
        </view>
      </view>

      <!-- ---------- 进度时间线 ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">PROGRESS</text>
            <text class="sec-title">研究进度</text>
          </view>
          <text class="sec-count mono">{{ Math.min(stepIndex, steps.length) }}/{{ steps.length }}</text>
        </view>
        <view class="rule" />

        <view class="timeline">
          <view
            v-for="(step, i) in stepsView"
            :key="step.id"
            class="tl-row"
            :class="{ 'tl-row--active': step.status === 'active' }"
          >
            <view class="tl-rail">
              <view
                class="tl-dot"
                :class="{
                  'tl-dot--done': step.status === 'done',
                  'tl-dot--active': step.status === 'active',
                  'tl-dot--pending': step.status === 'pending',
                }"
              >
                <text v-if="step.status === 'done'" class="tl-check mono">✓</text>
              </view>
              <view v-if="i < steps.length - 1" class="tl-line" :class="{ 'tl-line--done': step.status === 'done' }" />
            </view>
            <view class="tl-main">
              <text class="tl-label">{{ step.label }}</text>
              <text class="tl-detail">{{ step.detail }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- ---------- 报告 ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">REPORT</text>
            <text class="sec-title">研究报告</text>
          </view>
          <text class="sec-count mono">{{ visibleSections.length }}/{{ sections.length }}</text>
        </view>
        <view class="rule" />

        <view v-if="visibleSections.length === 0 && task.status !== 'done'" class="rs-report-skeleton">
          <view v-for="i in 3" :key="i" class="rs-skel-block">
            <view class="mx-skeleton rs-skel-bar" />
            <view class="mx-skeleton rs-skel-line" />
            <view class="mx-skeleton rs-skel-line" />
            <view class="mx-skeleton rs-skel-line rs-skel-line--short" />
          </view>
        </view>

        <view v-else class="report">
          <view
            v-for="(section, si) in visibleSections"
            :key="section.id"
            class="report-sec"
          >
            <view class="report-head">
              <text class="report-no mono">{{ String(si + 1).padStart(2, '0') }}</text>
              <text class="report-h" :class="section.level === 3 ? 'report-h--sub' : ''">{{ section.heading }}</text>
            </view>
            <text
              v-for="(p, pi) in section.paragraphs"
              :key="pi"
              class="report-p"
            >{{ p }}</text>
            <view v-if="section.bullets && section.bullets.length" class="report-bullets">
              <view v-for="(b, bi) in section.bullets" :key="bi" class="report-bullet">
                <text class="report-bullet-mark mono">—</text>
                <text class="report-bullet-text">{{ b }}</text>
              </view>
            </view>
          </view>

          <view v-if="task.status !== 'done' && visibleSections.length < sections.length" class="rs-skel-block">
            <view class="mx-skeleton rs-skel-bar" />
            <view class="mx-skeleton rs-skel-line" />
            <view class="mx-skeleton rs-skel-line rs-skel-line--short" />
          </view>
        </view>
      </view>

      <!-- ---------- 来源占位：未接入真实检索前不展示来源可信度 ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">SOURCES</text>
            <text class="sec-title">来源占位</text>
          </view>
          <text class="sec-count mono">SIMULATED</text>
        </view>
        <view class="rule" />

        <mx-state
          variant="empty"
          mark="∅"
          title="来源仅为模拟占位"
          text="报告章节与来源均为本地模拟生成；接入真实 /ai/research 前不展示检索来源、域名与可信度，也不提供可点击的引用链接。"
        />
      </view>

      <view class="footer">
        <view class="foot-rule" />
        <text class="foot-line mono">MIXMAPP · DEEP RESEARCH</text>
      </view>
    </view>

    <!-- ---------- 底部操作坞：统一走共享动作栏 ---------- -->
    <mx-action-bar
      v-if="task"
      :primary-text="task.status === 'done' ? '重新研究' : '返回记录'"
      :secondary-text="task.status === 'done' ? '复制报告' : ''"
      @primary="task.status === 'done' ? reResearch() : backToList()"
      @secondary="copyReport"
    />
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { onLoad, onUnload } from '@dcloudio/uni-app';
import { ROUTES } from '../../routes';
import { goTo } from '../../navigation';
import MxBar from '../../components/mx-bar/mx-bar.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxActionBar from '../../components/mx-action-bar/mx-action-bar.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('研究报告', '研究任务进度、章节与来源占位说明。');
import { applyMetaThirdParty, metaApi, providerLive } from '../../api/client';
import { researchApi, researchRelativeTime, type ResearchTask } from '../../api/research';

const aiLive = ref(providerLive('ai'));
const metaLoading = ref(true);
const task = ref<ResearchTask | null>(null);
const taskLoading = ref(false);
const loadError = ref(false);
const taskId = ref('');
const stepIndex = ref(0);
const durationSec = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

const steps = computed(() => task.value?.steps ?? []);
const sections = computed(() => task.value?.sections ?? []);

function relativeTime(iso: string): string {
  return researchRelativeTime(iso);
}

const stepsView = computed(() =>
  steps.value.map((step, i) => ({
    ...step,
    status: (i < stepIndex.value ? 'done' : i === stepIndex.value ? 'active' : 'pending') as
      | 'pending'
      | 'active'
      | 'done',
  })),
);

const revealedSections = computed(() => {
  const len = sections.value.length;
  if (task.value?.status === 'done') return len;
  if (!len) return 0;
  const ratio = stepIndex.value / Math.max(1, steps.value.length);
  return Math.max(task.value?.stepIndex ?? 0, Math.ceil(ratio * len));
});

const visibleSections = computed(() => sections.value.slice(0, revealedSections.value));

function stopTimer(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function finish(): void {
  stopTimer();
  if (!task.value) return;
  task.value = { ...task.value, status: 'done', stepIndex: steps.value.length, durationSec: durationSec.value || 120 };
  uni.showToast({ title: '研究完成', icon: 'success' });
}

/** 本地模拟器：从当前 stepIndex 推进到完成，期间报告章节逐步 reveal。 */
function runSimulator(): void {
  if (!task.value) return;
  if (stepIndex.value >= steps.value.length) {
    finish();
    return;
  }
  timer = setInterval(() => {
    if (stepIndex.value >= steps.value.length) {
      finish();
      return;
    }
    stepIndex.value += 1;
    durationSec.value += 1;
  }, 1100);
}

async function loadMeta(): Promise<void> {
  try {
    const meta = await metaApi.get();
    applyMetaThirdParty(meta);
    aiLive.value = providerLive('ai');
  } catch {
    aiLive.value = false;
  } finally {
    metaLoading.value = false;
  }
}

async function loadTask(id: string): Promise<void> {
  if (!aiLive.value) return;
  loadError.value = false;
  taskLoading.value = true;
  try {
    const t = await researchApi.getResearch(id);
    if (!t) {
      task.value = null;
      return;
    }
    task.value = t;
    stepIndex.value = t.stepIndex;
    durationSec.value = t.durationSec;
    if (t.status !== 'done' && t.stepIndex < t.steps.length) {
      runSimulator();
    } else {
      stepIndex.value = t.steps.length;
      task.value = { ...t, status: 'done', stepIndex: t.steps.length };
    }
  } catch {
    task.value = null;
    loadError.value = true;
  } finally {
    taskLoading.value = false;
  }
}

function reloadTask(): void {
  if (taskId.value) void loadTask(taskId.value);
  else backToList();
}

function reportPlainText(): string {
  const t = task.value;
  if (!t) return '';
  const lines: string[] = [
    `# 深度研究：${t.query}`,
    '（功能演示：以下章节为本地模拟生成，后端 /ai/research 尚未上线，不代表真实检索结果。）',
    '',
  ];
  for (const s of t.sections) {
    lines.push(`${s.level === 2 ? '## ' : '### '}${s.heading}`);
    for (const p of s.paragraphs) lines.push(p);
    for (const b of s.bullets ?? []) lines.push(`- ${b}`);
    lines.push('');
  }
  lines.push('## 来源占位', '来源仅为模拟占位，接入真实检索服务前不展示引用链接与可信度。');
  return lines.join('\n');
}

function copyReport(): void {
  const text = reportPlainText();
  if (!text) return;
  uni.setClipboardData({
    data: text,
    success: () => uni.showToast({ title: '报告已复制', icon: 'none' }),
    fail: () => uni.showToast({ title: '复制失败', icon: 'none' }),
  });
}

async function reResearch(): Promise<void> {
  if (!task.value) return;
  const next = await researchApi.createResearch(task.value.query);
  uni.redirectTo({ url: `${ROUTES.researchDetail}?id=${encodeURIComponent(next.id)}` });
}

function backToList(): void {
  goTo(ROUTES.research);
}

onLoad((options?: Record<string, any>) => {
  void (async () => {
    const id = (options as { id?: string })?.id ?? '';
    taskId.value = id;
    await loadMeta();
    if (id) void loadTask(id);
    else task.value = null;
  })();
});

onUnload(() => stopTimer());
</script>

<style scoped lang="scss">
.halo {
  min-height: 100vh;
  background: $paper;
}

.rs {
  padding: 0 0 calc(220rpx + var(--mx-safe-bottom));
}

/* ---------- 问题重述 ---------- */
/* 与列表页的条目卡同一套：白卡 + 编号式 eyebrow + 状态 chip，
 * 详情不再另起一套深色通栏，读起来是同一条记录的展开。 */
.rs-head {
  margin: $sp-3;
  padding: $sp-4;
  background: $shell;
  border-radius: $r-card;
  box-shadow: $shadow-card;
}

.rs-head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rs-state {
  padding: 4rpx 14rpx;
  border-radius: $r-control;
  background: $amber-soft;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $amber;
}

.rs-state--done {
  background: $brand-soft;
  color: $brand-deep;
}

.rs-query {
  display: block;
  margin-top: $sp-3;
  font-family: $font-display;
  font-size: $fs-h2;
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: $ls-tight;
  color: $ink;
}

.rs-meta {
  display: flex;
  align-items: center;
  margin-top: $sp-3;
}

.rs-meta-sep {
  margin: 0 12rpx;
  color: $ink-4;
}

/* 演示模块标注：与列表页同一口径 */
.rs-demo {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  margin-top: $sp-2;
}

.rs-demo-badge {
  margin-right: $sp-2;
  padding: 2rpx 12rpx;
  border-radius: $r-pill;
  background: $brand-soft;
  color: $brand-deep;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
}

.rs-demo-text {
  font-size: $fs-micro;
  color: $ink-4;
}

/* ---------- 区块通用 ---------- */
.section {
  margin-top: $sp-6;
  padding: 0 $sp-3;
}

.sec-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: $sp-2;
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

.sec-count {
  flex-shrink: 0;
  margin-left: $sp-3;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $acc-2;
}

/* ---------- 时间线 ---------- */
.timeline {
  margin-top: $sp-3;
}

.tl-row {
  display: flex;
  align-items: stretch;
}

.tl-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 44rpx;
  flex-shrink: 0;
  margin-right: $sp-3;
}

.tl-dot {
  width: 40rpx;
  height: 40rpx;
  flex-shrink: 0;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1rpx solid $paper-3;
  background: $shell;
}

.tl-dot--done {
  background: $brand;
  border-color: transparent;
}

.tl-dot--active {
  background: $amber;
  border-color: transparent;
  animation: pulse 1.4s ease-in-out infinite;
}

.tl-dot--pending {
  background: $paper-2;
}

.tl-check {
  font-size: $fs-micro;
  line-height: 1;
  color: $on-solid;
}

.tl-line {
  width: 1rpx;
  flex: 1;
  margin: 4rpx 0;
  background: $paper-3;
}

.tl-line--done {
  background: $brand;
}

.tl-main {
  flex: 1;
  min-width: 0;
  padding: 4rpx 0 $sp-4;
}

.tl-label {
  display: block;
  font-size: $fs-body;
  font-weight: 600;
  line-height: 1.4;
  color: $ink;
}

.tl-row--active .tl-label {
  color: $amber;
}

.tl-detail {
  display: block;
  margin-top: 4rpx;
  font-size: $fs-micro;
  line-height: 1.5;
  color: $ink-3;
}

/* ---------- 报告 ---------- */
.report {
  margin-top: $sp-3;
}

.report-sec {
  margin-bottom: $sp-6;
}

.report-head {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
}

.report-no {
  flex-shrink: 0;
  margin-top: 4rpx;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $ink-4;
}

.report-h {
  flex: 1;
  min-width: 0;
  display: block;
  font-family: $font-display;
  font-size: $fs-h3;
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: $ls-tight;
  color: $ink;
}

.report-h--sub {
  margin-top: 0;
  font-size: $fs-body;
}

.report-p {
  display: block;
  margin-top: $sp-2;
  font-size: $fs-meta;
  line-height: $lh-body;
  color: $ink-2;
}

.report-bullets {
  margin-top: $sp-2;
}

.report-bullet {
  display: flex;
  align-items: flex-start;
  margin-top: 12rpx;
}

.report-bullet-mark {
  flex-shrink: 0;
  margin-right: 14rpx;
  font-size: $fs-meta;
  color: $brand-deep;
}

.report-bullet-text {
  flex: 1;
  min-width: 0;
  font-size: $fs-meta;
  line-height: $lh-body;
  color: $ink-2;
}

/* ---------- 骨架 ---------- */
.rs-report-skeleton,
.rs-skel-block {
  margin-top: $sp-3;
}

.rs-skel-block:not(:last-child) {
  margin-bottom: $sp-5;
}

.rs-skel-bar {
  height: 34rpx;
  width: 50%;
  border-radius: $r-xs;
  margin-bottom: $sp-3;
}

.rs-skel-line {
  height: 24rpx;
  width: 100%;
  margin-top: 14rpx;
  border-radius: $r-xs;
}

.rs-skel-line--short {
  width: 62%;
}

/* ---------- 空态（mx-state 插槽内的次级按钮） ---------- */
.empty-btn {
  margin-top: $sp-1;
  min-width: 240rpx;
}

/* ---------- 页脚 ---------- */
.footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: $sp-8;
}

.foot-rule {
  width: 64rpx;
  height: 1rpx;
  margin-bottom: 26rpx;
  background: $paper-3;
}

.foot-line {
  font-size: $fs-micro;
  letter-spacing: 2rpx;
  color: $ink-4;
}

@media (min-width: 768px) {
  .rs {
    max-width: 750px;
    margin-left: auto;
    margin-right: auto;
    box-sizing: border-box;
  }
}
</style>
