import { defineConfig, envField } from 'astro/config';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';
import keystatic from '@keystatic/astro';
import react from '@astrojs/react';

// Keystatic 的 API 端点经 esbuild 打包后用 shim 读 process.env，
// 但 astro dev 只把 .env 的 secret 放进 astro:env 模块，不进 process.env。
// 在 config:setup（Node 上下文）把 .env 的 KEYSTATIC_* / PUBLIC_KEYSTATIC_* 注入 process.env。
// CF Pages 运行时没有 .env 文件，变量由平台注入 process.env，天然满足。
function loadKeystaticEnv() {
  try {
    const envPath = fileURLToPath(new URL('./.env', import.meta.url));
    if (!existsSync(envPath)) return;
    for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const [, key, rawVal] = m;
      if (!/^(KEYSTATIC_|PUBLIC_KEYSTATIC_|ADMIN_)/.test(key)) continue;
      if (process.env[key] === undefined) process.env[key] = rawVal.replace(/^["']|["']$/g, '');
    }
  } catch {
    /* best-effort */
  }
}
loadKeystaticEnv();

// @keystatic/core 双端解析：SSR 侧（API 端点）要 worker 构建（默认构建顶层
// 初始化 emotion → document is not defined → 500）；client 侧（admin UI 加载
// keystatic.config.ts）要默认构建（worker/node/react-server 变体里 MDX 字段
// 的 parse/serialize 是故意的空壳 stub，打开文档时 body 一验证就炸
// "unexpected call to function that shouldn't be called in React server
// component environment"）。
//
// 为什么是桥接模块而不是 alias 直指 worker / resolveId 插件分流：
// - vite:alias 在插件管线最前且返回即短路，用户插件（哪怕 enforce:'pre'）
//   拦不住；实测主构建里用户插件的 resolveId 对裸导入根本不被咨询。
// - configEnvironment('ssr') 返回的 alias 实测不生效。
// 所以顶层 alias 指向 src/keystatic-core-bridge.mjs，由它在运行时按
// `typeof document` 选 worker / 默认构建（代价：admin 页多 ~300KB）。
// 正则精确匹配裸导入：字符串 alias 是前缀匹配，会误伤 /api/generic 子路径。

// https://astro.build/config
export default defineConfig({
  site: 'https://brian12.us.ci',
  output: 'server',
  // Keystatic API 用 astro:env/server 读密钥，需要声明 schema 才会生成虚拟模块
  env: {
    schema: {
      KEYSTATIC_GITHUB_APP_SLUG: envField.string({ context: 'server', access: 'public', optional: true }),
      KEYSTATIC_GITHUB_CLIENT_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
      KEYSTATIC_GITHUB_CLIENT_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      KEYSTATIC_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  // 图片不做服务端优化（都是本地 svg/png），绕开 adapter 的 image endpoint bug
  adapter: cloudflare({ imageService: 'passthrough' }),
  integrations: [react(), sitemap(), keystatic()],
  vite: {
    // 桥接模块 + UI 必须共享同一份 @keystatic/core 实例（ConfigContext 是
    // 模块级单例），显式 include 让优化器把两者打进同一 chunk 图
    optimizeDeps: {
      include: ['@keystatic/core', '@keystatic/core/ui'],
      // 桥接模块用顶层 await 动态选构建，esbuild 默认 target 不支持 TLA
      esbuildOptions: { target: 'esnext' },
    },
    resolve: {
      alias: [
        // Keystatic API 端点用 esbuild 打包，解析不到 astro:env/server 虚拟模块
        { find: 'astro:env/server', replacement: fileURLToPath(new URL('./src/astro-env-server-shim.ts', import.meta.url)) },
        // 精确匹配裸导入（字符串 alias 是前缀匹配，会误伤 /api/generic 子路径）
        { find: /^@keystatic\/core$/, replacement: fileURLToPath(new URL('./src/keystatic-core-bridge.mjs', import.meta.url)) },
      ],
    },
  },
});
