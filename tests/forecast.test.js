import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildForecastPayload,
  resolveAiIngredient,
  toFrontendForecast,
} from '../src/utils/forecast-mapper.js';

const official = [
  { ingredient_id: 1, ingredient_name: 'Susu', unit: 'gr/ml' },
  { ingredient_id: 2, ingredient_name: 'Kopi', unit: 'gr/ml' },
];

test('alias bahan Full-Stack dipetakan ke ID resmi AI', () => {
  assert.deepEqual(resolveAiIngredient('Biji Kopi Arabika', official), {
    ingredient_id: 2,
    ingredient_name: 'Biji Kopi Arabika',
  });
  assert.deepEqual(resolveAiIngredient('Susu UHT Full Cream', official), {
    ingredient_id: 1,
    ingredient_name: 'Susu UHT Full Cream',
  });
});

test('bahan tanpa padanan tetap dikirim berdasarkan nama', () => {
  assert.deepEqual(resolveAiIngredient('Cokelat Belgian', official), {
    ingredient_name: 'Cokelat Belgian',
  });
});

test('payload real-time berisi stok, pemakaian harian, dan transaksi', () => {
  const payload = buildForecastPayload({
    ingredients: [{ name: 'Biji Kopi Arabika', currentStock: 2414 }],
    dailyUsages: [{ date: '2026-12-11', name: 'Susu UHT Full Cream', usedAmount: 300 }],
    transactions: [{ timestamp: '2026-12-11T10:15:00', menuName: 'Iced Americano', qty: 2 }],
    officialIngredients: official,
    days: 6,
  });

  assert.equal(payload.days, 6);
  assert.equal(payload.include_ai_summary, true);
  assert.deepEqual(payload.current_stocks[0], { current_stock: 2414, ingredient_id: 2, ingredient_name: 'Biji Kopi Arabika' });
  assert.equal(payload.recent_daily_usages[0].ingredient_id, 1);
  assert.equal(payload.recent_transactions[0].menu_name, 'Iced Americano');
});

test('respons AI diubah ke bentuk yang dipakai frontend', () => {
  const result = toFrontendForecast({
    status: 'success',
    model_used: 'Linear Regression',
    forecast_days: 6,
    data_source_mode: 'hybrid_realtime',
    ai_recommendation: 'Ringkasan Gemini',
    transaction_insights: { peak_hours_wib: ['10:00'] },
    realtime_updates_applied: { stocks_updated: 5 },
    data: [
      {
        ingredient_id: 1,
        ingredient_name: 'Susu',
        unit: 'gr/ml',
        current_stock: 450,
        predicted_daily_usage: 3231.61,
        days_until_empty: 0.9,
        recommended_restock: 20268,
        alert_status: 'CRITICAL',
      },
      {
        ingredient_id: 2,
        ingredient_name: 'Kopi',
        unit: 'gr/ml',
        current_stock: 2414,
        predicted_daily_usage: 2168.37,
        days_until_empty: 1.1,
        recommended_restock: 13613,
        alert_status: 'WARNING',
      },
    ],
    monthly_trend_data: [
      { ingredient_id: 1, prev_month_daily_avg: 2408.8 },
    ],
  });

  assert.equal(result.series.some((item) => item.type === 'historical'), true);
  assert.equal(result.series.some((item) => item.type === 'predicted'), true);
  assert.equal(result.series[0].unit, 'gr/ml');
  assert.equal(result.recommendations.length, 2);
  assert.equal(result.recommendations[0].priority, 'HIGH');
  assert.equal(result.recommendations[0].badge, 'KRITIS');
  assert.equal(result.aiSummary, 'Ringkasan Gemini');
  assert.equal(result.meta.dataSourceMode, 'hybrid_realtime');
});
