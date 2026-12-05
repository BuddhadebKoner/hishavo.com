import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, LoaderCircle, Plus, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  createAccount,
  listAccountTransactions,
  listAccounts,
  transferBetweenAccounts,
} from '@/services/accountService'

const pageSize = 10
const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
})

function rupeesToPaise(value, allowZero = false) {
  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) {
    throw new Error('Enter a valid amount with up to 2 decimal places.')
  }
  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  if (!Number.isSafeInteger(paise) || (allowZero ? paise < 0 : paise <= 0)) {
    throw new Error(allowZero ? 'Opening balance cannot be negative.' : 'Amount must be positive.')
  }
  return paise
}

function localDateValue() {
  const date = new Date()
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function formatTransactionType(transaction) {
  if (transaction.type === 'income' && transaction.note === 'Salary income') return 'Salary'
  if (transaction.type === 'opening_balance') return 'Opening balance'
  if (transaction.type === 'transfer') {
    const direction = transaction.transfer_direction === 'out' ? 'to' : 'from'
    return `Transfer ${direction} ${transaction.counterparty_account_name || 'another account'}`
  }
  return transaction.type.charAt(0).toUpperCase() + transaction.type.slice(1)
}

function signedAmount(transaction) {
  if (transaction.type === 'expense' || transaction.transfer_direction === 'out') return -transaction.amount
  return transaction.amount
}

export default function AccountsPage() {
  const queryClient = useQueryClient()
  const [selectedAccountIdState, setSelectedAccountId] = useState('')
  const [transactionPage, setTransactionPage] = useState(1)

  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: listAccounts,
    staleTime: 30_000,
  })
  const accounts = accountsQuery.data?.data ?? []
  const selectedAccountId = selectedAccountIdState || String(accounts[0]?.id || '')
  const selectedAccount = accounts.find((account) => String(account.id) === selectedAccountId)
  const transactionsQuery = useQuery({
    queryKey: ['account-transactions', selectedAccountId, transactionPage],
    queryFn: () => listAccountTransactions(selectedAccountId, transactionPage, pageSize),
    enabled: Boolean(selectedAccountId),
  })

  useEffect(() => {
    if (accountsQuery.isError) {
      toast.error(accountsQuery.error.response?.data?.msg || 'Unable to load accounts.')
    }
  }, [accountsQuery.isError, accountsQuery.error])

  useEffect(() => {
    if (transactionsQuery.isError) {
      toast.error(transactionsQuery.error.response?.data?.msg || 'Unable to load account history.')
    }
  }, [transactionsQuery.isError, transactionsQuery.error])

  const createMutation = useMutation({
    mutationFn: createAccount,
    onSuccess: async (response) => {
      toast.success('Account created.')
      setSelectedAccountId(String(response.data.id))
      setTransactionPage(1)
      document.getElementById('account-create-form')?.reset()
      await queryClient.invalidateQueries({ queryKey: ['accounts'] })
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to create account.'),
  })

  const transferMutation = useMutation({
    mutationFn: transferBetweenAccounts,
    onSuccess: async () => {
      toast.success('Transfer completed.')
      document.getElementById('account-transfer-form')?.reset()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['account-transactions'] }),
      ])
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to transfer funds.'),
  })

  function handleCreateAccount(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    let openingBalance
    try {
      const value = String(formData.get('openingBalance') || '').trim()
      openingBalance = value ? rupeesToPaise(value, true) : 0
    } catch (error) {
      toast.error(error.message)
      return
    }
    createMutation.mutate({
      name: String(formData.get('name') || '').trim(),
      type: formData.get('type'),
      opening_balance: openingBalance,
      currency: 'INR',
    })
  }

  function handleTransfer(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    let amount
    try {
      amount = rupeesToPaise(String(formData.get('amount') || ''))
    } catch (error) {
      toast.error(error.message)
      return
    }
    transferMutation.mutate({
      from_account_id: Number(formData.get('fromAccountId')),
      to_account_id: Number(formData.get('toAccountId')),
      amount,
      note: String(formData.get('note') || '').trim(),
      date: formData.get('date'),
    })
  }

  const transactions = transactionsQuery.data?.data ?? []
  const transactionMeta = transactionsQuery.data?.meta
  const transactionPages = Math.max(1, Math.ceil((transactionMeta?.total ?? 0) / pageSize))
  const totalBalance = accountsQuery.data?.summary?.total_balance ?? 0

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Accounts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Keep your money in accounts and track every opening balance, salary deposit, and transfer.
          </p>
        </div>
        <Card className="min-w-44">
          <CardContent className="py-3">
            <p className="text-xs text-muted-foreground">Total balance</p>
            <p className="text-lg font-semibold">{currencyFormatter.format(totalBalance / 100)}</p>
          </CardContent>
        </Card>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your accounts</h2>
        {accountsQuery.isPending && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Loading accounts…
          </div>
        )}
        {accountsQuery.isError && (
          <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
            {accountsQuery.error.response?.data?.msg || 'The account service is currently unavailable.'}
          </p>
        )}
        {!accountsQuery.isPending && !accountsQuery.isError && accounts.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
              <Wallet className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">Set up your first account</p>
              <p className="max-w-md text-sm text-muted-foreground">
                A cash or bank account is needed to receive salary when you create a cycle.
              </p>
            </CardContent>
          </Card>
        )}
        {accounts.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((account) => {
              const isSelected = String(account.id) === selectedAccountId
              return (
                <Card key={account.id} className={isSelected ? 'ring-2 ring-primary' : ''}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">{account.name}</h3>
                        <p className="mt-1 text-xs capitalize text-muted-foreground">
                          {account.type.replace('_', ' ')} · {account.currency}
                        </p>
                      </div>
                      <Wallet className="size-5 text-muted-foreground" aria-hidden="true" />
                    </div>
                  </CardHeader>
                  <CardContent className="flex items-end justify-between gap-3">
                    <p className="text-lg font-semibold">{currencyFormatter.format(account.balance / 100)}</p>
                    <Button
                      type="button"
                      size="sm"
                      variant={isSelected ? 'secondary' : 'outline'}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedAccountId(String(account.id))
                        setTransactionPage(1)
                      }}
                    >
                      {isSelected ? 'Selected' : 'View ledger'}
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Add an account</h2>
            <p className="text-sm text-muted-foreground">
              Opening balance is recorded as a ledger transaction. Amounts are entered in rupees.
            </p>
          </CardHeader>
          <CardContent>
            <form id="account-create-form" className="space-y-4" onSubmit={handleCreateAccount}>
              <div className="space-y-2">
                <Label htmlFor="accountName">Account name</Label>
                <Input id="accountName" name="name" maxLength={100} placeholder="e.g. Main bank" className="h-11" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="accountType">Account type</Label>
                <select
                  id="accountType"
                  name="type"
                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  defaultValue="bank"
                >
                  <option value="bank">Bank</option>
                  <option value="cash">Cash</option>
                  <option value="savings">Savings</option>
                  <option value="credit_card">Credit card</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="openingBalance">Opening balance (₹)</Label>
                <Input
                  id="openingBalance"
                  name="openingBalance"
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="h-11"
                />
              </div>
              <Button className="min-h-11 w-full" type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending
                  ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  : <Plus className="size-4" aria-hidden="true" />}
                {createMutation.isPending ? 'Creating account…' : 'Create account'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="font-semibold">Transfer between accounts</h2>
            <p className="text-sm text-muted-foreground">
              Transfers create linked outgoing and incoming ledger entries and do not count as income.
            </p>
          </CardHeader>
          <CardContent>
            {accounts.length < 2 ? (
              <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
                Create at least two accounts to transfer money between them.
              </p>
            ) : (
              <form id="account-transfer-form" className="space-y-4" onSubmit={handleTransfer}>
                <div className="space-y-2">
                  <Label htmlFor="fromAccountId">From account</Label>
                  <select
                    id="fromAccountId"
                    name="fromAccountId"
                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                    value={selectedAccountId || String(accounts[0].id)}
                    onChange={(event) => {
                      setSelectedAccountId(event.target.value)
                      setTransactionPage(1)
                    }}
                    required
                  >
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} · {currencyFormatter.format(account.balance / 100)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="toAccountId">To account</Label>
                  <select
                    id="toAccountId"
                    name="toAccountId"
                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                    defaultValue=""
                    required
                  >
                    <option value="" disabled>Select destination</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="transferAmount">Amount (₹)</Label>
                    <Input id="transferAmount" name="amount" type="text" inputMode="decimal" className="h-11" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="transferDate">Date</Label>
                    <Input id="transferDate" name="date" type="date" defaultValue={localDateValue()} className="h-11" required />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="transferNote">Note (optional)</Label>
                  <Input id="transferNote" name="note" maxLength={500} placeholder="e.g. Move savings" className="h-11" />
                </div>
                <Button className="min-h-11 w-full" type="submit" disabled={transferMutation.isPending}>
                  {transferMutation.isPending
                    ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    : <ArrowLeftRight className="size-4" aria-hidden="true" />}
                  {transferMutation.isPending ? 'Transferring…' : 'Transfer funds'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </section>

      {selectedAccount && (
        <section>
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{selectedAccount.name} ledger</h2>
                <p className="text-sm text-muted-foreground">Recent activity, with transfers shown by direction.</p>
              </div>
              <ArrowLeftRight className="size-5 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent className="space-y-3">
              {transactionsQuery.isPending && (
                <div className="flex items-center gap-2 py-5 text-sm text-muted-foreground">
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  Loading account history…
                </div>
              )}
              {transactionsQuery.isError && (
                <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
                  {transactionsQuery.error.response?.data?.msg || 'Unable to load this account ledger.'}
                </p>
              )}
              {!transactionsQuery.isPending && !transactionsQuery.isError && transactions.length === 0 && (
                <p className="py-5 text-sm text-muted-foreground">No ledger activity for this account yet.</p>
              )}
              {transactions.length > 0 && (
                <div className="divide-y rounded-lg border">
                  {transactions.map((transaction) => {
                    const amount = signedAmount(transaction)
                    return (
                      <div key={transaction.id} className="flex items-center justify-between gap-4 px-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted">
                            {amount < 0
                              ? <ArrowUpRight className="size-4" aria-hidden="true" />
                              : <ArrowDownLeft className="size-4" aria-hidden="true" />}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{formatTransactionType(transaction)}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {transaction.note || '—'} · {transaction.date}
                            </p>
                          </div>
                        </div>
                        <p className={`shrink-0 text-sm font-semibold ${amount < 0 ? 'text-destructive' : ''}`}>
                          {amount < 0 ? '−' : '+'}{currencyFormatter.format(Math.abs(amount) / 100)}
                        </p>
                      </div>
                    )
                  })}
                </div>
              )}
              {transactionMeta && transactionMeta.total > pageSize && (
                <nav className="flex items-center justify-between gap-3" aria-label="Account transaction pages">
                  <p className="text-sm text-muted-foreground">
                    Page {transactionPage} of {transactionPages} · {transactionMeta.total} entries
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={transactionPage <= 1 || transactionsQuery.isFetching}
                      onClick={() => setTransactionPage((current) => current - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={transactionPage >= transactionPages || transactionsQuery.isFetching}
                      onClick={() => setTransactionPage((current) => current + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </nav>
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </main>
  )
}
