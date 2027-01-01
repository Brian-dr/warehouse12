import { defineMiddleware } from 'astro:middleware';
import { createHmac } from 'node:crypto';

/**
 * 后台访问门：/keystatic/* 与 /api/keystatic/* 需要 w12_admin cookie。
 * cookie 值 = HMAC-SHA256(KEYSTATIC_SECRET, ADMIN_PASSWORD)，由 /login 页写入。
 * 未配置 ADMIN_PASSWORD 时不拦截（兼容未设置环境变量的旧部署）。
 */
const ADMIN_COOKIE = 'w12_admin';

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const isKeystatic =
    pathname === '/keystatic' ||
    pathname.startsWith('/keystatic/') ||
    pathname.startsWith('/api/keystatic/');
  if (!isKeystatic) return next();

  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.KEYSTATIC_SECRET;
  if (!password || !secret) return next();

  const expected = createHmac('sha256', secret).update(password).digest('hex');
  if (context.cookies.get(ADMIN_COOKIE)?.value === expected) return next();

  if (pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return context.redirect('/login');
});