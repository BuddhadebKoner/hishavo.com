import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import CategoryMark from '@/components/CategoryMark'
import { formatBudgetAmount, formatCycleDate } from '@/lib/cycleBudget'

const timestampFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shortDateFormatter = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

function describeTransaction(transaction) {
  const isTransfer = transaction.type === 'transfer'
  const isOutflow = transaction.type === 'expense' || transaction.type === 'saving' || transaction.transfer_direction === 'out'
  const sign = isOutflow ? '−' : isTransfer && transaction.transfer_direction !== 'in' ? '' : '+'
  const typeLabel = transaction.type === 'saving' ? 'Savings' : transaction.type.replaceAll('_', ' ')
  let title = transaction.category?.name || typeLabel
  if (transaction.type === 'income' && transaction.note === 'Salary income' && !transaction.category) title = 'Salary'
  if (isTransfer && ['in', 'out'].includes(transaction.transfer_direction)) {
    const direction = transaction.transfer_direction === 'out' ? 'to' : 'from'
    title = `Transfer ${direction} ${transaction.counterparty_account_name || 'another account'}`
  }
  const category = isTransfer ? undefined : transaction.category
  const fallbackIcon = category ? undefined : isTransfer ? ArrowLeftRight : isOutflow ? ArrowUpRight : ArrowDownLeft
  const date = transaction.date
  const dateLabel = !date ? null : date.includes('T') ? timestampFormatter.format(new Date(date)) : formatCycleDate(date)
  const shortDate = date ? shortDateFormatter.format(new Date(date.includes('T') ? date : `${date}T00:00:00`)) : null

  return {
    category, fallbackIcon,
    sign, typeLabel, date, dateLabel, shortDate,
    title,
    account: transaction.account?.name || 'Account',
  }
}

export function TransactionDetails({ transaction }) {
  const { category, fallbackIcon, sign, typeLabel, date, dateLabel, title, account } = describeTransaction(transaction)
  return (
    <div className="space-y-4">
      <div className="flex min-w-0 items-center gap-3 rounded-xl bg-muted p-3">
        <CategoryMark category={category} fallback={fallbackIcon} className="size-10 rounded-xl bg-background" />
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere] first-letter:uppercase">{title}</p>
          <p className="text-2xl font-semibold tabular-nums [overflow-wrap:anywhere]">{sign}{formatBudgetAmount(transaction.amount)}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
        <dt className="text-muted-foreground">Type</dt>
        <dd className="capitalize">
          {typeLabel}{transaction.transfer_direction === 'out' && ' out'}{transaction.transfer_direction === 'in' && ' in'}
        </dd>
        <dt className="text-muted-foreground">Account</dt><dd className="[overflow-wrap:anywhere]">{account}</dd>
        {date && <><dt className="text-muted-foreground">Date</dt><dd><time dateTime={date}>{dateLabel}</time></dd></>}
        {transaction.note && <><dt className="text-muted-foreground">Note</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{transaction.note}</dd></>}
      </dl>
    </div>
  )
}

export default function TransactionList({ query, emptyMessage, showNotes = false, accountName, onSelect }) {
  const transactions = query.data?.data ?? []

  if (query.isPending) {
    return (
      <div role="status" className="space-y-3 rounded-xl border bg-card p-3">
        <span className="sr-only">Loading transactions…</span>
        <div className="h-10 rounded-lg bg-muted motion-safe:animate-pulse" aria-hidden="true" />
        <div className="h-10 rounded-lg bg-muted motion-safe:animate-pulse" aria-hidden="true" />
      </div>
    )
  }
  if (query.isError) {
    return (
      <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
        {query.error.response?.data?.msg || 'The transaction service is currently unavailable.'}
      </p>
    )
  }
  if (transactions.length === 0) {
    return <p className="finance-status">{emptyMessage}</p>
  }

  return (
    <ul className="divide-y rounded-xl border bg-card px-2">
      {transactions.map((transaction) => {
        const { category, fallbackIcon, sign, date, dateLabel, shortDate, title, account } = describeTransaction(transaction)
        const note = showNotes && transaction.note
        const timeLabel = accountName ? dateLabel : shortDate
        const entry = accountName ? { ...transaction, account: { name: accountName } } : transaction

        return (
          <li key={transaction.id}>
            <button type="button" aria-haspopup="dialog" onClick={(event) => onSelect(entry, event.currentTarget)} className="grid min-h-16 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)] items-center gap-2 rounded-lg px-1 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-3">
              <CategoryMark category={category} fallback={fallbackIcon} className="size-10 rounded-xl bg-muted" />
              <span className="min-w-0">
                <span className={`line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere] ${note ? '' : 'first-letter:uppercase'}`}>{note || title}</span>
                <span className="line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {!accountName && <>{note && `${title} · `}{account}{timeLabel && ' · '}</>}
                  {timeLabel && <time dateTime={date}>{timeLabel}</time>}
                  {accountName && transaction.note && <>{timeLabel && ' · '}{transaction.note}</>}
                </span>
              </span>
              <span className="max-w-[min(7.5rem,35vw)] text-right text-sm leading-snug font-semibold tabular-nums [overflow-wrap:anywhere]">{sign}{formatBudgetAmount(transaction.amount, { trimTrailingZeros: true })}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
