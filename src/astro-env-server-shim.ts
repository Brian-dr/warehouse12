/**
 * astro:env/server 的本地 shim。
 *
 * Keystatic 的 API 端点（/api/keystatic/*）由 esbuild 单独打包，
 * 解析不到 astro 的 astro:env/server 虚拟模块，所以在 astro.config 里
 * 用 vite alias 指到这里。行为与 getSecret 一致：直接读 process.env。
 */
export function getSecret(key: string): string | undefined {
  return process.env[key];
}

export default { getSecret };