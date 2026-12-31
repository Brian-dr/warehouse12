# 拾贰号仓库 · Warehouse 12

brian12.us.ci 的博客：**Agent 搭建笔记、GitHub 项目、免费资源分享**。

> 12 是最小的能被 2、3、4、6 整除的数 —— 最会"分东西"的数。这个仓库也分给所有人。

## 技术栈

- **Astro 5**（`output: "server"` + Cloudflare adapter）：静态页全部 prerender，只有 Keystatic 后台/API 走 SSR
- **Keystatic 6**（`/keystatic` 后台）：Markdown 内容管理，本地模式直接读写仓库文件，GitHub 模式保存即 commit
- **Cloudflare Pages**：托管 + 自动构建部署

## 目录结构

```
keystatic.config.ts      # 后台配置（集合、字段、存储后端）
src/
  content/
    posts/               # 文章（frontmatter + Markdown 正文）
    projects/            # GitHub 项目卡片
  pages/
    index.astro          # 首页
    agents.astro         # /agents   —— category=agents 的文章
    freebies.astro       # /freebies —— category=freebies 的文章
    projects.astro       # /projects —— 项目集合
    about.astro          # /about
    posts/[...slug].astro
    admin.astro          # /admin → /keystatic 跳转
    rss.xml.ts
  layouts/Base.astro
  components/
```

## 本地开发

```bash
# 用 DSH 自带 node + pnpm（或任意 node 24）
export PATH="/Users/paulabrian/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin:$PATH"
export ASTRO_TELEMETRY_DISABLED=1   # 沙箱下避免写 ~/Library/Preferences

pnpm install
pnpm dev        # http://127.0.0.1:4321，后台在 /keystatic
pnpm build
```

本地后台是 **local 模式**：保存直接改 `src/content/` 下的文件。

## 部署到 Cloudflare Pages

1. GitHub 建仓库 `Brian-dr/warehouse12`，push 本目录
2. Cloudflare Dashboard → Workers & Pages → 创建 → Pages → 连接 GitHub 仓库
3. 构建设置：
   - Framework preset: **Astro**（自动识别 `@astrojs/cloudflare` adapter）
   - Build command: `pnpm run build`（或预设默认）
   - Build output directory: `dist`
4. 绑定自定义域名 `brian12.us.ci`（DNS 已在 Cloudflare，自动加记录）
5. push 即部署

## 后台生产模式（GitHub 模式）

让线上 `/keystatic` 也能编辑（保存 = commit = 自动重新构建）：

1. 本地把 `keystatic.config.ts` 的 storage 切到 github（设了 App slug 后自动切换），
   或在 Pages 环境变量里设置 `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG`
2. 访问后台 → 按向导 **Create GitHub App** → 授权仓库
3. 向导会在 `.env` 生成：
   ```
   KEYSTATIC_GITHUB_CLIENT_ID=...
   KEYSTATIC_GITHUB_CLIENT_SECRET=...
   KEYSTATIC_SECRET=...
   PUBLIC_KEYSTATIC_GITHUB_APP_SLUG=...
   ```
4. 把这四个变量填进 Cloudflare Pages → Settings → Environment variables
5. 有仓库 write 权限的人访问 `/keystatic` 即可登录编辑

## 踩过的坑（备忘）

- **DSH 自带 node 是硬化运行时**：rollup/rolldown 原生 `.node` 会报 Team ID 不匹配
  → `pnpm-workspace.yaml` 里 override 成 `@rollup/wasm-node`
- **content store 藏在 `node_modules/.astro/data-store.json`**：改 `generateId` 后清它
- **content config 只认 `src/content.config.ts`**（不认根目录）
- **`fields.mdx` 默认扩展名 `.mdx`**：要显式 `extension: 'md'`
- **Keystatic API 端点用 esbuild 打包**，解析不到 `astro:env/server` 虚拟模块
  → `src/astro-env-server-shim.ts` + vite alias
- **keystatic.config.ts 会被浏览器加载**：`process.env` 要加 typeof 守卫
- **@astrojs/react 要 v4**（v7 拉 vite 8/rolldown 会炸）
- **@astrojs/cloudflare 要 v11**（v15 要 Astro 7）