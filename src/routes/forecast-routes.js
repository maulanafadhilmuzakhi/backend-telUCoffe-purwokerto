import { Router } from 'express';
import Joi from 'joi';
import { ApiError } from '../middleware/api-error.js';
import { requireRoles } from '../middleware/auth-session.js';

const router = Router();

const forecastResponseSchema = Joi.object({
  chartTitle: Joi.string().required(),
  chartSubtitle: Joi.string().required(),
  series: Joi.array()
    .items(
      Joi.object({
        day: Joi.string().required(),
        value: Joi.number().min(0).required(),
        type: Joi.string().valid('historical', 'predicted').required(),
      }).unknown(true),
    )
    .required(),
  recommendations: Joi.array()
    .items(
      Joi.object({
        id: Joi.string().required(),
        ingredientName: Joi.string().required(),
        priority: Joi.string().valid('HIGH', 'MEDIUM', 'SAFE').required(),
        badge: Joi.string().required(),
        message: Joi.string().required(),
        actionText: Joi.string().required(),
      }).unknown(true),
    )
    .required(),
}).unknown(true);

router.get('/', requireRoles('manager'), async (_request, response) => {
  const forecastUrl = process.env.DS_FORECAST_URL;
  if (!forecastUrl) {
    throw new ApiError(503, 'FORECAST_NOT_CONFIGURED', 'Layanan prediksi stok belum dikonfigurasi.');
  }

  let forecast;
  try {
    const upstream = await fetch(forecastUrl, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });

    if (!upstream.ok) {
      throw new ApiError(502, 'FORECAST_SERVICE_ERROR', 'Layanan prediksi stok sedang bermasalah.');
    }

    forecast = await upstream.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new ApiError(504, 'FORECAST_TIMEOUT', 'Layanan prediksi stok tidak merespons tepat waktu.');
    }
    throw new ApiError(502, 'FORECAST_SERVICE_ERROR', 'Layanan prediksi stok tidak dapat dihubungi.');
  }

  const { error, value } = forecastResponseSchema.validate(forecast, {
    abortEarly: false,
    convert: false,
  });

  if (error) {
    throw new ApiError(
      502,
      'INVALID_FORECAST_RESPONSE',
      'Format respons layanan prediksi stok tidak sesuai.',
      error.details.map((item) => ({ field: item.path.join('.'), message: item.message })),
    );
  }

  response.json(value);
});

export default router;
