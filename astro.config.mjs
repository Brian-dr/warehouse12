import { defineConfig, envField } from 'astro/config';
import { fileURLToPath } from 'node:url';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';
import keystatic from '@keystatic/astro';
import react from '@astrojs/react';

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
    resolve: {
      alias: {
        // Keystatic API 端点用 esbuild 打包，解析不到 astro:env/server 虚拟模块
        'astro:env/server': fileURLToPath(new URL('./src/astro-env-server-shim.ts', import.meta.url)),
      },
    },
  },
});
