import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ReceiptText, Wallet } from 'lucide-react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import PageHeader from '@/components/PageHeader'
import TransactionList from '@/components/TransactionList'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { accountIcons } from '@/constants/transactionOptions'
import { useAccounts } from '@/hooks/useTransactionQueries'
import { formatBudgetAmount } from '@/lib/cycleBudget'
import { listAccountTransactions } from '@/services/accountService'

const pageSize = 10

export default function AccountLedgerPage() {
  const { accountId } = useParams()
  const { openTransactionDetails } = useOutletContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const pageParam = searchParams.get('page') ?? ''
  const requestedPage = Number(pageParam)
  const page = /^\d+$/.test(pageParam) && Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const requestedId = Number(accountId)
  const accountIdValid = /^\d+$/.test(accountId ?? '') && Number.isSafeInteger(requestedId) && requestedId > 0
  const accountsQuery = useAccounts()
  const account = accountIdValid ? accountsQuery.data?.data?.find((item) => item.id === requestedId) : undefined
  const ledgerQuery = useQuery({
    queryKey: ['account-transactions', accountIdValid ? String(requestedId) : null, page],
    queryFn: () => listAccountTransactions(requestedId, page, pageSize),
    enabled: Boolean(account),
    staleTime: 15_000,
  })
  const meta = ledgerQuery.data?.meta
  const totalPages = Math.max(1, Math.ceil((meta?.total ?? 0) / pageSize))
  const AccountIcon = accountIcons[account?.type] ?? Wallet

  function changePage(nextPage) {
    setSearchParams(nextPage > 1 ? { page: String(nextPage) } : {})
  }

  return (
    <main className="finance-page">
      <PageHeader icon={ReceiptText} title={account ? `${account.name} ledger` : 'Account ledger'} description={account ? 'Activity for this account.' : undefined} action={(
        <Link to="/accounts" className={buttonVariants({ variant: 'outline', className: 'min-h-11 gap-2 rounded-xl' })}>
          <ArrowLeft aria-hidden="true" /> Back to accounts
        </Link>
      )} />

      {!accountIdValid ? (
        <p className="finance-status">Account not found.</p>
      ) : !account && accountsQuery.isPending ? (
        <p role="status" className="finance-status">Loading account…</p>
      ) : !account && accountsQuery.isError ? (
        <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive">{accountsQuery.error.response?.data?.msg || 'Unable to load the account.'}</p>
      ) : !account ? (
        <p className="finance-status">Account not found.</p>
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted"><AccountIcon className="size-5" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <h2 className="text-sm font-medium">Current balance</h2>
                  <p className="text-xs capitalize text-muted-foreground">{account.type.replace('_', ' ')} · {account.currency}</p>
                </div>
              </div>
              <p className="min-w-0 text-2xl font-bold tracking-tight tabular-nums [overflow-wrap:anywhere]">{formatBudgetAmount(account.balance)}</p>
            </CardContent>
          </Card>

          <section aria-labelledby="ledger-entries" className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="ledger-entries" className="text-lg font-semibold tracking-tight">Ledger entries</h2>
              {meta && <span className="text-sm text-muted-foreground">{meta.total} {meta.total === 1 ? 'entry' : 'entries'}</span>}
            </div>
            <TransactionList query={ledgerQuery} emptyMessage={page > 1 ? 'No entries on this page.' : 'No ledger activity for this account yet.'} accountName={account.name} onSelect={openTransactionDetails} />
            {meta && (totalPages > 1 || page > 1) && (
              <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Ledger pages">
                <p className="text-sm text-muted-foreground">Page {page} of {totalPages}</p>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="min-h-11" disabled={page <= 1 || ledgerQuery.isFetching} onClick={() => changePage(Math.min(page - 1, totalPages))}>Previous</Button>
                  <Button type="button" variant="outline" className="min-h-11" disabled={page >= totalPages || ledgerQuery.isFetching} onClick={() => changePage(page + 1)}>Next</Button>
                </div>
              </nav>
            )}
          </section>
        </>
      )}
    </main>
  )
}
