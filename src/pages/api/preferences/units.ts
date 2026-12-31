import type { APIRoute } from 'astro';
import { UNIT_COOKIE_NAME } from '../../../lib/auth';

export const POST: APIRoute = async ({ request, cookies }) => {
  const body = (await request.json().catch(() => ({}))) as { unit?: string };
  const unit = body.unit === 'imperial' ? 'imperial' : 'metric';

  cookies.set(UNIT_COOKIE_NAME, unit, {
    httpOnly: false,
    sameSite: 'lax',
    secure: import.meta.env.PROD,
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });

  return new Response(JSON.stringify({ unit }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
