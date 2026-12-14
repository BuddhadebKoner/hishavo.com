import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, ChevronRight, Landmark, LoaderCircle, Plus, Wallet } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AccountActionDialog from '@/components/AccountActionDialog'
import PageHeader from '@/components/PageHeader'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { accountIcons } from '@/constants/transactionOptions'
import { useAccounts } from '@/hooks/useTransactionQueries'
import { formatBudgetAmount } from '@/lib/cycleBudget'

function createDialog(kind, trigger, id, hash = '') {
  return { kind, trigger, id, hash, open: true, mobile: !window.matchMedia('(min-width: 48rem)').matches }
}

export default function AccountsPage() {
  const accountsQuery = useAccounts()
  const accounts = accountsQuery.data?.data ?? []
  const totalBalance = accountsQuery.data?.summary?.total_balance
  const { key: locationKey, hash, search } = useLocation()
  const navigate = useNavigate()
  const addTrigger = useRef(null)
  const transferTrigger = useRef(null)
  const nextDialogId = useRef(0)
  const [dialog, setDialog] = useState(null)

  useEffect(() => {
    if (hash === '#transfer' || hash === '#add-account') {
      const isTransfer = hash === '#transfer'
      const trigger = isTransfer ? transferTrigger.current : addTrigger.current
      setDialog(createDialog(isTransfer ? 'transfer' : 'create', trigger, locationKey, hash))
    } else {
      setDialog((current) => current?.hash && current.open ? { ...current, open: false } : current)
    }
  }, [hash, locationKey])

  function openDialog(kind, trigger) {
    setDialog(createDialog(kind, trigger, ++nextDialogId.current))
  }

  function closeDialog(id) {
    setDialog((current) => current?.id === id ? { ...current, open: false } : current)
  }

  function clearDialog(closedDialog) {
    setDialog((current) => current?.id === closedDialog.id ? null : current)
    if (closedDialog.hash && closedDialog.hash === hash && closedDialog.id === locationKey) {
      navigate({ pathname: '/accounts', search, hash: '' }, { replace: true, preventScrollReset: true })
    }
  }

  return (
    <main className="finance-page">
      <PageHeader icon={Landmark} title="Accounts" description="Balances, transfers, and account ledgers." />

      <Card>
        <CardContent className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">Total account balance</h2>
          {accountsQuery.isPending ? (
            <div role="status" className="h-11 w-36 rounded-lg bg-muted motion-safe:animate-pulse"><span className="sr-only">Loading account balance…</span></div>
          ) : accountsQuery.isError || totalBalance == null ? (
            <p className="text-sm text-muted-foreground">Account balance unavailable.</p>
          ) : (
            <p className="text-[clamp(1.875rem,8vw,2.25rem)] leading-tight font-bold tracking-tight tabular-nums [overflow-wrap:anywhere]">{formatBudgetAmount(totalBalance)}</p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button ref={addTrigger} type="button" className="h-11 gap-1.5 rounded-xl px-2 sm:gap-2 sm:px-4" aria-haspopup="dialog" onClick={(event) => openDialog('create', event.currentTarget)}>
              <Plus aria-hidden="true" /> Add account
            </Button>
            <Button ref={transferTrigger} type="button" variant="outline" className="h-11 gap-1.5 rounded-xl px-2 sm:gap-2 sm:px-4" aria-haspopup="dialog" onClick={(event) => openDialog('transfer', event.currentTarget)}>
              <ArrowLeftRight aria-hidden="true" /> Transfer
            </Button>
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="accounts-list" className="space-y-3">
        <h2 id="accounts-list" className="text-lg font-semibold tracking-tight">Your accounts</h2>
        {accountsQuery.isPending && (
          <p role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading accounts…
          </p>
        )}
        {accountsQuery.isError && (
          <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
            {accountsQuery.error.response?.data?.msg || 'The account service is currently unavailable.'}
          </p>
        )}
        {accountsQuery.isSuccess && accounts.length === 0 && (
          <div className="finance-status flex flex-col items-center gap-2 py-7 text-center">
            <Wallet className="size-7" aria-hidden="true" />
            <p className="font-medium text-foreground">Set up your first account</p>
            <p>Add an account to start recording transactions.</p>
          </div>
        )}
        {accounts.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((account) => {
              const AccountIcon = accountIcons[account.type] ?? Wallet
              return (
                <Card key={account.id}>
                  <CardHeader className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted"><AccountIcon className="size-5" aria-hidden="true" /></span>
                    <div className="min-w-0">
                      <h3 className="font-semibold [overflow-wrap:anywhere]">{account.name}</h3>
                      <p className="mt-1 text-xs capitalize text-muted-foreground">{account.type.replace('_', ' ')} · {account.currency}</p>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 text-xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]">{formatBudgetAmount(account.balance)}</p>
                    <Link to={`/accounts/${account.id}/ledger`} aria-label={`View ledger for ${account.name}`} className={buttonVariants({ variant: 'outline', className: 'min-h-11 rounded-xl px-3' })}>
                      View ledger <ChevronRight aria-hidden="true" />
                    </Link>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      {dialog && (
        <AccountActionDialog
          key={dialog.id}
          dialog={dialog}
          accountsQuery={accountsQuery}
          onClose={() => closeDialog(dialog.id)}
          onClosed={() => clearDialog(dialog)}
        />
      )}
    </main>
  )
}
