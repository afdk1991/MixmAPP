<template>
  <view class="halo mx-ime-pad">
    <mx-bar title="研究助手" />

    <mx-state
      v-if="metaLoading"
      variant="loading"
      title="正在确认研究能力"
      text="读取服务端能力开关后决定是否展示研究入口。"
    />

    <mx-state
      v-else-if="!aiLive"
      variant="empty"
      title="研究助手未开通"
      text="AI 服务未在当前环境开通；配置 AI_PROVIDER / AI_API_KEY 后再使用深度研究。"
    />

    <mx-pull-refresh
      v-else
      :refreshing="shellRefreshing"
      :scroll-top="pageScrollTop"
      @refresh="onShellRefresh"
    >
    <view class="rs">
      <!-- ---------- 提问区 ---------- -->
      <view class="rs-hero">
        <text class="eyebrow">DEEP RESEARCH</text>
        <text class="rs-lede">提出问题，AI 多轮搜索与综合，生成带引用来源的结构化研究报告。</text>

        <!-- 演示模块显式标注：后端 /ai/research 未上线前，报告由本地工厂生成，避免被当成真实数据 -->
        <view class="rs-demo">
          <text class="rs-demo-badge">功能演示</text>
          <text class="rs-demo-text">报告由本地模拟生成，仅供功能演示；后端 /ai/research 尚未上线，不代表真实检索结果。</text>
        </view>

        <view class="rs-qcard sheet sheet--pad">
          <textarea
            v-model="query"
            class="rs-textarea"
            :class="{ 'rs-textarea--filled': query.length }"
            placeholder="例如：高强度紧固件的材料选型与防松设计要点"
            placeholder-class="field-ph"
            maxlength="200"
            :disabled="starting"
            aria-label="深度研究的问题"
            @confirm="startResearch"
          />
          <view class="rs-qfoot">
            <text class="rs-count mono">{{ query.length }}/200</text>
            <view
              class="btn btn--primary rs-start"
              :class="{ 'btn--disabled': starting || !query.trim() }"
              role="button"
              aria-label="开始深度研究"
              :aria-disabled="starting || !query.trim()"
              hover-class="is-press"
              @tap="startResearch"
            >
              <text class="rs-start-text">{{ starting ? '研究中…' : '开始研究' }}</text>
            </view>
          </view>
        </view>

        <view class="rs-samples">
          <view class="rs-samples-grid">
            <view
              v-for="(sample, i) in samples"
              :key="i"
              class="tag rs-sample"
              role="button"
              :aria-label="`填入示例问题：${sample}`"
              hover-class="is-press"
              @tap="useSample(sample)"
            >
              <text class="rs-sample-text">{{ sample }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- ---------- 历史研究 ---------- -->
      <view class="section">
        <view class="sec-head">
          <view class="sec-head-l">
            <text class="eyebrow">HISTORY</text>
            <text class="sec-title">研究记录</text>
          </view>
          <text class="sec-count mono">共 {{ history.length }} 条</text>
        </view>
        <view class="rule" />

        <mx-skeleton-list v-if="loading" type="row" :count="2" />

        <mx-state
          v-else-if="error"
          variant="error"
          title="研究记录没打开"
          :text="error"
          action-text="重新加载"
          @action="loadHistory"
        />

        <mx-state
          v-else-if="history.length === 0"
          variant="empty"
          mark="∅"
          title="还没有研究记录"
          text="在上方输入一个问题，开始你的第一次深度研究。"
        />

        <view v-else class="index-list">
          <view
            v-for="(task, ti) in visibleItems"
            :key="task.id"
            class="rs-hist-row"
            role="button"
            :aria-label="task.query"
            hover-class="is-press"
            @tap="openTask(task)"
          >
            <text class="rs-hist-no mono">{{ String(ti + 1).padStart(2, '0') }}</text>
            <view class="rs-hist-main">
              <text class="rs-hist-title">{{ task.query }}</text>
              <view class="rs-hist-meta">
                <text class="rs-hist-tag mono" :class="{ 'rs-hist-tag--done': task.status === 'done' }">
                  {{ task.status === 'done' ? '已完成' : '研究中' }}
                </text>
                <text class="micro">{{ relativeTime(task.createdAt) }}</text>
                <text class="rs-hist-sep">·</text>
                <text class="micro">{{ task.status === 'done' ? '来源占位（模拟）' : '多轮搜索中' }}</text>
              </view>
            </view>
            <text class="index-arrow mono">→</text>
          </view>
          <view v-if="!noMore" class="hist-foot">
            <view class="btn btn--ghost btn--sm" role="button" aria-label="加载更多研究记录" hover-class="is-press" @tap="loadMoreHistory">
              <text>加载更多</text>
            </view>
          </view>
          <text v-else class="hist-foot-note micro mono">已展示全部 {{ history.length }} 条记录</text>
        </view>
      </view>

      <view class="footer">
        <view class="foot-rule" />
        <text class="foot-line mono">MIXMAPP · DEEP RESEARCH</text>
      </view>
    </view>
    </mx-pull-refresh>
  </view>
</template>

<script setup lang="ts">
import { onLoad, onPageScroll, onReachBottom } from '@dcloudio/uni-app';
import { computed, ref } from 'vue';
import { ROUTES } from '../../routes';
import { goTo } from '../../navigation';
import MxBar from '../../components/mx-bar/mx-bar.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import MxPullRefresh from '../../components/mx-pull-refresh/mx-pull-refresh.vue';
import MxSkeletonList from '../../components/mx-skeleton-list/mx-skeleton-list.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('研究助手', '本地演示的深度研究记录；AI 未开通时不展示研究入口。');
import { applyMetaThirdParty, metaApi, providerLive } from '../../api/client';
import { researchApi, researchRelativeTime, type ResearchTask } from '../../api/research';

const samples = [
  '高强度紧固件的材料选型与防松设计要点',
  '中国工业紧固件出口市场格局 2026',
  'M12 内六角螺栓的扭矩与预紧力计算',
  '不锈钢 304 与 316 的耐蚀性差异',
];

const aiLive = ref(providerLive('ai'));
const metaLoading = ref(true);
const query = ref('');
const history = ref<ResearchTask[]>([]);
const loading = ref(false);
const error = ref('');
const starting = ref(false);

/** 历史记录按页渲染，避免长列表一次铺开；取数口径仍沿用本地研究工厂。 */
const PAGE_SIZE = 20;
const visibleCount = ref(PAGE_SIZE);
const visibleItems = computed(() => history.value.slice(0, visibleCount.value));
const noMore = computed(() => visibleCount.value >= history.value.length);

function resetHistoryPage(): void {
  visibleCount.value = PAGE_SIZE;
}

function loadMoreHistory(): void {
  if (noMore.value) return;
  visibleCount.value = Math.min(visibleCount.value + PAGE_SIZE, history.value.length);
}

onReachBottom(() => loadMoreHistory());

function relativeTime(iso: string): string {
  return researchRelativeTime(iso);
}

async function loadMeta(): Promise<void> {
  try {
    const meta = await metaApi.get();
    applyMetaThirdParty(meta);
    aiLive.value = providerLive('ai');
  } catch {
    // 元信息未读到时保持保守关闭，不把未开通能力展示成可研究。
    aiLive.value = false;
  } finally {
    metaLoading.value = false;
  }
}

async function loadHistory(): Promise<void> {
  if (!aiLive.value) return;
  loading.value = true;
  error.value = '';
  try {
    const list = await researchApi.listResearch();
    // 进行中置顶，已完成按时间倒序
    history.value = [...list].sort((a, b) => {
      const aRank = a.status === 'done' ? 1 : 0;
      const bRank = b.status === 'done' ? 1 : 0;
      if (aRank !== bRank) return aRank - bRank;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    resetHistoryPage();
  } catch (e) {
    history.value = [];
    const message = e instanceof Error ? e.message : '研究记录加载失败';
    if (message.includes('登录') || message.includes('未授权')) {
      uni.navigateTo({ url: ROUTES.login });
      return;
    }
    error.value = message;
  } finally {
    loading.value = false;
  }
}

function useSample(text: string): void {
  query.value = text;
}

async function startResearch(): Promise<void> {
  const q = query.value.trim();
  if (!aiLive.value || !q || starting.value) return;
  starting.value = true;
  try {
    const task = await researchApi.createResearch(q);
    goTo(`${ROUTES.researchDetail}?id=${encodeURIComponent(task.id)}`);
  } catch {
    uni.showToast({ title: '发起研究失败，请重试', icon: 'none' });
    starting.value = false;
  }
}

function openTask(task: ResearchTask): void {
  goTo(`${ROUTES.researchDetail}?id=${encodeURIComponent(task.id)}`);
}

onLoad(() => {
  void (async () => {
    await loadMeta();
    await loadHistory();
  })();
});

/** 页面滚动距离：交给壳层下拉刷新判断是否在顶部（跨端不取 document） */
const pageScrollTop = ref(0);
onPageScroll(({ scrollTop }) => {
  pageScrollTop.value = scrollTop;
});

/** 壳层下拉刷新状态：手势回调后真实重取记录，落定后复位收起指示环 */
const shellRefreshing = ref(false);

function onShellRefresh(): void {
  if (shellRefreshing.value) return;
  shellRefreshing.value = true;
  void loadHistory().finally(() => {
    shellRefreshing.value = false;
  });
}
</script>

<style scoped lang="scss">
.halo {
  min-height: 100vh;
  background: $paper;
}

.rs {
  padding-bottom: calc(120rpx + var(--mx-safe-bottom) + var(--mx-ime-bottom));
}

/* ---------- 提问区 ---------- */
/* 页名已上移到 mx-bar，这里只留 eyebrow + 一行说明的紧凑 meta strip */
.rs-hero {
  padding: $sp-4 $sp-4 $sp-4;
  background:
    radial-gradient(80% 120% at 94% 0%, $brand-wash, transparent 56%),
    $paper;
}

.rs-lede {
  display: block;
  margin-top: 8rpx;
  padding-right: $sp-4;
  font-size: $fs-meta;
  line-height: $lh-body;
  color: $ink-3;
}

/* 演示模块标注：中性提示，不抢主视觉 */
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

.rs-qcard {
  margin-top: $sp-4;
}

.rs-textarea {
  width: 100%;
  height: 200rpx;
  box-sizing: border-box;
  padding: $sp-3;
  background: $paper-2;
  border: 1rpx solid $paper-3;
  border-radius: $r-control;
  font-size: $fs-body;
  line-height: $lh-body;
  color: $ink;
}

.rs-textarea--filled {
  background: $shell;
}

.rs-qfoot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: $sp-3;
}

.rs-count {
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $acc-2;
}

.rs-start {
  height: 84rpx;
  padding: 0 $sp-5;
  margin: 0;
}

.rs-start-text {
  font-size: $fs-meta;
  font-weight: 600;
  color: inherit;
}

.rs-samples {
  margin-top: $sp-3;
}

.rs-samples-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx 12rpx;
}

.rs-sample {
  display: inline-flex;
  max-width: 100%;
}

.rs-sample-text {
  font-size: $fs-micro;
  letter-spacing: 0.5rpx;
  color: $ink-2;
}

/* ---------- 历史研究 ---------- */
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

.index-list {
  margin-top: $sp-3;
}

.hist-foot {
  display: flex;
  justify-content: center;
  margin-top: $sp-3;
}

.hist-foot-note {
  display: block;
  padding: $sp-2 0;
  text-align: center;
  color: $ink-3;
}

/* 借鉴阅读型产品的「条目卡」：编号 + 主题 + 状态，白卡承载，
 * 不再用点阵 + 分隔线把记录排成流水账。 */
.rs-hist-row {
  display: flex;
  align-items: flex-start;
  padding: $sp-3;
  margin-bottom: $sp-3;
  background: $shell;
  border-radius: $r-card;
  box-shadow: $shadow-card;
}

.rs-hist-row:last-child {
  margin-bottom: 0;
}

.rs-hist-no {
  flex-shrink: 0;
  width: 48rpx;
  margin-right: $sp-2;
  font-size: $fs-micro;
  line-height: 1.6;
  letter-spacing: 1rpx;
  color: $ink-4;
}

.rs-hist-main {
  flex: 1;
  min-width: 0;
  margin-right: $sp-2;
}

.rs-hist-title {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: $fs-body;
  font-weight: 600;
  line-height: 1.4;
  color: $ink;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.rs-hist-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 12rpx;
}

.rs-hist-sep {
  color: $ink-4;
}

.rs-hist-tag {
  flex-shrink: 0;
  padding: 2rpx 12rpx;
  border-radius: $r-control;
  background: $amber-soft;
  font-size: $fs-micro;
  letter-spacing: 1rpx;
  color: $amber;
}

.rs-hist-tag--done {
  background: $brand-soft;
  color: $brand-deep;
}

/* ---------- 骨架 ---------- */
.rs-hist-skeleton {
  margin-top: $sp-3;
}

.rs-skel-row {
  display: flex;
  align-items: center;
  padding: $sp-3;
  margin-bottom: $sp-3;
  background: $shell;
  border-radius: $r-card;
  box-shadow: $shadow-card;
}

.rs-skel-dot {
  width: 14rpx;
  height: 14rpx;
  flex-shrink: 0;
  border-radius: 50%;
  margin-right: $sp-3;
}

.rs-skel-lines {
  flex: 1;
}

.rs-skel-line {
  height: 26rpx;
  width: 70%;
  margin-top: 12rpx;
  border-radius: $r-xs;
}

.rs-skel-line--short {
  width: 40%;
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
