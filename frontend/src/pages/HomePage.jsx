import { useMemo, useState } from 'react'
import { Avatar } from '@base-ui/react/avatar'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight, ArrowUp, CalendarDays, ChartPie, ChevronRight, Eye, EyeOff,
  Grid2X2, Landmark, PiggyBank, Plus, Settings, UserRound,
} from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import TransactionList from '@/components/TransactionList'
import ThemeToggle from '@/components/ThemeToggle'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { categoryIcon, transactionCategoryOptions } from '@/constants/transactionOptions'
import { useAuth } from '@/context/AuthContext'
import { useAccounts, useActiveCycle, useCategories, useRecentTransactions } from '@/hooks/useTransactionQueries'
import { createActivityPlot } from '@/lib/cycleActivityChart'
import { formatBudgetAmount, formatCycleDate } from '@/lib/cycleBudget'
import { getCycleDailyActivity } from '@/services/cycleService'

const budgetPath = '/cycles#active-budget'
const shortcuts = [
  { label: 'Accounts', to: '/accounts', Icon: Landmark },
  { label: 'Budget', to: budgetPath, Icon: ChartPie },
  { label: 'Savings', to: '/transactions/history?type=saving', Icon: PiggyBank },
  { label: 'Cycles', to: '/cycles', Icon: CalendarDays },
]
const tileClass = 'flex min-w-0 w-full flex-col items-center justify-center gap-2 whitespace-normal rounded-xl px-1 text-xs leading-tight [overflow-wrap:anywhere] motion-reduce:transition-none'
const cardClass = 'min-w-0 rounded-2xl border ring-0'
const sectionTitleClass = 'text-lg leading-tight font-semibold tracking-tight'
const textLinkClass = 'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const percentFormatter = new Intl.NumberFormat('en-IN', { style: 'percent' })
const shortCycleDate = { locale: 'en-IN', includeYear: false }
const quickCategoryLimit = 3

function summaryAmount(paise) {
  return formatBudgetAmount(paise, { trimTrailingZeros: true })
}

function LoadingBlock({ label, className }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className={`rounded-lg bg-muted motion-safe:animate-pulse ${className}`} aria-hidden="true" />
    </div>
  )
}

function ProfileAvatar() {
  return (
    <Avatar.Root className="grid size-11 shrink-0 place-items-center rounded-full bg-muted" aria-hidden="true">
      <Avatar.Fallback><UserRound className="size-5" /></Avatar.Fallback>
    </Avatar.Root>
  )
}

