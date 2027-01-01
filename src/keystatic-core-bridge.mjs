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
 * 用户插件的 resolveId 拦不住 vite:alias（alias 先跑且返回即短路；
 * configEnvironment('ssr') 的 alias 实测也不生效），所以 alias 指向这里，
 * 由桥接模块在运行时按环境选实现：
 * - worker（无 document）→ worker 构建（无 emotion）
 * - 浏览器 → 默认构建（真 MDX 实现）
 *
 * 代价：client bundle 会把两个构建都打进 admin 页（多 ~300KB，仅后台）。
 */
import * as browser from '../node_modules/@keystatic/core/dist/keystatic-core.js';
import * as worker from '../node_modules/@keystatic/core/dist/keystatic-core.worker.js';

const impl = typeof document === 'undefined' ? worker : browser;

// 显式导出压过下面的 `export *`（ESM 语义：具名优先）
export const config = impl.config;
export const collection = impl.collection;
export const singleton = impl.singleton;
export const fields = impl.fields;

export * from '../node_modules/@keystatic/core/dist/keystatic-core.js';