import { useQuery } from '@tanstack/react-query'
import { flattenCategories } from '@/constants/transactionOptions'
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

export function useCategoriesById({ enabled = true } = {}) {
  const { data } = useCategories({ enabled })
  return new Map(flattenCategories(data?.data ?? []).map((category) => [category.id, category]))
}

export function useActiveCycle() {
  return useQuery({ queryKey: ['active-cycle'], queryFn: getActiveCycle, staleTime: 30_000 })
}
