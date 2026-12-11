import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../db/prisma.js';
import { ApiError } from './api-error.js';

export const SESSION_COOKIE = 'tuc_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function cookieOptions(httpOnly) {
  const sameSite = (process.env.COOKIE_SAME_SITE || (process.env.NODE_ENV === 'production' ? 'none' : 'lax')).toLowerCase();
  return {
    httpOnly,
    secure:
      process.env.NODE_ENV === 'production' ||
      sameSite === 'none' ||
      process.env.COOKIE_SECURE === 'true',
    sameSite,
    path: '/api',
  };
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(staffUserId, response) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.authSession.create({
    data: {
      staffUserId,
      tokenHash: hashSessionToken(token),
      expiresAt,
    },
  });

  response.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(true),
    expires: expiresAt,
  });

  return token;
}

export function clearSessionCookie(response) {
  response.clearCookie(SESSION_COOKIE, cookieOptions(true));
}

export function setCsrfCookie(response, nonce) {
  // Token CSRF dikembalikan lewat JSON, jadi cookie hanya menyimpan nonce dan tetap HttpOnly.
  response.cookie('tuc_csrf', nonce, {
    ...cookieOptions(true),
    maxAge: SESSION_TTL_MS,
  });
}

export async function requireAuth(request, response, next) {
  try {
    const token = request.cookies?.[SESSION_COOKIE];
    if (!token || token.length > 100) {
      throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Silakan login terlebih dahulu.');
    }

    const session = await prisma.authSession.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { staffUser: true },
    });

    if (!session || session.expiresAt <= new Date() || !session.staffUser.isActive) {
      clearSessionCookie(response);
      throw new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Sesi tidak valid atau sudah berakhir.');
    }

    request.authUser = {
      id: `U${session.staffUser.staffUserId}`,
      // Prisma mengembalikan BigInt; JSON.stringify tidak bisa menyerialisasinya.
      staffUserId: Number(session.staffUser.staffUserId),
      fullName: session.staffUser.fullName,
      email: session.staffUser.email,
      role: session.staffUser.role,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireRoles(...roles) {
  return (request, _response, next) => {
    if (!request.authUser || !roles.includes(request.authUser.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'Akun tidak memiliki akses ke fitur ini.'));
    }
    return next();
  };
}
