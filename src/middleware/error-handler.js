import { ApiError } from './api-error.js';

export function notFoundHandler(request, response, next) {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', 'Endpoint tidak ditemukan.'));
}

export function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    return next(error);
  }

  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'Terjadi kesalahan pada server.';
  let details;

  if (error instanceof ApiError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Format JSON request tidak valid.';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Ukuran request terlalu besar.';
  } else if (error.code === 'P2002') {
    statusCode = 409;
    code = 'RESOURCE_CONFLICT';
    message = 'Data bertabrakan dengan data yang sudah ada.';
  } else if (error.code === 'P2025') {
    statusCode = 404;
    code = 'RESOURCE_NOT_FOUND';
    message = 'Data tidak ditemukan.';
  } else if (error.code === 'P2034') {
    statusCode = 409;
    code = 'TRANSACTION_CONFLICT';
    message = 'Data berubah bersamaan. Silakan kirim ulang pesanan.';
  } else {
    console.error(error);
  }

  return response.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}
