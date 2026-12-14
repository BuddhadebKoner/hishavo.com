import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { formatBudgetAmount } from '@/lib/cycleBudget'
import { listCycles } from '@/services/cycleService'

const pageSize = 6
const series = [
  { field: 'total_income', label: 'Income', color: 'bg-foreground' },
  { field: 'total_expense', label: 'Expenses', color: 'bg-foreground/65' },
  { field: 'total_savings', label: 'Net savings', color: 'bg-foreground/35' },
]
const compactAmount = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1,
})

export default function ClosedCycleComparison() {
  const [page, setPage] = useState(1)
  const cycleQuery = useQuery({
    queryKey: ['cycles', 'closed-comparison', page],
    queryFn: () => listCycles({ status: 'closed', page, perPage: pageSize }),
    staleTime: 30_000,
  })
  const cycles = [...(cycleQuery.data?.data ?? [])].reverse()
  const totalPages = Math.ceil((cycleQuery.data?.meta?.total ?? 0) / pageSize)
  const values = cycles.flatMap((cycle) => cycle.summary ? series.map(({ field }) => cycle.summary[field]) : [])
  const top = Math.max(1, ...values)
  const bottom = Math.min(0, ...values)
  const range = top - bottom
  const baseline = top * 100 / range

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold tracking-tight">Completed cycle comparison</h2>
      </CardHeader>
      <CardContent className="space-y-4">
        {cycleQuery.isPending ? (
          <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading completed cycles…
          </p>
        ) : cycleQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {cycleQuery.error.response?.data?.msg || 'Unable to load completed cycles.'}
          </p>
        ) : cycles.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">Close a salary cycle to start comparing completed cycles.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
              {series.map(({ field, label, color }) => (
                <span key={field} className="inline-flex items-center gap-2">
                  <span className={`size-2 rounded-full ${color}`} aria-hidden="true" />
                  {label}
                </span>
              ))}
            </div>
            <div className="overflow-x-auto overscroll-x-contain pb-2" tabIndex={0} role="region" aria-label="Cycle comparison chart">
              <ul className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cycles.length}, minmax(8rem, 1fr))` }}>
                {cycles.map((cycle) => (
                  <li key={cycle.id} className="min-w-0">
                    {cycle.summary ? (
                      <div className="relative h-40 rounded-lg bg-muted/35 px-3">
                        <div aria-hidden="true" className="absolute inset-x-0 border-t border-border" style={{ top: `${baseline}%` }} />
                        <dl className="grid h-full grid-cols-3 gap-2">
                          {series.map(({ field, label, color }) => {
                            const value = cycle.summary[field]
                            return (
                              <div className="relative" key={field}>
                                <dt className="sr-only">{label}</dt>
                                <dd className="sr-only">{formatBudgetAmount(value)}</dd>
                                <span
                                  aria-hidden="true"
                                  className={`absolute inset-x-0 mx-auto max-w-10 rounded-sm ${color}`}
                                  style={{ top: `${(top - Math.max(value, 0)) * 100 / range}%`, height: `${Math.abs(value) * 100 / range}%` }}
                                />
                              </div>
                            )
                          })}
                        </dl>
                      </div>
                    ) : (
                      <p className="flex h-40 items-center justify-center rounded-lg bg-muted/35 p-3 text-center text-xs text-muted-foreground">
                        Summary unavailable
                      </p>
                    )}
                    {cycle.summary && (
                      <div className="mt-2 grid grid-cols-3 gap-1 text-center text-xs text-muted-foreground tabular-nums" aria-hidden="true">
                        {series.map(({ field, label }) => (
                          <span className="truncate" key={field} title={`${label} ${formatBudgetAmount(cycle.summary[field])}`}>
                            {compactAmount.format(cycle.summary[field] / 100)}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="mt-2 break-words text-center text-sm font-medium">{cycle.name}</p>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
        {(totalPages > 1 || page > 1) && (
          <nav className="flex flex-wrap justify-between gap-2" aria-label="Completed cycle comparison pages">
            <Button type="button" variant="outline" className="min-h-11" disabled={page >= totalPages || cycleQuery.isFetching} onClick={() => setPage(page + 1)}>Older cycles</Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={page <= 1 || cycleQuery.isFetching} onClick={() => setPage(page - 1)}>Newer cycles</Button>
          </nav>
        )}
      </CardContent>
    </Card>
  )
}
