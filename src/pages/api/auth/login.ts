import type { APIRoute } from 'astro';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sanitizeNextPath,
  verifyPasscode,
} from '../../../lib/auth';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const acceptJson = request.headers.get('accept')?.includes('application/json') ?? false;
  const contentType = request.headers.get('content-type') ?? '';

  let passcode = '';
  let nextPath = '/';

  if (contentType.includes('application/json')) {
    const body = (await request.json().catch(() => ({}))) as {
      passcode?: string;
      next?: string;
    };
    passcode = typeof body.passcode === 'string' ? body.passcode : '';
    nextPath = sanitizeNextPath(body.next);
  } else {
    const formData = await request.formData();
    const rawPasscode = formData.get('passcode');
    const rawNext = formData.get('next');
    passcode = typeof rawPasscode === 'string' ? rawPasscode : '';
    nextPath = sanitizeNextPath(typeof rawNext === 'string' ? rawNext : '/');
  }

  if (!verifyPasscode(passcode)) {
    if (acceptJson) {
      return new Response(JSON.stringify({ error: 'Invalid passcode' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return redirect(
      `/login?error=invalid&next=${encodeURIComponent(nextPath)}`,
      302,
    );
  }

  const token = createSessionToken();
  cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: import.meta.env.PROD,
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });

  if (acceptJson) {
    return new Response(JSON.stringify({ ok: true, redirect: nextPath }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return redirect(nextPath, 302);
};
