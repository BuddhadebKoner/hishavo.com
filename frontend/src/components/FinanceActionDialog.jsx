import { useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import CategoryMark from '@/components/CategoryMark'
import ResponsiveDialog from '@/components/ResponsiveDialog'
import TransactionForm from '@/components/TransactionForm'
import { TransactionDetails } from '@/components/TransactionList'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { transactionCategoryOptions } from '@/constants/transactionOptions'
import { useCategories } from '@/hooks/useTransactionQueries'

function ExpenseCategoryPicker({ searchRef, onSelect }) {
  const [search, setSearch] = useState('')
  const query = useCategories()
  const categories = transactionCategoryOptions(query.data?.data ?? [], 'expense')
  const term = search.trim().toLocaleLowerCase()
  const matches = categories.filter(({ label }) => label.toLocaleLowerCase().includes(term))

  if (query.isPending) return <p className="text-sm text-muted-foreground" role="status">Loading expense categories…</p>
  if (query.isError) return <p className="text-sm text-destructive" role="alert">Expense categories could not be loaded.</p>
  if (!categories.length) {
    return <Link to="/categories" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Set up expense categories</Link>
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" aria-hidden="true" />
        <Input ref={searchRef} type="search" aria-label="Search expense categories" placeholder="Search categories" className="h-11 pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {matches.length ? (
        <ul className="divide-y rounded-lg border">
          {matches.map(({ value, label, category }) => (
            <li key={value}>
              <Button type="button" variant="ghost" className="min-h-11 w-full justify-start gap-3 px-3 py-2 text-left whitespace-normal" onClick={() => onSelect(value)}>
                <CategoryMark category={category} className="size-8" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground" role="status">No matching categories.</p>}
    </div>
  )
}

export default function FinanceActionDialog({ panel, onClose, onClosed, onSelectCategory }) {
  const [submitting, setSubmitting] = useState(false)
  const searchRef = useRef(null)
  const isPicker = panel.kind === 'categories'
  const isDetails = panel.kind === 'details'
  const title = isPicker ? 'Choose an expense category' : isDetails ? 'Transaction details' : 'Record a transaction'
  return (
    <ResponsiveDialog
      open={panel.open}
      mobile={panel.mobile}
      title={title}
      trigger={panel.trigger}
      initialFocus={isPicker ? () => searchRef.current ?? true : true}
      busy={submitting}
      onClose={onClose}
      onClosed={onClosed}
    >
      {isPicker && <ExpenseCategoryPicker searchRef={searchRef} onSelect={onSelectCategory} />}
      {isDetails && <TransactionDetails transaction={panel.transaction} />}
      {panel.kind === 'transaction' && (
        <TransactionForm compact initialType={panel.type} initialCategory={panel.category} onSaved={onClose} onSubmittingChange={setSubmitting} />
      )}
    </ResponsiveDialog>
  )
}