function BalanceCard({ accountsQuery, cycleQuery, openTransaction }) {
  const [visible, setVisible] = useState(true)
  const cycle = cycleQuery.data?.data
  const accounts = accountsQuery.data?.data ?? []
  const balance = accountsQuery.data?.summary?.total_balance
  const BalanceIcon = visible ? Eye : EyeOff

  return (
    <Card className={cardClass}>
      <CardContent className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">Total account balance</h2>
        {accountsQuery.isPending ? (
          <LoadingBlock label="Loading account balance" className="h-11 w-36" />
        ) : accountsQuery.isError ? (
          <p role="alert" className="min-h-11 text-sm text-destructive">Account balance could not be loaded.</p>
        ) : accounts.length === 0 ? (
          <Link className={textLinkClass} to="/accounts">Set up your first account <ChevronRight className="size-4" aria-hidden="true" /></Link>
        ) : (
          <div className="flex min-w-0 items-center gap-1">
            <p className="min-w-0 text-[clamp(1.875rem,8vw,2.25rem)] leading-tight font-bold tracking-tight tabular-nums [overflow-wrap:anywhere]">
              {visible ? summaryAmount(balance) : <><span aria-hidden="true">₹••••••</span><span className="sr-only">Balance hidden</span></>}
            </p>
            <Button className="size-11 text-muted-foreground" variant="ghost" size="icon" type="button" aria-label={visible ? 'Hide account balance' : 'Show account balance'} onClick={() => setVisible(!visible)}>
              <BalanceIcon className="size-5" aria-hidden="true" />
            </Button>
          </div>
        )}

        {cycleQuery.isPending ? (
          <LoadingBlock label="Loading salary cycle" className="h-5 w-3/4" />
        ) : cycleQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">Salary cycle could not be loaded.</p>
        ) : cycle ? (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            <div className="flex min-w-0 items-center gap-2 font-medium">
              <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="[overflow-wrap:anywhere]">{cycle.name}</span>
            </div>
            <p className="text-muted-foreground">
              <time dateTime={cycle.start_date}>{formatCycleDate(cycle.start_date, shortCycleDate)}</time>
              {' – '}
              <time dateTime={cycle.end_date}>{formatCycleDate(cycle.end_date, shortCycleDate)}</time>
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2"><CalendarDays className="size-4" aria-hidden="true" />No active salary cycle</span>
            <Link className={textLinkClass} to="/cycles">Manage cycles</Link>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <Button className="h-13 w-full gap-2 rounded-xl text-base dark:bg-foreground dark:hover:bg-foreground/90" type="button" aria-haspopup="dialog" onClick={(event) => openTransaction('expense', '', event.currentTarget)}>
            <Plus className="size-5" aria-hidden="true" /> Add expense
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11 w-full gap-2 rounded-xl bg-transparent dark:bg-transparent" type="button" variant="outline" aria-haspopup="dialog" onClick={(event) => openTransaction('income', '', event.currentTarget)}>
              <ArrowUp className="size-4" aria-hidden="true" /> Add income
            </Button>
            <Link className={buttonVariants({ variant: 'outline', className: 'h-11 w-full gap-2 rounded-xl bg-transparent dark:bg-transparent' })} to="/accounts#transfer">
              <ArrowLeftRight className="size-4" aria-hidden="true" /> Transfer
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ActiveBudget({ cycleQuery }) {
  const cycle = cycleQuery.data?.data
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  const needsDailyActivity = Boolean(cycle?.id) && cycle.spent_to_date == null
  const activityQuery = useQuery({
    queryKey: ['transactions', 'daily-activity', cycle?.id, timezone],
    queryFn: () => getCycleDailyActivity(cycle.id, timezone),
    enabled: needsDailyActivity,
    staleTime: 30_000,
  })
  const activity = activityQuery.data?.data
  const spent = useMemo(() => cycle?.spent_to_date ?? (
    cycle && activity ? createActivityPlot(cycle, activity).totalOutflow : null
  ), [cycle, activity])
  const activityError = needsDailyActivity && activityQuery.isError
  const allocated = cycle?.total_allocated
  const remaining = spent === null ? null : allocated - spent
  const utilization = spent !== null && allocated > 0 ? spent / allocated : null

  return (
    <Card className={cardClass}>
      <CardContent className="space-y-3">
        <div className="-mt-2 flex flex-wrap items-center justify-between gap-x-2">
          <h2 className={sectionTitleClass}>Active budget</h2>
          <Link className={textLinkClass} to={budgetPath}>View budget <ChevronRight className="size-4" aria-hidden="true" /></Link>
        </div>

        {cycleQuery.isPending || (needsDailyActivity && activityQuery.isPending) ? (
          <LoadingBlock label="Loading active budget" className="h-28" />
        ) : cycleQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">Active budget could not be loaded.</p>
        ) : !cycle ? (
          <p className="text-sm text-muted-foreground">Start a salary cycle to set a budget.</p>
        ) : (
          <>
            {activityError || remaining === null ? (
              <p role="alert" className="text-sm text-destructive">Budget activity could not be loaded.</p>
            ) : allocated === 0 ? (
              <p className="text-sm text-muted-foreground">No budget allocations yet.</p>
            ) : (
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
                <strong className="min-w-0 text-2xl leading-tight font-bold tracking-tight text-foreground tabular-nums [overflow-wrap:anywhere]">{summaryAmount(Math.abs(remaining))}</strong>
                <span className={remaining < 0 ? 'text-destructive' : undefined}>{remaining < 0 ? 'over budget' : 'remaining'}</span>
              </p>
            )}

            {utilization !== null && !activityError && (
              <div className="flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-foreground/15" role="progressbar" aria-label="Budget utilization" aria-valuenow={Math.min(100, Math.round(utilization * 100))} aria-valuetext={percentFormatter.format(utilization)}>
                  <div className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${Math.min(1, utilization) * 100}%` }} />
                </div>
                <span className="text-xs text-muted-foreground tabular-nums" aria-hidden="true">{percentFormatter.format(utilization)}</span>
              </div>
            )}

            <dl className="grid grid-cols-3 gap-2 sm:divide-x">
              {[
                ['Spent so far', activityError ? null : spent],
                ['Allocated', allocated],
                ['Unallocated', cycle.unallocated],
              ].map(([label, amount]) => (
                <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-1 sm:pr-2">
                  <dt className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{label}</dt>
                  <dd className="text-sm leading-snug font-semibold tabular-nums [overflow-wrap:anywhere]">{summaryAmount(amount)}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function recentExpenseCategories(transactions) {
  const categories = new Map()
  for (const { type, category } of transactions) {
    if (type !== 'expense' || !category?.id) continue
    const value = String(category.id)
    if (!categories.has(value)) {
      categories.set(value, { value, label: category.name, ...categoryIcon(category.icon) })
    }
    if (categories.size === quickCategoryLimit) break
  }
  return categories
}

export default function HomePage() {
  const { user } = useAuth()
  const { menuOpen, openMenu, openTransaction, openCategoryPicker, openTransactionDetails } = useOutletContext()
  const accountsQuery = useAccounts()
  const cycleQuery = useActiveCycle()
  const transactionsQuery = useRecentTransactions()
  const recentCategories = recentExpenseCategories(transactionsQuery.data?.data ?? [])
  const needsCategoryList = recentCategories.size < quickCategoryLimit && (
    !transactionsQuery.isPending || transactionsQuery.failureCount > 0
  )
  const categoriesQuery = useCategories({ enabled: needsCategoryList })
  const expenseCategories = transactionCategoryOptions(categoriesQuery.data?.data ?? [], 'expense')
  const quickCategories = [
    ...recentCategories.values(),
    ...expenseCategories.filter((option) => !recentCategories.has(option.value)),
  ].slice(0, quickCategoryLimit)
  const categoryListPending = needsCategoryList && categoriesQuery.isPending

  return (
    <main className="mx-auto grid w-full max-w-5xl gap-5 px-4 pt-4 pb-6 sm:px-6 sm:pt-6 md:grid-cols-2 md:gap-6">
      <header className="flex min-w-0 items-center gap-3 md:col-span-2">
        <ProfileAvatar />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">{user?.name ? `Hi, ${user.name}` : 'Welcome back'}</h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Good to see you again</p>
        </div>
        <div className="flex shrink-0 items-center">
          <div className="md:hidden"><ThemeToggle /></div>
          <Link to="/settings" aria-label="Settings" className={buttonVariants({ variant: 'ghost', size: 'icon', className: 'size-11' })}>
            <Settings className="size-5" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <div className="min-w-0 space-y-5">
        <BalanceCard accountsQuery={accountsQuery} cycleQuery={cycleQuery} openTransaction={openTransaction} />
        <section aria-labelledby="quick-expense-title" className="space-y-3">
          <h2 id="quick-expense-title" className={sectionTitleClass}>Quick expense</h2>
          {quickCategories.length === 0 && (transactionsQuery.isPending || categoryListPending) ? (
            <LoadingBlock label="Loading expense categories" className="h-20" />
          ) : quickCategories.length === 0 && categoriesQuery.isError ? (
            <p className="text-sm text-destructive" role="alert">Expense categories could not be loaded.</p>
          ) : quickCategories.length === 0 ? (
            <Link className={textLinkClass} to="/categories">Set up expense categories <ChevronRight className="size-4" aria-hidden="true" /></Link>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {quickCategories.map(({ value, label, Icon }) => (
                <Button key={value} className={`${tileClass} min-h-20 border-border bg-card py-2 dark:bg-card`} type="button" variant="outline" aria-haspopup="dialog" onClick={(event) => openTransaction('expense', value, event.currentTarget)}>
                  <Icon className="size-6" aria-hidden="true" /> {label}
                </Button>
              ))}
              <Button className={`${tileClass} min-h-20 border-border bg-card py-2 dark:bg-card`} type="button" variant="outline" aria-haspopup="dialog" onClick={(event) => openCategoryPicker(event.currentTarget)}>
                <Grid2X2 className="size-6" aria-hidden="true" /> More
              </Button>
            </div>
          )}
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <ActiveBudget cycleQuery={cycleQuery} />
        <nav aria-label="Financial shortcuts">
          <div className="mb-2 flex items-center justify-between gap-2 md:hidden">
            <h2 className={sectionTitleClass}>Shortcuts</h2>
            <Button type="button" variant="ghost" className="h-11 gap-2 rounded-xl px-3" aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="all-pages" onClick={openMenu}>
              <Grid2X2 className="size-4" aria-hidden="true" /> All
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {shortcuts.map(({ label, to, Icon }) => (
              <Link key={label} to={to} className={buttonVariants({ variant: 'ghost', className: `${tileClass} min-h-16 bg-card hover:bg-muted` })}>
                <Icon className="size-6" aria-hidden="true" /> {label}
              </Link>
            ))}
          </div>
        </nav>
      </div>

      <section aria-labelledby="recent-transactions-title" className="min-w-0 md:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 id="recent-transactions-title" className={sectionTitleClass}>Recent transactions</h2>
          <Link className={textLinkClass} to="/transactions/history">View all</Link>
        </div>
        <TransactionList query={transactionsQuery} emptyMessage="No transactions recorded yet." onSelect={openTransactionDetails} />
      </section>
    </main>
  )
}
