/**
 * @keystatic/core 的双端桥接。
 *
 * 背景：Keystatic API 端点（SSR/worker）解析 `@keystatic/core` 拿不到
 * worker 条件会落到 default 浏览器 bundle（顶层初始化 emotion →
 * `document is not defined` → 500）；但顶层 resolve.alias 不能直接指向
 * worker 构建——vite:alias 在插件管线最前，浏览器端 admin UI 加载
 * keystatic.config.ts 也会被一起劫持，而 worker/node/react-server 变体里
 * MDX 字段的 parse/serialize（parseToEditorStateMDX 等）是故意的空壳
 * stub（只为 API/reader 设计），打开文档时 body 字段一验证就炸：
 * "unexpected call to function that shouldn't be called in React server
 * component environment"。
 *
 * 为什么是桥接模块而不是 alias 直指 worker / resolveId 插件分流：
 * - vite:alias 在插件管线最前且返回即短路，用户插件（哪怕 enforce:'pre'）
 *   拦不住；实测主构建里用户插件的 resolveId 对裸导入根本不被咨询。
 * - configEnvironment('ssr') 返回的 alias 实测不生效。
 *
 * 为什么动态 import：静态 import 两个构建的话，浏览器构建的 emotion
 * 顶层代码在 worker 里也会执行（照样 document is not defined）。动态
 * import + 顶层 await 只评估选中的那一侧。
 *
 * 只导出 keystatic.config.ts 实际用到的四个（裸导入的只有它；UI 走
 * `@keystatic/core/ui` 子路径，不经过这里）。
 */
const impl =
  typeof document === 'undefined'
    ? await import('../node_modules/@keystatic/core/dist/keystatic-core.worker.js')
    : await import('../node_modules/@keystatic/core/dist/keystatic-core.js');

export const config = impl.config;
export const collection = impl.collection;
export const singleton = impl.singleton;
export const fields = impl.fields;