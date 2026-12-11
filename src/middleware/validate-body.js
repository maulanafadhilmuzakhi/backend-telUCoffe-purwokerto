import { ApiError } from './api-error.js';

export function validateBody(schema) {
  return (request, response, next) => {
    // convert: true agar .trim()/.lowercase() pada skema benar-benar mengubah nilai,
    // bukan sekadar menjadi aturan validasi yang menolak input mixed-case.
    const { error, value } = schema.validate(request.body, {
      abortEarly: false,
      convert: true,
    });

    if (error) {
      const details = error.details.map((item) => ({
        field: item.path.join('.'),
        message: item.message,
      }));

      return next(new ApiError(400, 'VALIDATION_ERROR', 'Data request tidak valid.', details));
    }

    request.body = value;
    return next();
  };
}
