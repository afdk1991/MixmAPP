/**
 * 剥离 HTML 标签与脚本/样式片段：入库前只保留纯文本，不保存任何标记；
 * 展示侧渲染时再做转义，避免评论区 / 个人资料成为存储型 XSS 入口。
 *
 * 评论正文 / 昵称与资料 nickname / bio 共用这一份正则，避免多处复制漂移。
 */
export function stripHtml(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .trim();
}
