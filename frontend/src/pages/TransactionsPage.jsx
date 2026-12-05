import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, LoaderCircle, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { listAccounts } from '@/services/accountService'
import { listCategories } from '@/services/categoryService'
import { getActiveCycle, listCycles } from '@/services/cycleService'
import { createTransaction, deleteTransaction, listTransactions, updateTransaction } from '@/services/transactionService'

const pageSize = 20
const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
})

function rupeesToPaise(value) {
  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) throw new Error('Enter a valid amount with up to 2 decimal places.')
  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  if (!Number.isSafeInteger(paise) || paise <= 0) throw new Error('Amount must be positive.')
  return paise
}

function localDateValue() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localDateTime(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day, 12).toISOString()
}

export default function TransactionsPage() {
  const queryClient = useQueryClient()
  const formRef = useRef(null)
  const filterFormRef = useRef(null)
  const [editing, setEditing] = useState(null)
  const [transactionType, setTransactionType] = useState('expense')
  const [filters, setFilters] = useState({ page: 1, per_page: pageSize })
  const transactionsQuery = useQuery({
    queryKey: ['transactions', filters],
    queryFn: () => listTransactions(filters),
    staleTime: 15_000,
  })
  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: listAccounts, staleTime: 30_000 })
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: () => listCategories(), staleTime: 30_000 })
  const cyclesQuery = useQuery({ queryKey: ['cycles', 'all'], queryFn: () => listCycles({ perPage: 100 }), staleTime: 30_000 })
  const activeCycleQuery = useQuery({ queryKey: ['active-cycle'], queryFn: getActiveCycle, staleTime: 30_000 })
  const accounts = accountsQuery.data?.data ?? []
  const categories = categoriesQuery.data?.data ?? []
  const cycles = cyclesQuery.data?.data ?? []
  const activeCycle = activeCycleQuery.data?.data
  const transactions = transactionsQuery.data?.data ?? []
  const meta = transactionsQuery.data?.meta
  const totalPages = Math.max(1, Math.ceil((meta?.total ?? 0) / pageSize))
  const matchingCategories = categories.filter((category) => category.type === transactionType)

  useEffect(() => {
    if (transactionsQuery.isError) {
      toast.error(transactionsQuery.error.response?.data?.msg || 'Unable to load transactions.')
    }
  }, [transactionsQuery.isError, transactionsQuery.error])

  const saveMutation = useMutation({
    mutationFn: ({ id, transaction }) => id
      ? updateTransaction(id, transaction)
      : createTransaction(transaction),
    onSuccess: async () => {
      toast.success(editing ? 'Transaction updated.' : 'Transaction recorded.')
      setEditing(null)
      setTransactionType('expense')
      formRef.current?.reset()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['account-transactions'] }),
      ])
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to save transaction.'),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteTransaction,
    onSuccess: async () => {
      toast.success('Transaction removed and account balance adjusted.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['account-transactions'] }),
      ])
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to delete transaction.'),
  })

  function handleSave(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    let amount
    try {
      amount = rupeesToPaise(String(formData.get('amount') || ''))
    } catch (error) {
      toast.error(error.message)
      return
    }
    const cycleValue = String(formData.get('cycleId') || '')
    saveMutation.mutate({
      id: editing?.id,
      transaction: {
        type: formData.get('type'),
        amount,
        category_id: Number(formData.get('categoryId')),
        account_id: Number(formData.get('accountId')),
        ...(cycleValue ? { cycle_id: Number(cycleValue) } : {}),
        note: String(formData.get('note') || '').trim(),
        date: localDateTime(String(formData.get('date'))),
      },
    })
  }

  function startEditing(transaction) {
    setEditing(transaction)
    setTransactionType(transaction.type)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleDelete(transaction) {
    if (window.confirm('Delete this transaction? The account balance will be adjusted.')) {
      deleteMutation.mutate(transaction.id)
    }
  }

  function handleFilter(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    setFilters({
      page: 1,
      per_page: pageSize,
      type: String(formData.get('filterType') || ''),
      account_id: String(formData.get('filterAccount') || ''),
      category_id: String(formData.get('filterCategory') || ''),
      from_date: String(formData.get('fromDate') || ''),
      to_date: String(formData.get('toDate') || ''),
      search: String(formData.get('search') || '').trim(),
    })
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Record income and spending against an account, category, and optional salary cycle.
        </p>
      </header>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{editing ? 'Edit transaction' : 'Record a transaction'}</h2>
            <p className="text-sm text-muted-foreground">Transfers are managed from Accounts so both sides stay balanced.</p>
          </div>
          {editing && (
            <Button type="button" size="icon" variant="ghost" className="size-11" aria-label="Cancel editing" onClick={() => setEditing(null)}>
              <X aria-hidden="true" />
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {accountsQuery.isPending || categoriesQuery.isPending ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Loading accounts and categories…
            </div>
          ) : accountsQuery.isError || categoriesQuery.isError ? (
            <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
              {accountsQuery.error?.response?.data?.msg || categoriesQuery.error?.response?.data?.msg || 'Accounts or categories could not be loaded.'}
            </p>
          ) : accounts.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-sm">
              <p className="font-medium">An account is required</p>
              <p className="mt-1 text-muted-foreground">Create an account before recording income or spending.</p>
              <Link className="mt-2 inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline" to="/accounts">
                Set up an account
              </Link>
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-sm">
              <p className="font-medium">Create a category first</p>
              <p className="mt-1 text-muted-foreground">Every income or expense needs a category.</p>
              <Link className="mt-2 inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline" to="/categories">
                Manage categories
              </Link>
            </div>
          ) : (
            <form
              ref={formRef}
              key={editing?.id ?? 'new'}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={handleSave}
            >
              <div className="space-y-2">
                <Label htmlFor="transactionType">Type</Label>
                <select id="transactionType" name="type" value={transactionType} onChange={(event) => setTransactionType(event.target.value)} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transactionAmount">Amount (₹)</Label>
                <Input id="transactionAmount" name="amount" type="text" inputMode="decimal" defaultValue={editing ? (editing.amount / 100).toFixed(2) : ''} className="h-11" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="transactionDate">Date</Label>
                <Input id="transactionDate" name="date" type="date" defaultValue={editing?.date?.slice(0, 10) || localDateValue()} className="h-11" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="transactionCategory">Category</Label>
                <select id="transactionCategory" name="categoryId" defaultValue={editing?.category?.id ?? ''} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" required>
                  <option value="" disabled>Select category</option>
                  {matchingCategories.map((category) => (
                    <option key={category.id} value={category.id}>{category.icon ? `${category.icon} ` : ''}{category.name}</option>
                  ))}
                </select>
                {matchingCategories.length === 0 && (
                  <Link className="text-xs text-primary underline-offset-4 hover:underline" to="/categories">
                    Create a {transactionType} category
                  </Link>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="transactionAccount">Account</Label>
                <select id="transactionAccount" name="accountId" defaultValue={editing?.account?.id ?? ''} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" required>
                  <option value="" disabled>Select account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.name} · {currencyFormatter.format(account.balance / 100)}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transactionCycle">Salary cycle (optional)</Label>
                <select id="transactionCycle" name="cycleId" defaultValue={editing?.cycle_id ?? activeCycle?.id ?? ''} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="">Not linked to a cycle</option>
                  {cycles.map((cycle) => (
                    <option key={cycle.id} value={cycle.id}>{cycle.name} ({cycle.status})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 sm:col-span-2 lg:col-span-3">
                <Label htmlFor="transactionNote">Note</Label>
                <Input id="transactionNote" name="note" maxLength={500} defaultValue={editing?.note ?? ''} placeholder="What was this transaction for?" className="h-11" />
              </div>
              <Button className="min-h-11 sm:col-span-2 lg:col-span-3" type="submit" disabled={saveMutation.isPending || matchingCategories.length === 0}>
                {saveMutation.isPending
                  ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  : editing
                    ? <Pencil className="size-4" aria-hidden="true" />
                    : <Plus className="size-4" aria-hidden="true" />}
                {saveMutation.isPending ? 'Saving…' : editing ? 'Save transaction' : 'Record transaction'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-semibold">Filter transactions</h2>
        </CardHeader>
        <CardContent>
          <form ref={filterFormRef} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={handleFilter}>
            <div className="space-y-2">
              <Label htmlFor="filterType">Type</Label>
              <select id="filterType" name="filterType" defaultValue={filters.type || ''} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">All types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
                <option value="transfer">Transfer</option>
                <option value="refund">Refund</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="filterAccount">Account</Label>
              <select id="filterAccount" name="filterAccount" defaultValue={filters.account_id || ''} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">All accounts</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="filterCategory">Category</Label>
              <select id="filterCategory" name="filterCategory" defaultValue={filters.category_id || ''} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">All categories</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="transactionSearch">Search note</Label>
              <Input id="transactionSearch" name="search" defaultValue={filters.search || ''} className="h-11" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fromDate">From date</Label>
              <Input id="fromDate" name="fromDate" type="date" defaultValue={filters.from_date || ''} className="h-11" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="toDate">To date</Label>
              <Input id="toDate" name="toDate" type="date" defaultValue={filters.to_date || ''} className="h-11" />
            </div>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button className="min-h-11" type="submit">Apply filters</Button>
              <Button className="min-h-11" type="button" variant="outline" onClick={() => {
                filterFormRef.current?.reset()
                setFilters({ page: 1, per_page: pageSize })
              }}>
                Clear
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">Transaction history</h2>
            {meta && <p className="text-sm text-muted-foreground">{meta.total} entries</p>}
          </div>
          <ArrowLeftRight className="size-5 text-muted-foreground" aria-hidden="true" />
        </CardHeader>
        <CardContent className="space-y-3">
          {transactionsQuery.isPending && (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Loading transactions…
            </div>
          )}
          {transactionsQuery.isError && (
            <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
              {transactionsQuery.error.response?.data?.msg || 'The transaction service is currently unavailable.'}
            </p>
          )}
          {!transactionsQuery.isPending && !transactionsQuery.isError && transactions.length === 0 && (
            <p className="py-6 text-sm text-muted-foreground">No transactions match these filters.</p>
          )}
          {transactions.length > 0 && (
            <div className="divide-y rounded-lg border">
              {transactions.map((transaction) => {
                const isExpense = transaction.type === 'expense' || transaction.transfer_direction === 'out'
                const isTransfer = transaction.type === 'transfer'
                const isCycleSalary = transaction.is_cycle_salary || transaction.note === 'Salary income'
                return (
                  <div key={transaction.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted">
                        {isTransfer
                          ? <ArrowLeftRight className="size-4" aria-hidden="true" />
                          : isExpense
                            ? <ArrowUpRight className="size-4" aria-hidden="true" />
                            : <ArrowDownLeft className="size-4" aria-hidden="true" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{transaction.note || transaction.category?.name || transaction.type}</p>
                        <p className="truncate text-xs capitalize text-muted-foreground">
                          {transaction.type} · {transaction.category?.name || 'Uncategorized'} · {transaction.account?.name || 'Account'} · {String(transaction.date).slice(0, 10)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className={`text-sm font-semibold ${isExpense ? 'text-destructive' : ''}`}>
                        {isExpense ? '−' : '+'}{currencyFormatter.format(transaction.amount / 100)}
                      </p>
                      {!isCycleSalary && !isTransfer && (
                        <>
                          <Button type="button" size="icon" variant="ghost" className="size-10" aria-label="Edit transaction" onClick={() => startEditing(transaction)}>
                            <Pencil aria-hidden="true" />
                          </Button>
                          <Button type="button" size="icon" variant="ghost" className="size-10 text-destructive" aria-label="Delete transaction" onClick={() => handleDelete(transaction)} disabled={deleteMutation.isPending}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          {meta && meta.total > pageSize && (
            <nav className="flex items-center justify-between gap-3" aria-label="Transaction pages">
              <p className="text-sm text-muted-foreground">Page {meta.page} of {totalPages}</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" disabled={meta.page <= 1 || transactionsQuery.isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>
                  Previous
                </Button>
                <Button type="button" variant="outline" disabled={meta.page >= totalPages || transactionsQuery.isFetching} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>
                  Next
                </Button>
              </div>
            </nav>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
