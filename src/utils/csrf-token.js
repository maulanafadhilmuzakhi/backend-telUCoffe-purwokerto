import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ANONYMOUS_BINDING = 'anonymous';

function csrfSecret() {
  const secret = process.env.CSRF_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('CSRF_SECRET wajib diisi minimal 16 karakter di .env');
  }
  return secret;
}

export function makeCsrfNonce() {
  return randomBytes(32).toString('hex');
}

/**
 * Token ditandatangani dengan secret server dan diikat ke sesi aktif.
 * Sebelum login, binding memakai nilai konstan `anonymous`.
 */
export function signCsrfToken(nonce, sessionToken) {
  const binding = sessionToken || ANONYMOUS_BINDING;
  return createHmac('sha256', csrfSecret()).update(`${nonce}.${binding}`).digest('hex');
}

export function verifyCsrfToken(nonce, headerToken, sessionToken) {
  if (!nonce || !headerToken) return false;

  const expected = Buffer.from(signCsrfToken(nonce, sessionToken));
  const received = Buffer.from(headerToken);
  if (expected.length !== received.length) return false;

  return timingSafeEqual(expected, received);
}
