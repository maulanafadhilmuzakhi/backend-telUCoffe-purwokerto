import test from 'node:test';
import assert from 'node:assert/strict';

process.env.CSRF_SECRET = 'rahasia-csrf-untuk-tes-1234567890';

const { makeCsrfNonce, signCsrfToken, verifyCsrfToken } = await import('../src/utils/csrf-token.js');

test('token CSRF terverifikasi untuk nonce dan sesi yang sama', () => {
  const nonce = makeCsrfNonce();
  const session = 'session-token-abc';
  const token = signCsrfToken(nonce, session);

  assert.match(token, /^[0-9a-f]{64}$/);
  assert.equal(verifyCsrfToken(nonce, token, session), true);
});

test('token CSRF ditolak jika dimodifikasi', () => {
  const nonce = makeCsrfNonce();
  const token = signCsrfToken(nonce, 'session-token-abc');
  const tampered = `${token.slice(0, -1)}${token.at(-1) === 'a' ? 'b' : 'a'}`;

  assert.equal(verifyCsrfToken(nonce, tampered, 'session-token-abc'), false);
});

test('token CSRF terikat pada sesi', () => {
  const nonce = makeCsrfNonce();
  const token = signCsrfToken(nonce, 'session-token-abc');

  assert.equal(verifyCsrfToken(nonce, token, 'session-token-lain'), false);
  assert.equal(verifyCsrfToken(nonce, signCsrfToken(nonce), 'session-token-abc'), false);
});

test('nonce atau token kosong ditolak', () => {
  const nonce = makeCsrfNonce();
  const token = signCsrfToken(nonce, 'session-token-abc');

  assert.equal(verifyCsrfToken('', token, 'session-token-abc'), false);
  assert.equal(verifyCsrfToken(nonce, '', 'session-token-abc'), false);
});
