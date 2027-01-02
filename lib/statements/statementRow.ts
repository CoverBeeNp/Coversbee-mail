import type { MonthlyStatement } from './statements'

// A row of monthly_statements, also as kept in month_versions.
export type StatementRow = {
  month: string
  revenue: number
  expenses: number
  profit: number
  margin_percent: number
  prev_month_revenue: number | null
  prev_month_profit: number | null
  opening_balance: number | null
  closing_balance: number
  balance_as_of: string
  return_amount: number
  category_breakdown: MonthlyStatement['categoryBreakdown']
  top_products: MonthlyStatement['topProducts']
  top_colors: MonthlyStatement['topColors']
  top_device_models: MonthlyStatement['topDeviceModels']
  generated_at: string
  notes?: string | null
}

export function statementFromRow(row: StatementRow): MonthlyStatement {
  return {
    month: row.month,
    revenue: row.revenue,
    expenses: row.expenses,
    profit: row.profit,
    marginPercent: row.margin_percent,
    prevMonthRevenue: row.prev_month_revenue,
    prevMonthProfit: row.prev_month_profit,
    openingBalance: row.opening_balance,
    closingBalance: row.closing_balance,
    balanceAsOf: row.balance_as_of,
    returnAmount: row.return_amount,
    categoryBreakdown: row.category_breakdown,
    topProducts: row.top_products,
    topColors: row.top_colors,
    topDeviceModels: row.top_device_models,
    generatedAt: row.generated_at,
    notes: row.notes ?? null,
  }
}
