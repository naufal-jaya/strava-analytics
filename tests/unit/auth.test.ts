import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSessionToken,
  sanitizeNextPath,
  verifyIngestToken,
  verifyPasscode,
  verifySessionToken,
} from '../../src/lib/auth.ts';

test('verifyPasscode validates against DASHBOARD_PASSCODE env var', () => {
  const prev = process.env.DASHBOARD_PASSCODE;
  process.env.DASHBOARD_PASSCODE = 'super-secret-pass';
  try {
    assert.equal(verifyPasscode('super-secret-pass'), true);
    assert.equal(verifyPasscode('wrong-pass'), false);
    assert.equal(verifyPasscode(''), false);
  } finally {
    if (prev === undefined) delete process.env.DASHBOARD_PASSCODE;
    else process.env.DASHBOARD_PASSCODE = prev;
  }
});

test('session token signing, verification, expiry, and tamper rejection', () => {
  const prev = process.env.AUTH_COOKIE_SECRET;
  process.env.AUTH_COOKIE_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';
  try {
    const token = createSessionToken(60);
    assert.equal(verifySessionToken(token), true);
    assert.equal(verifySessionToken(`${token}a`), false);
    assert.equal(verifySessionToken('invalid.token'), false);

    const expired = createSessionToken(-10);
    assert.equal(verifySessionToken(expired), false);
  } finally {
    if (prev === undefined) delete process.env.AUTH_COOKIE_SECRET;
    else process.env.AUTH_COOKIE_SECRET = prev;
  }
});

test('sanitizeNextPath prevents open redirects', () => {
  assert.equal(sanitizeNextPath('/activities?page=2'), '/activities?page=2');
  assert.equal(sanitizeNextPath('//evil.com'), '/');
  assert.equal(sanitizeNextPath('https://evil.com'), '/');
  assert.equal(sanitizeNextPath(null), '/');
});

test('verifyIngestToken validates Bearer and raw tokens', () => {
  const prev = process.env.INGEST_API_TOKEN;
  process.env.INGEST_API_TOKEN = 'test-ingest-token-123456';
  try {
    assert.equal(verifyIngestToken('Bearer test-ingest-token-123456'), true);
    assert.equal(verifyIngestToken('test-ingest-token-123456'), true);
    assert.equal(verifyIngestToken('Bearer wrong-token'), false);
    assert.equal(verifyIngestToken(null), false);
  } finally {
    if (prev === undefined) delete process.env.INGEST_API_TOKEN;
    else process.env.INGEST_API_TOKEN = prev;
  }
});
