import { useQuery } from '@tanstack/react-query'
import { listAccounts } from '@/services/accountService'
import { listCategories } from '@/services/categoryService'
import { getActiveCycle } from '@/services/cycleService'
import { listTransactions } from '@/services/transactionService'

const recentFilters = { page: 1, per_page: 5 }

export function useRecentTransactions() {
  return useQuery({
    queryKey: ['transactions', recentFilters],
    queryFn: () => listTransactions(recentFilters),
    staleTime: 15_000,
  })
}

export function useAccounts() {
  return useQuery({ queryKey: ['accounts'], queryFn: listAccounts, staleTime: 30_000 })
}

export function useCategories({ enabled = true } = {}) {
  return useQuery({ queryKey: ['categories'], queryFn: () => listCategories(), enabled, staleTime: 30_000 })
}

export function useActiveCycle() {
  return useQuery({ queryKey: ['active-cycle'], queryFn: getActiveCycle, staleTime: 30_000 })
}
