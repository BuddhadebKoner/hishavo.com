import { LoaderCircle } from 'lucide-react'
import CategoryMark from '@/components/CategoryMark'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { formatBudgetAmount } from '@/lib/cycleBudget'

export default function CategoryBudgetChart({ query, cycleName, categoriesById, className }) {
  const rows = (query.data?.data ?? []).map((row) => ({
    ...row,
    category: categoriesById.get(row.category_id),
    actual: row.expenses + row.savings,
    left: row.allocated - row.expenses - row.savings,
  })).sort((a, b) =>
    Number(a.left >= 0) - Number(b.left >= 0) ||
    (a.left < 0 ? a.left - b.left : b.actual - a.actual) ||
    a.category_name.localeCompare(b.category_name))
  const scale = rows.reduce((max, row) => Math.max(max, row.allocated, row.actual), 1)

  return (
    <Card className={className}>
      <CardHeader>
        <h2 className="text-lg font-semibold tracking-tight">Category budget vs actual</h2>
        <p className="text-sm text-muted-foreground">{cycleName} · expenses and savings</p>
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading category budgets…
          </p>
        ) : query.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {query.error.response?.data?.msg || 'Unable to load category budgets.'}
          </p>
        ) : rows.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">No allocations or outflows in this cycle yet.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-2 w-4 rounded-full bg-chart-planned" /> Planned</span>
              <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-2 w-4 rounded-full bg-chart-actual" /> Actual</span>
            </div>
            <ul className="divide-y">
              {rows.map((row) => (
                <li key={row.category_id ?? 'uncategorized'} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                    <h3 className="flex min-w-0 items-center gap-2 font-semibold">
                      {row.category && <CategoryMark category={row.category} />}
                      <span className="min-w-0 [overflow-wrap:anywhere]">{row.category_name || (row.category_id ? `Category #${row.category_id}` : 'Uncategorized')}</span>
                    </h3>
                    <span className={`text-xs font-medium tabular-nums ${row.left < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {row.left >= 0
                        ? `${formatBudgetAmount(row.left)} left`
                        : row.allocated > 0
                          ? `${formatBudgetAmount(-row.left)} over budget`
                          : 'Unplanned outflow'}
                    </span>
                  </div>
                  <div className="space-y-1.5" aria-hidden="true">
                    <div className="h-2 overflow-hidden rounded-full bg-chart-track">
                      <div className="h-full rounded-full bg-chart-planned" style={{ width: `${row.allocated * 100 / scale}%` }} />
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-chart-track">
                      <div className={`h-full rounded-full ${row.left < 0 ? 'bg-destructive' : 'bg-chart-actual'}`} style={{ width: `${row.actual * 100 / scale}%` }} />
                    </div>
                  </div>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                    <span>Planned {formatBudgetAmount(row.allocated)}</span>
                    <span>Actual {formatBudgetAmount(row.actual)}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
