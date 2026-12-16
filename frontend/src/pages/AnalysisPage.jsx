import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChartNoAxesCombined, LoaderCircle } from 'lucide-react'
import CategoryBudgetChart from '@/components/CategoryBudgetChart'
import CategoryMark from '@/components/CategoryMark'
import ClosedCycleComparison from '@/components/ClosedCycleComparison'
import PageHeader from '@/components/PageHeader'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { useCategoriesById } from '@/hooks/useTransactionQueries'
import { formatBudgetAmount } from '@/lib/cycleBudget'
import { getBudgetVsActual } from '@/services/analyticsService'
import { getActiveCycle, listCycles } from '@/services/cycleService'

export default function AnalysisPage() {
  const [selectedCycleId, setSelectedCycleId] = useState(0)
  const cyclesQuery = useQuery({
    queryKey: ['cycles', 'all'],
    queryFn: () => listCycles({ perPage: 100 }),
    staleTime: 30_000,
  })
  const activeCycleQuery = useQuery({
    queryKey: ['active-cycle'],
    queryFn: getActiveCycle,
    staleTime: 30_000,
  })
  const cycles = cyclesQuery.data?.data ?? []
  const activeCycle = activeCycleQuery.data?.data
  const cycleId = selectedCycleId || activeCycle?.id || cycles.find((cycle) => cycle.status === 'active')?.id || cycles[0]?.id
  const selectedCycle = cycles.find((cycle) => cycle.id === cycleId) ?? (activeCycle?.id === cycleId ? activeCycle : null)
  const budgetQuery = useQuery({
    queryKey: ['analytics', 'budget-vs-actual', cycleId],
    queryFn: () => getBudgetVsActual(cycleId),
    enabled: Boolean(cycleId),
    staleTime: 30_000,
  })
  const categoriesById = useCategoriesById({ enabled: Boolean(cycleId) })
  const budgets = budgetQuery.data?.data ?? []
  const totalSpent = budgets.reduce((sum, row) => sum + row.expenses, 0)
  const totalAllocated = budgets.reduce((sum, row) => sum + row.allocated, 0)
  const expenseRows = budgets.filter((row) => row.expenses > 0).sort((a, b) => b.expenses - a.expenses)

  return (
    <main className="finance-page">
      <PageHeader icon={ChartNoAxesCombined} title="Analysis" description="Review spending by category and compare salary cycles." action={cycles.length > 0 && (
          <Label className="flex w-full items-center gap-2 sm:w-auto">
            <span className="text-sm">Salary cycle</span>
            <select
              className="finance-select w-auto flex-1 sm:w-52"
              value={cycleId ?? ''}
              onChange={(event) => setSelectedCycleId(Number(event.target.value))}
            >
              {activeCycle && !cycles.some((cycle) => cycle.id === activeCycle.id) && (
                <option value={activeCycle.id}>{activeCycle.name} (active)</option>
              )}
              {cycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>{cycle.name} ({cycle.status})</option>
              ))}
            </select>
          </Label>
      )} />

      {cyclesQuery.isError && (
        <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
          {cyclesQuery.error.response?.data?.msg || 'Unable to load salary cycles.'}
        </p>
      )}
      {!selectedCycle && !cyclesQuery.isError && (cyclesQuery.isPending || activeCycleQuery.isPending ? (
        <p role="status" className="finance-status flex items-center gap-2"><LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading cycle analysis…</p>
      ) : (
        <p className="finance-status">Create a salary cycle to see category analysis.</p>
      ))}

      {selectedCycle && (
        <>
          <section className="grid grid-cols-2 gap-2 sm:gap-3" aria-label="Selected cycle totals">
            <Card>
              <CardContent>
                <p className="text-sm text-muted-foreground">Recorded expenses</p>
                <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-2xl">{formatBudgetAmount(budgetQuery.isSuccess ? totalSpent : null)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <p className="text-sm text-muted-foreground">Allocated across categories</p>
                <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-2xl">{formatBudgetAmount(budgetQuery.isSuccess ? totalAllocated : null)}</p>
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <CategoryBudgetChart query={budgetQuery} cycleName={selectedCycle.name} categoriesById={categoriesById} className="min-w-0" />
            {budgetQuery.isSuccess && (
              <Card>
                <CardHeader>
                  <h2 className="text-lg font-semibold tracking-tight">Spending by category</h2>
                  <p className="text-sm text-muted-foreground">{selectedCycle.name} · share of cycle expenses</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {expenseRows.length === 0 && <p className="py-3 text-sm text-muted-foreground">No expenses in this cycle.</p>}
                  {expenseRows.map((row) => {
                    const percentage = row.expenses * 100 / totalSpent
                    const name = row.category_name || (row.category_id ? `Category #${row.category_id}` : 'Uncategorized')
                    const category = categoriesById.get(row.category_id)
                    return (
                      <div key={row.category_id ?? 'uncategorized'} className="space-y-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                          <span className="flex min-w-0 items-center gap-2 font-medium">
                            {category && <CategoryMark category={category} />}
                            <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
                          </span>
                          <span className="text-muted-foreground tabular-nums">{formatBudgetAmount(row.expenses)} · {percentage.toFixed(1)}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-chart-track" aria-hidden="true">
                          <div className="h-full rounded-full bg-chart-actual" style={{ width: `${percentage}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            )}
          </section>
        </>
      )}
      <ClosedCycleComparison />
    </main>
  )
}
