import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { useTheme } from 'next-themes'
import { Link } from 'react-router-dom'
import CategoryBudgetChart from '@/components/CategoryBudgetChart'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useCategoriesById } from '@/hooks/useTransactionQueries'
import { activityChartBounds, activityDayISO, activityValues, createActivityPlot, drawActivityPlot, formatActivityDay } from '@/lib/cycleActivityChart'
import { formatBudgetAmount } from '@/lib/cycleBudget'
import { getBudgetVsActual } from '@/services/analyticsService'
import { getActiveCycle, getCycleDailyActivity } from '@/services/cycleService'

function CycleActivityChart({ cycleId, plot, cumulative = false }) {
  const canvasRef = useRef(null)
  const dayInputId = useId()
  const { resolvedTheme } = useTheme()
  const [inspectedDay, setInspectedDay] = useState(null)
  const day = Math.max(plot.first, Math.min(plot.last, inspectedDay ?? plot.today))
  const { actual, planned } = activityValues(plot, day, cumulative)
  const dayLabel = formatActivityDay(day)
  const date = activityDayISO(day)
  const historyFilters = new URLSearchParams({ cycle_id: String(cycleId), from_date: date, to_date: date })

  useEffect(() => {
    const canvas = canvasRef.current
    const draw = () => drawActivityPlot(canvas, plot, day, cumulative)
    const frame = requestAnimationFrame(draw)
    const observer = new ResizeObserver(draw)
    observer.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [day, plot, cumulative, resolvedTheme])

  function inspectPointer(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const { left, right } = activityChartBounds(rect.width, rect.height)
    if (right <= left) return
    const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left - left) / (right - left)))
    setInspectedDay(plot.first + Math.round(fraction * (plot.last - plot.first)))
  }

  return (
    <figure className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2 border-chart-actual" aria-hidden="true" />
          {cumulative ? 'Actual so far' : 'Daily expenses and savings'}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-chart-planned" aria-hidden="true" />
          {cumulative ? 'Planned pace' : 'Planned per day'}
        </span>
      </div>
      <div className="min-w-0">
        <label className="sr-only" htmlFor={dayInputId}>Inspect cycle day</label>
        <input
          id={dayInputId}
          className="peer sr-only"
          type="range"
          min={plot.first}
          max={plot.last}
          value={day}
          aria-valuetext={`${dayLabel}, actual ${formatBudgetAmount(actual)}, planned ${formatBudgetAmount(planned)}`}
          onChange={(event) => setInspectedDay(event.target.valueAsNumber)}
        />
        <canvas
          ref={canvasRef}
          className="block h-52 w-full touch-pan-y rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-ring sm:h-64"
          aria-hidden="true"
          onPointerDown={inspectPointer}
          onPointerMove={(event) => {
            if (event.pointerType === 'mouse') inspectPointer(event)
          }}
        />
      </div>
      <figcaption className="rounded-lg bg-muted/50 px-3 py-3 text-sm">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Day</dt>
            <dd className="mt-1 font-medium">{dayLabel}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{cumulative ? 'Actual so far' : 'Expenses and savings'}</dt>
            <dd className="mt-1 font-semibold tabular-nums [overflow-wrap:anywhere]">{formatBudgetAmount(actual)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{cumulative ? 'Planned to this day' : 'Planned'}</dt>
            <dd className="mt-1 font-semibold tabular-nums">{formatBudgetAmount(planned)}</dd>
          </div>
        </dl>
        {!cumulative && day <= plot.today && (
          <Link className="mt-2 inline-flex min-h-11 items-center gap-2 font-medium text-foreground underline-offset-4 hover:underline" to={`/transactions/history?${historyFilters}`}>
            View transactions for {dayLabel}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </figcaption>
    </figure>
  )
}

export default function ActiveCycleActivity() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  const activeCycleQuery = useQuery({
    queryKey: ['active-cycle'],
    queryFn: getActiveCycle,
    staleTime: 30_000,
  })
  const cycle = activeCycleQuery.data?.data
  const activityQuery = useQuery({
    queryKey: ['transactions', 'daily-activity', cycle?.id, timezone],
    queryFn: () => getCycleDailyActivity(cycle.id, timezone),
    enabled: Boolean(cycle?.id),
    staleTime: 30_000,
  })
  const categoryQuery = useQuery({
    queryKey: ['analytics', 'budget-vs-actual', cycle?.id],
    queryFn: () => getBudgetVsActual(cycle.id),
    enabled: Boolean(cycle?.id),
    staleTime: 30_000,
  })
  const categoriesById = useCategoriesById({ enabled: Boolean(cycle?.id) })
  const activity = activityQuery.data?.data
  const plot = useMemo(() => cycle && activity ? createActivityPlot(cycle, activity) : null, [cycle, activity])
  const error = activeCycleQuery.error ?? activityQuery.error
  const leftInPlan = plot ? cycle.total_allocated - plot.totalOutflow : 0

  return (
    <>
      <Card className="min-w-0 md:col-span-2">
        <CardHeader>
          <h2 className="text-lg font-semibold tracking-tight">Active cycle · Budget vs actual</h2>
          {cycle && <p className="text-sm text-muted-foreground">{cycle.name}</p>}
        </CardHeader>
        <CardContent className="space-y-4">
          {cycle && (
            <dl className="grid grid-cols-3 gap-2">
              <div className="min-w-0 rounded-lg border p-2 sm:p-3">
                <dt className="text-xs text-muted-foreground">Allocated</dt>
                <dd className="mt-1 break-words text-sm font-semibold tabular-nums sm:text-xl">{formatBudgetAmount(cycle.total_allocated)}</dd>
              </div>
              <div className="min-w-0 rounded-lg border bg-muted p-2 sm:p-3">
                <dt className="text-xs text-muted-foreground">Actual so far</dt>
                <dd className="mt-1 break-words text-sm font-semibold tabular-nums sm:text-xl">{formatBudgetAmount(plot?.totalOutflow ?? null)}</dd>
              </div>
              <div className="min-w-0 rounded-lg border p-2 sm:p-3">
                <dt className="text-xs text-muted-foreground">Unallocated</dt>
                <dd className="mt-1 break-words text-sm font-semibold tabular-nums sm:text-xl">{formatBudgetAmount(cycle.unallocated)}</dd>
              </div>
            </dl>
          )}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error.response?.data?.msg || 'Unable to load active cycle activity.'}
            </p>
          ) : activeCycleQuery.isPending || (cycle && activityQuery.isPending) ? (
            <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading cycle activity…
            </p>
          ) : cycle && plot ? (
            <>
              <p className={`text-sm ${leftInPlan < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                <span className="font-semibold tabular-nums">{formatBudgetAmount(Math.abs(leftInPlan))}</span>{' '}
                {leftInPlan < 0 ? 'over the plan' : 'left in the plan'}
              </p>
              <CycleActivityChart key={cycle.id} cycleId={cycle.id} plot={plot} cumulative />
            </>
          ) : (
            <p className="py-3 text-sm text-muted-foreground">
              Start a salary cycle to see budget activity.{' '}
              <Link to="/cycles" className="font-medium text-selection underline underline-offset-4">Go to salary cycles</Link>
            </p>
          )}
        </CardContent>
      </Card>
      {cycle && <CategoryBudgetChart query={categoryQuery} cycleName={cycle.name} categoriesById={categoriesById} className="min-w-0 md:col-span-2" />}
      {cycle && plot && (
        <Card className="min-w-0 md:col-span-2">
          <CardHeader>
            <h2 className="text-lg font-semibold tracking-tight">Daily transactions</h2>
          </CardHeader>
          <CardContent>
            <CycleActivityChart key={cycle.id} cycleId={cycle.id} plot={plot} />
          </CardContent>
        </Card>
      )}
    </>
  )
}
