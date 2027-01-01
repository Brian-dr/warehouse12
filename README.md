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

## 后台登录（自建密码门，2027-01-01）

默认 GitHub OAuth 登录要求浏览器能访问 github.com（国内网络要代理）。
现在改成自建密码门，浏览器全程不碰 github.com：

- **`src/middleware.ts`**：`/keystatic/*` 与 `/api/keystatic/*` 需要 `w12_admin`
  cookie（= HMAC-SHA256(`KEYSTATIC_SECRET`, `ADMIN_PASSWORD`)），未登录 → 302 `/login`，
  API → 401。
- **`src/pages/login.astro`**：密码表单。校验通过后服务端用
  `KEYSTATIC_GITHUB_REFRESH_TOKEN` 向 GitHub 换一组 token，一次 302 下发三个 cookie：
  - `w12_admin`（门，30 天，httpOnly）
  - `keystatic-gh-access-token`（**明文**，8 小时 —— Keystatic UI 的
    `getSyncAuth` 直接从 `document.cookie` 读它当 octokit token，有它就不显示
    GitHub 登录按钮）
  - `keystatic-gh-refresh-token`（httpOnly，AES-GCM 加密，6 个月；access token
    过期时 UI 调 `/api/keystatic/github/refresh-token` 在服务端续期）
- 导航栏的「后台 ↗」链接已移除；私人入口 = 直接访问 `/keystatic` 或 `/admin`。
- 环境变量（`.env` + CF Pages 生产/预览都要）：`ADMIN_PASSWORD`、
  `KEYSTATIC_GITHUB_REFRESH_TOKEN`。

### Refresh token 轮换（重要）

**GitHub 的 refresh token 用一次就作废**（轮换），新 token 只在响应里出现一次。
所以 env 里那份只是引导种子：日常续期靠浏览器 cookie 里那份（永远是最新的）。
登录页 mint 失败时会回退尝试解密浏览器带来的旧 refresh cookie。

若两边都死了（约 6 个月后），重走一次 OAuth 重新种子：

1. 浏览器访问 `https://brian12.us.ci/keystatic` → 密码登录 → 点 **Log in with GitHub**
   （这一步需要 github.com 可达，用代理）
2. 读 cookie：`document.cookie` 拿不到 httpOnly 的，用 DevTools → Application →
   Cookies，或 CDP `Network.getCookies`
3. 解密 `keystatic-gh-refresh-token`（HKDF-SHA256 + AES-GCM，密钥 =
   `KEYSTATIC_SECRET`，值 = base64url(salt‖iv‖ciphertext)，参照
   `src/pages/login.astro` 的 `decryptValue`）
4. 新值写进 `.env`、`tokens/keystatic-refresh-token.txt`，并 PATCH 到 CF Pages
   环境变量（空提交触发重新部署生效）

### 备忘

- **Astro 5 的 `Astro.redirect(path, status)` 运行时只认两个参数**，第三个
  headers 参数被静默丢弃 → 多条 Set-Cookie 要直接 `new Response(null, {headers})`
  + `Headers.append`。
- **Astro 对跨站表单 POST 有 CSRF 检查**：curl 测试要带 `-H "Origin: https://brian12.us.ci"`，
  真实浏览器表单提交自动带，无感。
- Keystatic UI 的登录按钮在 Shadow DOM 样式隔离下是个 `<a class="kui:Button">`，
  CSS `button` 选择器找不到。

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

### GitHub 模式上线追加（2027-01-01）

- **本地存储模式在 Pages 上必炸**：Reader 走文件系统读 `src/content/*.md`，
  worker 里没有这些文件 → API 500/空响应。生产必须 GitHub 模式。
- **浏览器端 config 认不到 slug**：config 里读 `process.env` 在浏览器是 `{}`
  → UI 退回 local 模式，`/keystatic/setup` 路由不注册。
  → 改用 `import.meta.env.PUBLIC_KEYSTATIC_GITHUB_APP_SLUG`（Vite 双端静态替换）。
