import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChartNoAxesCombined, LoaderCircle, TrendingDown } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { getBudgetVsActual, getCategoryBreakdown } from '@/services/analyticsService'
import { getActiveCycle, listCycles } from '@/services/cycleService'

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
})

function formatAmount(amount) {
  return currencyFormatter.format((Number(amount) || 0) / 100)
}

function errorText(error) {
  return error?.response?.data?.msg || 'The analysis service is currently unavailable.'
}

export default function AnalysisPage() {
  const [selectedCycleId, setSelectedCycleId] = useState('')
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
  const resolvedCycleId = selectedCycleId || String(
    activeCycle?.id || cycles.find((cycle) => cycle.status === 'active')?.id || cycles[0]?.id || '',
  )
  const selectedCycle = cycles.find((cycle) => String(cycle.id) === resolvedCycleId)
  const breakdownQuery = useQuery({
    queryKey: ['analytics', 'category-breakdown', resolvedCycleId],
    queryFn: () => getCategoryBreakdown(resolvedCycleId),
    enabled: Boolean(resolvedCycleId),
  })
  const budgetQuery = useQuery({
    queryKey: ['analytics', 'budget-vs-actual', resolvedCycleId],
    queryFn: () => getBudgetVsActual(resolvedCycleId),
    enabled: Boolean(resolvedCycleId),
  })

  const breakdown = breakdownQuery.data?.data ?? []
  const budgets = budgetQuery.data?.data ?? []
  const totalSpent = breakdown.reduce((sum, item) => sum + (Number(item.amount_spent) || 0), 0)
  const totalAllocated = budgets.reduce((sum, item) => sum + (Number(item.allocated) || 0), 0)

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Analysis</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Understand category spending and compare planned budgets with actual expenses.
          </p>
        </div>
        <Label className="flex items-center gap-2">
          <span className="text-sm">Salary cycle</span>
          <select
            className="h-11 min-w-48 rounded-lg border border-input bg-background px-3 text-sm"
            value={resolvedCycleId}
            onChange={(event) => setSelectedCycleId(event.target.value)}
            disabled={cyclesQuery.isPending || cycles.length === 0}
          >
            {cycles.length === 0 && <option value="">No cycles available</option>}
            {cycles.map((cycle) => (
              <option key={cycle.id} value={cycle.id}>{cycle.name} ({cycle.status})</option>
            ))}
          </select>
        </Label>
      </header>

      {cyclesQuery.isError && (
        <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
          {errorText(cyclesQuery.error)}
        </p>
      )}
      {!cyclesQuery.isPending && !cyclesQuery.isError && cycles.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <ChartNoAxesCombined className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No cycle data to analyze</p>
            <p className="text-sm text-muted-foreground">Create a salary cycle and record categorized transactions first.</p>
          </CardContent>
        </Card>
      )}

      {selectedCycle && (
        <>
          <section className="grid gap-3 sm:grid-cols-2">
            <Card>
              <CardContent className="flex items-center justify-between gap-3 py-5">
                <div>
                  <p className="text-sm text-muted-foreground">Recorded spending</p>
                  <p className="mt-1 text-xl font-semibold">{formatAmount(totalSpent)}</p>
                </div>
                <TrendingDown className="size-5 text-muted-foreground" aria-hidden="true" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between gap-3 py-5">
                <div>
                  <p className="text-sm text-muted-foreground">Allocated across categories</p>
                  <p className="mt-1 text-xl font-semibold">{formatAmount(totalAllocated)}</p>
                </div>
                <ChartNoAxesCombined className="size-5 text-muted-foreground" aria-hidden="true" />
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <h2 className="font-semibold">Spending by category</h2>
                <p className="text-sm text-muted-foreground">{selectedCycle.name} · share of total cycle expenses</p>
              </CardHeader>
              <CardContent className="space-y-4">
                {breakdownQuery.isPending && (
                  <div className="flex items-center gap-2 py-5 text-sm text-muted-foreground">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Loading category analysis…
                  </div>
                )}
                {breakdownQuery.isError && (
                  <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{errorText(breakdownQuery.error)}</p>
                )}
                {!breakdownQuery.isPending && !breakdownQuery.isError && breakdown.length === 0 && (
                  <p className="py-5 text-sm text-muted-foreground">No categorized expenses in this cycle yet.</p>
                )}
                {breakdown.map((item) => {
                  const percentage = Math.max(0, Math.min(100, Number(item.percent_of_expense) || 0))
                  return (
                    <div key={item.category_id} className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium">{item.category_name}</span>
                        <span className="shrink-0">{formatAmount(item.amount_spent)} · {percentage.toFixed(1)}%</span>
                      </div>
                      <div
                        className="h-2 overflow-hidden rounded-full bg-muted"
                        role="progressbar"
                        aria-label={`${item.category_name} share of expenses`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={percentage}
                      >
                        <div className="h-full rounded-full bg-primary" style={{ width: `${percentage}%` }} />
                      </div>
                      <p className={`text-xs ${item.over_budget ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {item.over_budget ? 'Over budget' : 'Allocated'} · {formatAmount(item.allocated)}
                      </p>
                    </div>
                  )
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <h2 className="font-semibold">Budget vs actual</h2>
                <p className="text-sm text-muted-foreground">Planned allocation compared with expenses recorded.</p>
              </CardHeader>
              <CardContent className="space-y-3">
                {budgetQuery.isPending && (
                  <div className="flex items-center gap-2 py-5 text-sm text-muted-foreground">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Loading budget comparison…
                  </div>
                )}
                {budgetQuery.isError && (
                  <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{errorText(budgetQuery.error)}</p>
                )}
                {!budgetQuery.isPending && !budgetQuery.isError && budgets.length === 0 && (
                  <p className="py-5 text-sm text-muted-foreground">No budget allocations are set for this cycle.</p>
                )}
                {budgets.map((item) => {
                  const allocated = Number(item.allocated) || 0
                  const spent = Number(item.actual_spent ?? item.amount_spent) || 0
                  const usedPercent = allocated > 0 ? Math.min(100, (spent / allocated) * 100) : (spent > 0 ? 100 : 0)
                  const overBudget = spent > allocated
                  return (
                    <div key={item.category_id} className="rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium">{item.category_name || 'Category'}</p>
                        <p className={`shrink-0 text-sm ${overBudget ? 'text-destructive' : 'text-muted-foreground'}`}>
                          {formatAmount(spent)} / {formatAmount(allocated)}
                        </p>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className={`h-full rounded-full ${overBudget ? 'bg-destructive' : 'bg-primary'}`}
                          style={{ width: `${usedPercent}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {overBudget ? 'Over allocation' : `${formatAmount(Math.max(0, allocated - spent))} remaining`}
                      </p>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </main>
  )
}
