import { config, collection, fields } from '@keystatic/core';

/**
 * 存储后端：
 * - 本地开发（astro dev）：kind: 'local'，直接读写仓库文件。
 * - 生产（Cloudflare Pages）：设置 KEYSTATIC_GITHUB_APP_SLUG 后切到 GitHub 存储，
 *   后台保存 = commit 到仓库 = Pages 自动重新构建。
 *   运行时还需在 Pages 环境变量里配置：
 *   KEYSTATIC_GITHUB_CLIENT_ID / KEYSTATIC_GITHUB_CLIENT_SECRET / KEYSTATIC_SECRET
 *
 * 注意：这份 config 同时会被浏览器端加载（admin UI），所以 process 要加守卫。
 */
const meta = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};
const env = typeof process !== 'undefined' ? process.env : {};
// Keystatic 的 GitHub App 向导会生成 PUBLIC_KEYSTATIC_GITHUB_APP_SLUG（Astro 用），
// 两个名字都认。浏览器端没有 process.env，必须走 import.meta.env.PUBLIC_*
// （Vite 会在客户端/SSR 两侧都做静态替换），否则 UI 端 config 退回 local 模式，
// /keystatic/setup 路由不注册。
const githubAppSlug =
  meta.PUBLIC_KEYSTATIC_GITHUB_APP_SLUG ||
  env.KEYSTATIC_GITHUB_APP_SLUG ||
  env.PUBLIC_KEYSTATIC_GITHUB_APP_SLUG;
const storage = githubAppSlug
  ? { kind: 'github' as const, repo: (env.GITHUB_REPO || 'Brian-dr/warehouse12') as const }
  : { kind: 'local' as const };

export default config({
  storage,
  ui: {
    brand: { name: '拾贰号仓库' },
  },
  collections: {
    posts: collection({
      label: '文章',
      path: 'src/content/posts/*',
      slugField: 'slug',
      format: { data: 'yaml', contentField: 'body' },
      schema: {
        slug: fields.slug({
          name: {
            label: 'URL Slug',
            validation: { length: { min: 1 } },
          },
        }),
        title: fields.text({
          label: '标题',
          validation: { length: { min: 1 } },
        }),
        date: fields.datetime({ label: '日期' }),
        category: fields.select({
          label: '分类',
          options: [
            { label: 'Agent 搭建', value: 'agents' },
            { label: '免费资源', value: 'freebies' },
            { label: '随笔', value: 'notes' },
          ],
          defaultValue: 'notes',
        }),
        description: fields.text({
          label: '摘要（卡片和 RSS 用）',
          multiline: true,
          validation: { length: { min: 1 } },
        }),
        tags: fields.array(fields.text({ label: '标签' }), {
          label: 'Tags',
          itemLabel: (props) => props.value.value,
        }),
        draft: fields.checkbox({
          label: '草稿',
          description: '勾选后不在前台显示',
        }),
        // extension: 'md' —— 默认是 .mdx，我们的文件是 .md
        body: fields.mdx({ label: '正文', extension: 'md' }),
      },
    }),
    projects: collection({
      label: 'GitHub 项目',
      path: 'src/content/projects/*',
      slugField: 'slug',
      format: { data: 'yaml', contentField: 'body' },
      schema: {
        slug: fields.slug({
          name: {
            label: 'URL Slug',
            validation: { length: { min: 1 } },
          },
        }),
        title: fields.text({
          label: '项目名',
          validation: { length: { min: 1 } },
        }),
        repoUrl: fields.url({ label: '仓库地址' }),
        description: fields.text({
          label: '一句话介绍',
          multiline: true,
          validation: { length: { min: 1 } },
        }),
        tech: fields.array(fields.text({ label: '技术栈' }), {
          label: 'Tech',
          itemLabel: (props) => props.value.value,
        }),
        featured: fields.checkbox({ label: '精选（置顶）' }),
        date: fields.datetime({ label: '日期' }),
        body: fields.mdx({ label: '项目详情（可选）', extension: 'md' }),
      },
    }),
  },
});
