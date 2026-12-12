// Nama bahan di database Full-Stack tidak selalu sama dengan nama resmi di AI service.
// Pemetaan ini menyamakan ID di payload dengan GET /api/ai/ingredients.
export const INGREDIENT_ALIASES = {
  'Biji Kopi Arabika': 'Kopi',
  'Susu UHT Full Cream': 'Susu',
  'Sirup Gula Aren': 'Palm Sugar',
  'Bubuk Matcha Ceremonial': 'Bubuk Matcha',
  'Cokelat Belgian': 'Bubuk Chocolate',
};

export function resolveAiIngredient(name, officialIngredients = []) {
  const targetName = INGREDIENT_ALIASES[name] || name;
  const match = officialIngredients.find(
    (item) => item.ingredient_name.toLowerCase() === targetName.toLowerCase(),
  );
  return match ? { ingredient_id: match.ingredient_id, ingredient_name: name } : { ingredient_name: name };
}

export function buildForecastPayload({ ingredients, dailyUsages, transactions, officialIngredients, days = 6 }) {
  return {
    days,
    include_ai_summary: true,
    current_stocks: ingredients.map((ingredient) => ({
      current_stock: Number(ingredient.currentStock),
      ...resolveAiIngredient(ingredient.name, officialIngredients),
    })),
    recent_daily_usages: dailyUsages.map((usage) => ({
      date: usage.date,
      used_amount: Number(usage.usedAmount),
      ...resolveAiIngredient(usage.name, officialIngredients),
    })),
    recent_transactions: transactions.map((transaction) => ({
      timestamp: transaction.timestamp,
      menu_name: transaction.menuName,
      qty: transaction.qty,
    })),
  };
}

const PRIORITY_MAP = {
  CRITICAL: 'HIGH',
  WARNING: 'MEDIUM',
  SAFE: 'SAFE',
};

const BADGE_MAP = {
  CRITICAL: 'KRITIS',
  WARNING: 'MENIPIS',
  SAFE: 'AMAN',
};

const ALERT_ORDER = { CRITICAL: 0, WARNING: 1, SAFE: 2 };

const round = (value) => Math.round(Number(value || 0) * 100) / 100;

const shortName = (name) => (name.length > 11 ? `${name.slice(0, 10)}…` : name);

export function toFrontendForecast(aiResponse) {
  const items = Array.isArray(aiResponse.data) ? aiResponse.data : [];
  const trendById = new Map(
    (aiResponse.monthly_trend_data || []).map((item) => [item.ingredient_id, item]),
  );

  const ranked = [...items].sort(
    (a, b) =>
      (ALERT_ORDER[a.alert_status] ?? 3) - (ALERT_ORDER[b.alert_status] ?? 3) ||
      (b.recommended_restock || 0) - (a.recommended_restock || 0),
  );
  const focus = ranked.slice(0, 3);

  const series = [];
  for (const item of focus) {
    const trend = trendById.get(item.ingredient_id);
    if (trend && Number(trend.prev_month_daily_avg) > 0) {
      series.push({
        day: shortName(item.ingredient_name),
        value: round(trend.prev_month_daily_avg),
        type: 'historical',
        unit: item.unit || 'gr/ml',
      });
    }
    series.push({
      day: shortName(item.ingredient_name),
      value: round(item.predicted_daily_usage),
      type: 'predicted',
      unit: item.unit || 'gr/ml',
    });
  }

  const recommendations = ranked
    .filter((item) => item.alert_status !== 'SAFE' || Number(item.recommended_restock) > 0)
    .slice(0, 5)
    .map((item) => ({
      id: `REC-${item.ingredient_id}`,
      ingredientName: item.ingredient_name,
      priority: PRIORITY_MAP[item.alert_status] || 'SAFE',
      badge: BADGE_MAP[item.alert_status] || 'AMAN',
      message: `Sisa ±${item.days_until_empty ?? '?'} hari (${round(item.current_stock)} ${item.unit}), pemakaian ±${round(item.predicted_daily_usage)} ${item.unit}/hari.`,
      actionText:
        Number(item.recommended_restock) > 0
          ? `Restock +${item.recommended_restock} ${item.unit}`
          : 'Belum perlu restock',
    }));

  if (recommendations.length === 0 && ranked.length > 0) {
    const item = ranked[0];
    recommendations.push({
      id: `REC-${item.ingredient_id}`,
      ingredientName: item.ingredient_name,
      priority: 'SAFE',
      badge: 'AMAN',
      message: `Stok cukup untuk ±${item.days_until_empty ?? '?'} hari.`,
      actionText: 'Belum perlu restock',
    });
  }

  return {
    chartTitle: 'Prakiraan Pemakaian Bahan Baku (AI Real-Time)',
    chartSubtitle: `${aiResponse.model_used || 'Model AI'} · ${aiResponse.forecast_days || 6} hari kerja · ${
      aiResponse.data_source_mode === 'hybrid_realtime' ? 'stok & transaksi DB terbaru' : 'baseline historis'
    }`,
    series,
    recommendations,
    aiSummary: aiResponse.ai_recommendation || '',
    insights: aiResponse.transaction_insights || null,
    meta: {
      generatedAt: aiResponse.generated_at,
      dataSourceMode: aiResponse.data_source_mode,
      modelUsed: aiResponse.model_used,
      forecastDays: aiResponse.forecast_days,
      monthlyTrendPeriod: aiResponse.monthly_trend_period,
      updatesApplied: aiResponse.realtime_updates_applied,
    },
  };
}
