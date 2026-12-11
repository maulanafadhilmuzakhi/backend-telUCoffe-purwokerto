import { ApiError } from './api-error.js';
import { SESSION_COOKIE } from './auth-session.js';
import { verifyCsrfToken } from '../utils/csrf-token.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfProtection(request, _response, next) {
  if (safeMethods.has(request.method)) return next();

  const cookieNonce = request.cookies?.tuc_csrf;
  const headerToken = request.get('x-csrf-token');
  if (!cookieNonce || !headerToken) {
    return next(new ApiError(403, 'CSRF_TOKEN_REQUIRED', 'Token keamanan request tidak ditemukan.'));
  }

  const valid = verifyCsrfToken(cookieNonce, headerToken, request.cookies?.[SESSION_COOKIE]);
  if (!valid) {
    return next(new ApiError(403, 'CSRF_TOKEN_INVALID', 'Token keamanan request tidak valid.'));
  }

  return next();
}
