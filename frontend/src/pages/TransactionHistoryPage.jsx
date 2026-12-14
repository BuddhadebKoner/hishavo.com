import { useQuery } from '@tanstack/react-query'
import { History, ListFilter, Plus } from 'lucide-react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import PageHeader from '@/components/PageHeader'
import TransactionList from '@/components/TransactionList'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { listAccounts } from '@/services/accountService'
import { listCategories } from '@/services/categoryService'
import { listCycles } from '@/services/cycleService'
import { listTransactions } from '@/services/transactionService'

const pageSize = 20
const filterNames = ['type', 'account_id', 'category_id', 'cycle_id', 'from_date', 'to_date', 'search']

export default function TransactionHistoryPage() {
  const { openTransactionDetails } = useOutletContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPage = Number(searchParams.get('page'))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const appliedFilters = Object.fromEntries(filterNames.map((name) => [name, searchParams.get(name) ?? '']))
  const filters = { ...appliedFilters, page, per_page: pageSize }
  const transactionsQuery = useQuery({
    queryKey: ['transactions', filters],
    queryFn: () => listTransactions(filters),
    staleTime: 15_000,
  })
  const accountsQuery = useQuery({ queryKey: ['accounts'], queryFn: listAccounts, staleTime: 30_000 })
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: () => listCategories(), staleTime: 30_000 })
  const cyclesQuery = useQuery({ queryKey: ['cycles', 'all'], queryFn: () => listCycles({ perPage: 100 }), staleTime: 30_000 })
  const accounts = accountsQuery.data?.data ?? []
  const categories = (categoriesQuery.data?.data ?? []).flatMap((category) => [category, ...(category.subcategories ?? [])])
  const cycles = cyclesQuery.data?.data ?? []
  const meta = transactionsQuery.data?.meta
  const totalPages = Math.max(1, Math.ceil((meta?.total ?? 0) / pageSize))

  function applyFilters(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const params = new URLSearchParams()
    for (const name of filterNames) {
      const value = String(formData.get(name) ?? '').trim()
      if (value) params.set(name, value)
    }
    setSearchParams(params)
  }

  function changePage(nextPage) {
    const params = new URLSearchParams(searchParams)
    if (nextPage === 1) params.delete('page')
    else params.set('page', String(nextPage))
    setSearchParams(params)
  }

  return (
    <main className="finance-page">
      <PageHeader icon={History} title="Transaction history" action={(
        <Link to="/transactions" className={buttonVariants({ variant: 'outline', className: 'min-h-11 gap-2 rounded-xl' })}>
          <Plus aria-hidden="true" /> Record a transaction
        </Link>
      )} />

      <Card>
        <CardHeader>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><ListFilter className="size-5" aria-hidden="true" /> Filter transactions</h2>
        </CardHeader>
        <CardContent>
          <form key={JSON.stringify(appliedFilters)} className="grid grid-cols-2 gap-3 lg:grid-cols-4" onSubmit={applyFilters}>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="filterType">Type</Label>
              <select id="filterType" name="type" defaultValue={appliedFilters.type} className="finance-select">
                <option value="">All types</option>
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="saving">Savings</option>
                <option value="transfer">Transfer</option>
                <option value="refund">Refund</option>
                <option value="opening_balance">Opening balance</option>
              </select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="filterAccount">Account</Label>
              <select key={String(accountsQuery.isPending)} id="filterAccount" name="account_id" defaultValue={appliedFilters.account_id} className="finance-select">
                <option value="">All accounts</option>
                {appliedFilters.account_id && !accounts.some((account) => String(account.id) === appliedFilters.account_id) && (
                  <option value={appliedFilters.account_id}>Account {appliedFilters.account_id}</option>
                )}
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="filterCategory">Category</Label>
              <select key={String(categoriesQuery.isPending)} id="filterCategory" name="category_id" defaultValue={appliedFilters.category_id} className="finance-select">
                <option value="">All categories</option>
                {appliedFilters.category_id && !categories.some((category) => String(category.id) === appliedFilters.category_id) && (
                  <option value={appliedFilters.category_id}>Category {appliedFilters.category_id}</option>
                )}
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="filterCycle">Salary cycle</Label>
              <select key={String(cyclesQuery.isPending)} id="filterCycle" name="cycle_id" defaultValue={appliedFilters.cycle_id} className="finance-select">
                <option value="">All cycles</option>
                {appliedFilters.cycle_id && !cycles.some((cycle) => String(cycle.id) === appliedFilters.cycle_id) && (
                  <option value={appliedFilters.cycle_id}>Cycle {appliedFilters.cycle_id}</option>
                )}
                {cycles.map((cycle) => <option key={cycle.id} value={cycle.id}>{cycle.name}</option>)}
              </select>
            </div>
            <div className="col-span-2 min-w-0 space-y-2">
              <Label htmlFor="transactionSearch">Search note</Label>
              <Input id="transactionSearch" name="search" defaultValue={appliedFilters.search} className="h-11" />
            </div>
            <div className="col-span-2 min-w-0 space-y-2 min-[375px]:col-span-1">
              <Label htmlFor="fromDate">From date</Label>
              <Input id="fromDate" name="from_date" type="date" defaultValue={appliedFilters.from_date} className="h-11" />
            </div>
            <div className="col-span-2 min-w-0 space-y-2 min-[375px]:col-span-1">
              <Label htmlFor="toDate">To date</Label>
              <Input id="toDate" name="to_date" type="date" defaultValue={appliedFilters.to_date} className="h-11" />
            </div>
            <div className="col-span-full grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <Button className="min-h-11 rounded-xl" type="submit">Apply filters</Button>
              <Button className="min-h-11 rounded-xl" type="button" variant="outline" onClick={(event) => {
                event.currentTarget.form?.reset()
                setSearchParams(new URLSearchParams())
              }}>
                Clear
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="history-results" className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="history-results" className="text-lg font-semibold tracking-tight">Transactions</h2>
          {meta && <p className="text-sm text-muted-foreground">{meta.total} entries</p>}
        </div>
        <TransactionList query={transactionsQuery} emptyMessage="No transactions match these filters." onSelect={openTransactionDetails} />
        {meta && (totalPages > 1 || page > 1) && (
          <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Transaction pages">
            <p className="text-sm text-muted-foreground">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="min-h-11" disabled={page <= 1 || transactionsQuery.isFetching} onClick={() => changePage(Math.max(1, Math.min(page - 1, totalPages)))}>
                Previous
              </Button>
              <Button type="button" variant="outline" className="min-h-11" disabled={page >= totalPages || transactionsQuery.isFetching} onClick={() => changePage(page + 1)}>
                Next
              </Button>
            </div>
          </nav>
        )}
      </section>
    </main>
  )
}
