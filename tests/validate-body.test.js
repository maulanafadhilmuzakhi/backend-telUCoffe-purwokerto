import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBody } from '../src/middleware/validate-body.js';
import {
  loginBodySchema,
  registerBodySchema,
  transactionBodySchema,
} from '../src/validators/api-schemas.js';

function run(schema, body) {
  return new Promise((resolve) => {
    const request = { body };
    validateBody(schema)(request, {}, (error) => resolve({ error, body: request.body }));
  });
}

test('login: email di-trim dan di-lowercase sebelum dipakai', async () => {
  const { error, body } = await run(loginBodySchema, {
    email: '  User@Example.COM  ',
    password: 'rahasia123',
  });

  assert.equal(error, undefined);
  assert.equal(body.email, 'user@example.com');
});

test('login: email invalid tetap ditolak', async () => {
  const { error } = await run(loginBodySchema, { email: 'bukan-email', password: 'x' });
  assert.equal(error?.code, 'VALIDATION_ERROR');
});

test('register: kode undangan wajib ada', async () => {
  const { error } = await run(registerBodySchema, {
    fullName: 'Staf Baru',
    email: 'staf@example.com',
    password: 'rahasia123',
  });
  assert.equal(error?.code, 'VALIDATION_ERROR');
  assert.ok(error.details.some((detail) => detail.field === 'inviteCode'));
});

test('transaksi: catatan opsional diterima dan dibersihkan', async () => {
  const { error, body } = await run(transactionBodySchema, {
    items: { M1: 2 },
    paymentMethod: '  QRIS ',
    notes: '  Less ice  ',
  });

  assert.equal(error, undefined);
  assert.equal(body.paymentMethod, 'QRIS');
  assert.equal(body.notes, 'Less ice');
});

test('transaksi: field asing ditolak', async () => {
  const { error } = await run(transactionBodySchema, {
    items: { M1: 1 },
    paymentMethod: 'Tunai',
    note: 'tidak dikenal',
  });
  assert.equal(error?.code, 'VALIDATION_ERROR');
});
