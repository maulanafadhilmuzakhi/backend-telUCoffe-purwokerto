import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { prisma } from '../db/prisma.js';
import { ApiError } from '../middleware/api-error.js';
import {
  clearSessionCookie,
  createSession,
  hashSessionToken,
  requireAuth,
  setCsrfCookie,
  SESSION_COOKIE,
} from '../middleware/auth-session.js';
import { validateBody } from '../middleware/validate-body.js';
import { makeCsrfNonce, signCsrfToken } from '../utils/csrf-token.js';
import { loginBodySchema, registerBodySchema } from '../validators/api-schemas.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, response) =>
    response.status(429).json({
      success: false,
      error: { code: 'AUTH_RATE_LIMITED', message: 'Terlalu banyak percobaan. Coba lagi nanti.' },
    }),
});

// Hash dummy dipakai agar respons user tidak ditemukan tidak jauh lebih cepat.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 12);

function publicUser(user) {
  return {
    id: `U${user.staffUserId}`,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
  };
}

function issueCsrf(response, sessionToken) {
  const nonce = makeCsrfNonce();
  setCsrfCookie(response, nonce);
  return signCsrfToken(nonce, sessionToken);
}

function requireRegistrationCode(_request, _response, next) {
  if (!process.env.REGISTRATION_CODE) {
    return next(
      new ApiError(403, 'REGISTRATION_DISABLED', 'Pendaftaran ditutup. Hubungi administrator untuk mendapatkan kode undangan.'),
    );
  }
  return next();
}

function checkInviteCode(inviteCode) {
  const received = Buffer.from(inviteCode);
  const expected = Buffer.from(process.env.REGISTRATION_CODE || '');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new ApiError(403, 'INVALID_INVITE_CODE', 'Kode undangan tidak valid.');
  }
}

router.get('/csrf', (request, response) => {
  response.json({
    csrfToken: issueCsrf(response, request.cookies?.[SESSION_COOKIE]),
  });
});

router.post(
  '/register',
  authLimiter,
  requireRegistrationCode,
  validateBody(registerBodySchema),
  async (request, response) => {
    checkInviteCode(request.body.inviteCode);

    if (Buffer.byteLength(request.body.password, 'utf8') > 72) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Password maksimal 72 byte.');
    }

    const passwordHash = await bcrypt.hash(request.body.password, 12);
    let user;
    try {
      user = await prisma.staffUser.create({
        data: {
          fullName: request.body.fullName,
          email: request.body.email,
          passwordHash,
          role: 'cashier',
        },
      });
    } catch (error) {
      if (error.code === 'P2002') {
        throw new ApiError(409, 'EMAIL_ALREADY_REGISTERED', 'Email sudah terdaftar.');
      }
      throw error;
    }

    const sessionToken = await createSession(user.staffUserId, response);
    response.status(201).json({
      success: true,
      user: publicUser(user),
      csrfToken: issueCsrf(response, sessionToken),
    });
  },
);

router.post('/login', authLimiter, validateBody(loginBodySchema), async (request, response) => {
  if (Buffer.byteLength(request.body.password, 'utf8') > 72) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Password maksimal 72 byte.');
  }

  const user = await prisma.staffUser.findUnique({ where: { email: request.body.email } });
  const passwordMatches = await bcrypt.compare(request.body.password, user?.passwordHash || DUMMY_PASSWORD_HASH);
  if (!user || !user.isActive || !passwordMatches) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email atau password salah.');
  }

  const sessionToken = await createSession(user.staffUserId, response);
  response.json({
    success: true,
    user: publicUser(user),
    csrfToken: issueCsrf(response, sessionToken),
  });
});

router.post('/logout', async (request, response) => {
  const token = request.cookies?.[SESSION_COOKIE];
  if (token && token.length <= 100) {
    await prisma.authSession.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }
  clearSessionCookie(response);
  response.json({
    success: true,
    message: 'Berhasil logout.',
    csrfToken: issueCsrf(response),
  });
});

router.get('/me', requireAuth, (request, response) => {
  response.json({ success: true, user: request.authUser });
});

export default router;
