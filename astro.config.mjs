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

// @keystatic/core 的解析要分两侧：
// - SSR 侧（Keystatic API 端点）：拿不到 worker 条件会落到 default 浏览器
//   bundle（顶层初始化 emotion → document is not defined → 500），所以用
//   configEnvironment 只给 ssr 环境加 alias，强制指向 worker 构建。
// - client 侧（admin UI 加载 keystatic.config.ts，含 dev 的 optimizeDeps
//   预打包）：必须走默认构建。worker/node/react-server 变体里 MDX 字段的
//   parse/serialize（parseToEditorStateMDX 等）是故意的空壳 stub（只为
//   API/reader 设计），config 被换成它们的话，打开文档时 body 字段一验证
//   就炸（"unexpected call to function that shouldn't be called in React
//   server component environment"）。
// 不能用顶层 resolve.alias：它在插件管线最前，会把 client 侧一起劫持
// （vite:alias 先于任何用户插件执行，resolveId 插件拦不住）。
const keystaticCoreWorkerEntry = fileURLToPath(
  new URL('./node_modules/@keystatic/core/dist/keystatic-core.worker.js', import.meta.url),
);
function keystaticCoreSsrWorker() {
  return {
    name: 'w12:keystatic-core-ssr-worker',
    configEnvironment(name) {
      if (name !== 'ssr') return null;
      return {
        resolve: {
          alias: [{ find: /^@keystatic\/core$/, replacement: keystaticCoreWorkerEntry }],
        },
      };
    },
  };
}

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
    plugins: [keystaticCoreSsrWorker()],
    resolve: {
      alias: [
        // Keystatic API 端点用 esbuild 打包，解析不到 astro:env/server 虚拟模块
        { find: 'astro:env/server', replacement: fileURLToPath(new URL('./src/astro-env-server-shim.ts', import.meta.url)) },
      ],
    },
  },
});
