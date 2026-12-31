import { defineMiddleware } from 'astro:middleware';
import {
  SESSION_COOKIE_NAME,
  UNIT_COOKIE_NAME,
  verifySessionToken,
} from './lib/auth';

const PUBLIC_EXACT_PATHS = new Set([
  '/login',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/ingest',
  '/favicon.ico',
  '/favicon.svg',
]);

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname, search } = context.url;

  const rawUnit = context.cookies.get(UNIT_COOKIE_NAME)?.value;
  context.locals.unitSystem = rawUnit === 'imperial' ? 'imperial' : 'metric';
  context.locals.isAuthenticated = false;

  if (
    PUBLIC_EXACT_PATHS.has(pathname) ||
    pathname.startsWith('/_astro/') ||
    pathname.startsWith('/_image')
  ) {
    return next();
  }

  const token = context.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!verifySessionToken(token)) {
    if (pathname.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const nextUrl = encodeURIComponent(`${pathname}${search}`);
    return context.redirect(`/login?next=${nextUrl}`, 302);
  }

  context.locals.isAuthenticated = true;
  return next();
});
