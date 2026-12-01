<template>
  <view class="page">
    <mx-bar title="页面不存在" />
    <mx-state
      variant="empty"
      mark="404"
      title="页面不存在"
      text="这个地址不在应用的路由表里：链接可能已失效，或页面已下线。可以返回上一页，或直接回到首页。"
      action-text="回首页"
      @action="goHome"
    >
      <view class="btn btn--ghost btn--sm back-btn" role="button" aria-label="返回上一页" hover-class="is-press" @tap="goBack">
        <text>返回上一页</text>
      </view>
    </mx-state>
  </view>
</template>

<script setup lang="ts">
import { ROUTES } from '../../routes';
import MxBar from '../../components/mx-bar/mx-bar.vue';
import MxState from '../../components/mx-state/mx-state.vue';
import { usePageMeta } from '../../composables/use-page-meta';

usePageMeta('页面不存在', '请求的页面未找到，可返回首页继续浏览。');

function goHome(): void {
  uni.reLaunch({ url: ROUTES.home });
}

/** 无上一页可退时回首页，不引入任何新路由。 */
function goBack(): void {
  uni.navigateBack({ fail: () => goHome() });
}
</script>

<style lang="scss" scoped>
.page {
  padding-top: 0;
}

.back-btn {
  margin-top: $sp-2;
}
</style>
