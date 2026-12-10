import { ApiError } from '../middleware/api-error.js';

export function parsePublicId(value, prefix) {
  const match = new RegExp(`^${prefix}(\\d+)$`).exec(value);

  if (!match || BigInt(match[1]) < 1n) {
    throw new ApiError(400, 'INVALID_ID', `ID ${prefix} tidak valid.`);
  }

  return BigInt(match[1]);
}

export function formatPublicId(prefix, value) {
  return `${prefix}${value.toString()}`;
}
