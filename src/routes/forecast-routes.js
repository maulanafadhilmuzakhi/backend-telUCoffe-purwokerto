import { Router } from 'express';
import { ApiError } from '../middleware/api-error.js';
import { requireRoles } from '../middleware/auth-session.js';
import { prisma } from '../db/prisma.js';
import { buildForecastPayload, toFrontendForecast } from '../utils/forecast-mapper.js';

const router = Router();

const DEFAULT_AI_BASE = 'https://asah-final-project-production.up.railway.app';
const FORECAST_PATH = '/api/ai/forecast';
const INGREDIENTS_PATH = '/api/ai/ingredients';
const HISTORY_DAYS = 14;

let cachedIngredients = null;
let cachedAt = 0;

function aiBaseUrl() {
  const configured = process.env.AI_FORECAST_URL || process.env.DS_FORECAST_URL || DEFAULT_AI_BASE;
  return configured.replace(/\/api\/ai\/forecast\/?$/, '').replace(/\/$/, '');
}

async function fetchOfficialIngredients() {
  if (cachedIngredients && Date.now() - cachedAt < 60 * 60 * 1000) return cachedIngredients;

  try {
    const response = await fetch(`${aiBaseUrl()}${INGREDIENTS_PATH}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return [];
    const data = await response.json();
    cachedIngredients = Array.isArray(data.ingredients) ? data.ingredients : [];
    cachedAt = Date.now();
    return cachedIngredients;
  } catch {
    return [];
  }
}

router.get('/', requireRoles('manager'), async (_request, response) => {
  const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000);

  const [ingredients, movements, saleItems, officialIngredients] = await Promise.all([
    prisma.ingredient.findMany({ where: { isActive: true }, orderBy: { ingredientId: 'asc' } }),
    prisma.inventoryMovement.findMany({
      where: { movementType: 'sale', createdAt: { gte: since } },
      include: { ingredient: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.saleItem.findMany({
      where: { sale: { soldAt: { gte: since } } },
      include: { sale: true },
      orderBy: { saleItemId: 'asc' },
    }),
    fetchOfficialIngredients(),
  ]);

  const usageByDate = new Map();
  for (const movement of movements) {
    const date = movement.createdAt.toISOString().slice(0, 10);
    const key = `${date}|${movement.ingredientId}`;
    const usedAmount = Math.abs(Number(movement.quantityDelta.toString()));
    const previous = usageByDate.get(key);
    usageByDate.set(
      key,
      previous
        ? { ...previous, usedAmount: previous.usedAmount + usedAmount }
        : { date, name: movement.ingredient.name, usedAmount },
    );
  }

  const payload = buildForecastPayload({
    ingredients: ingredients.map((ingredient) => ({
      name: ingredient.name,
      currentStock: Number(ingredient.currentStock.toString()),
    })),
    dailyUsages: [...usageByDate.values()],
    transactions: saleItems.map((item) => ({
      timestamp: item.sale.soldAt.toISOString(),
      menuName: item.menuNameSnapshot,
      qty: item.quantity,
    })),
    officialIngredients,
    days: 6,
  });

  const url = process.env.AI_FORECAST_URL || `${aiBaseUrl()}${FORECAST_PATH}`;
  let upstream;
  try {
    upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new ApiError(504, 'FORECAST_TIMEOUT', 'Layanan AI forecasting tidak merespons tepat waktu.');
    }
    throw new ApiError(502, 'FORECAST_SERVICE_ERROR', 'Layanan AI forecasting tidak dapat dihubungi.');
  }

  const aiResponse = await upstream.json().catch(() => ({}));
  if (!upstream.ok || aiResponse.status !== 'success' || !Array.isArray(aiResponse.data)) {
    throw new ApiError(502, 'INVALID_FORECAST_RESPONSE', 'Format respons layanan AI forecasting tidak sesuai.', {
      upstream_status: upstream.status,
    });
  }

  response.json({ success: true, ...toFrontendForecast(aiResponse) });
});

export default router;