- **astro dev 不把 .env secret 放进 process.env**（只进 astro:env 模块）
  → `astro.config.mjs` 在 config:setup 时手动把 `.env` 的 KEYSTATIC_* 注入 process.env。
- **worker 没有 nodejs_compat**：Pages 项目默认 flags 为空，shim 里 `process.env` 抛
  ReferenceError → 所有 API 500。修复 = 项目根 `wrangler.jsonc` +
  `PATCH /pages/projects/{name}` 的 `deployment_configs.{production,preview}.compatibility_flags`
  （flags 随部署固化，改完要重新部署才生效）。
- **API 端点 bundle 混入 emotion**：esbuild 解析 `@keystatic/core` 落到 default
  （浏览器 bundle），模块顶层初始化 emotion → `document is not defined` → 全路由 500。
  → alias 正则精确匹配裸导入指向 `keystatic-core.worker.js`
  （字符串 alias 是前缀匹配，会误伤 `@keystatic/core/api/generic`，必须用 `/^@keystatic\/core$/`）。
  ⚠️ 后来发现这条 alias 放顶层会误伤浏览器端（见下条），最终挪进
  `configEnvironment('ssr')` 只作用于 SSR 侧。
- **顶层 worker alias 误伤浏览器端**：打开任何带 body 字段的文档就报
  `Field validation failed: body: Unexpected error: Error: unexpected call to function
  that shouldn't be called in React server component environment`。
  原因：`@keystatic/core` 的 worker/node/react-server 变体里 MDX 字段的
  parse/serialize（`parseToEditorStateMDX` 等）是**故意的空壳 stub**（只为 API/reader
  设计）；顶层 `resolve.alias` 把浏览器端 admin UI 加载 `keystatic.config.ts` 也劫持成
  worker 构建，body 字段一验证就踩中 stub。
  → alias 挪进插件的 `configEnvironment('ssr')`，client 侧走默认构建（真实现）；
  dev 的 optimizeDeps 预打包也随之恢复默认构建。
  注意：`vite:alias` 在插件管线最前，用户 `resolveId` 插件（哪怕 enforce:'pre'）
  拦不住它——必须从 alias 本身下手；`environments.ssr.resolve.alias`（顶层写法）
  会让 Vite 的 commonjs resolver 崩（`filename.replace is not a function`），
  `configEnvironment` 钩子才稳。
  **最终解法（桥接模块 + 动态 import）**：上面这些都不彻底——实测主构建里
  用户插件的 `resolveId` 对裸导入根本不被咨询（只有 vite:alias 短路生效），
  `configEnvironment('ssr')` 的 alias 也不生效。最终顶层 alias 指向
  `src/keystatic-core-bridge.mjs`：按 `typeof document` 用**动态 import +
  顶层 await** 只加载选中的那一侧（worker / 默认构建）。必须动态：静态
  import 两个构建的话，浏览器构建的 emotion 顶层代码在 worker 里照样执行
  （还是 document is not defined → 500）。只导出 config/collection/
  singleton/fields 四个（裸导入的只有 keystatic.config.ts；UI 走
  `@keystatic/core/ui` 子路径）。配套：
  - `optimizeDeps.include: ['@keystatic/core', '@keystatic/core/ui']` 保证
    预打包图里只有一份 core 实例（ConfigContext 是模块级单例，两份报
    "ConfigContext.Provider not found"）；
  - `optimizeDeps.esbuildOptions.target: 'esnext'`（默认 target 不支持 TLA）。
- **Pages 环境变量 API**：`PUT/POST /pages/projects/{name}/env/{config}` 已 405，
  现行端点是 `PATCH /pages/projects/{name}` 带 `deployment_configs.{env}.env_vars`，
  type 值是 `plain_text` / `secret_text`。
- **GitHub App 向导**只能在 development 跑（created-app 回调写本地 .env）；
  manifest 里 callback_urls 会同时带上 localhost 和 Deployed App URL，生产 OAuth 直接可用。
- **诊断技巧**：把 `dist/_worker.js/pages/api/keystatic/_---params_.astro.mjs` 直接
  `node --input-type=module` import 一遍，500 的堆栈就出来了（不用等 CF 日志）。
