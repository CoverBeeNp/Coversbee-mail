import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { listRepayments } from '@/lib/expenses/repayments'
import { bankTiming, isAdCost, type AdCostRow, type BankTiming, type PaidExpense } from './paidBy'

// Service role: call only after requireUser().
export async function loadTiming(supabase: SupabaseClient): Promise<BankTiming> {
  const [expenses, repayments] = await Promise.all([
    fetchAllRows<Omit<PaidExpense, 'isAd'> & AdCostRow>(supabase, 'expenses', 'id, amount, expense_date, paid_by, paid_to, note, category:expense_categories(name)', 'expense_date'),
    listRepayments(),
  ])
  return bankTiming(expenses.map((e) => ({ ...e, isAd: isAdCost(e) })), repayments)
}
