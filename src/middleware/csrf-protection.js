import { timingSafeEqual } from 'node:crypto';
import { ApiError } from './api-error.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfProtection(request, _response, next) {
  if (safeMethods.has(request.method)) return next();

  const cookieToken = request.cookies?.tuc_csrf;
  const headerToken = request.get('x-csrf-token');
  if (!cookieToken || !headerToken) {
    return next(new ApiError(403, 'CSRF_TOKEN_REQUIRED', 'Token keamanan request tidak ditemukan.'));
  }

  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  if (cookieBuffer.length !== headerBuffer.length || !timingSafeEqual(cookieBuffer, headerBuffer)) {
    return next(new ApiError(403, 'CSRF_TOKEN_INVALID', 'Token keamanan request tidak valid.'));
  }

  return next();
}
