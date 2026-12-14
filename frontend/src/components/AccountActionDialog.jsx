import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, LoaderCircle, Plus } from 'lucide-react'
import { toast } from 'sonner'
import ResponsiveDialog from '@/components/ResponsiveDialog'
import SamplePicker from '@/components/SamplePicker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { accountSamples } from '@/constants/formSamples'
import { formatBudgetAmount } from '@/lib/cycleBudget'
import { withAvailableSampleName } from '@/lib/formSamples'
import { createAccount, transferBetweenAccounts } from '@/services/accountService'

const emptyAccountDraft = { name: '', type: 'bank', openingBalance: '' }

function rupeesToPaise(value, allowZero = false) {
  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) throw new Error('Enter a valid amount with up to 2 decimal places.')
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

function AddAccountForm({ accountsQuery, onSaved, onSubmittingChange }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(emptyAccountDraft)
  const [error, setError] = useState('')

  const createMutation = useMutation({
    mutationFn: createAccount,
    onSuccess: async () => {
      onSaved()
      toast.success('Account created.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ])
    },
    onError: (error) => setError(error.response?.data?.msg || 'Unable to create account.'),
    onSettled: () => onSubmittingChange(false),
  })
  const loadSampleMutation = useMutation({
    mutationFn: async (sample) => {
      const { data } = await accountsQuery.refetch()
      return withAvailableSampleName(sample, data?.data ?? [])
    },
    onSuccess: (sample) => {
      setError('')
      setDraft(sample)
    },
  })
  const pending = loadSampleMutation.isPending || createMutation.isPending

  function updateDraft(event) {
    const { name, value } = event.target
    setDraft((current) => ({ ...current, [name]: value }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (pending) return
    setError('')
    const name = draft.name.trim()
    if (!name) {
      setError('Enter an account name.')
      return
    }
    let openingBalance
    try {
      openingBalance = draft.openingBalance.trim() ? rupeesToPaise(draft.openingBalance, true) : 0
    } catch (error) {
      setError(error.message)
      return
    }
    onSubmittingChange(true)
    createMutation.mutate({ name, type: draft.type, opening_balance: openingBalance, currency: 'INR' })
  }

  return (
    <div className="space-y-4">
      <SamplePicker label="Sample account" samples={accountSamples} onLoad={loadSampleMutation.mutate} isPending={loadSampleMutation.isPending} disabled={createMutation.isPending} />
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="accountName">Account name</Label>
          <Input id="accountName" name="name" maxLength={100} placeholder="e.g. Main bank" className="h-11" value={draft.name} onChange={updateDraft} disabled={pending} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="accountType">Account type</Label>
          <select id="accountType" name="type" className="finance-select" value={draft.type} onChange={updateDraft} disabled={pending}>
            <option value="bank">Bank</option>
            <option value="cash">Cash</option>
            <option value="savings">Savings</option>
            <option value="credit_card">Credit card</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="openingBalance">Opening balance (₹)</Label>
          <Input id="openingBalance" name="openingBalance" type="text" inputMode="decimal" placeholder="0.00" className="h-11" value={draft.openingBalance} onChange={updateDraft} disabled={pending} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button className="h-12 w-full rounded-xl" type="submit" disabled={pending}>
          {createMutation.isPending ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
          {createMutation.isPending ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </div>
  )
}

function TransferForm({ accountsQuery, onSaved, onSubmittingChange }) {
  const queryClient = useQueryClient()
  const [sourceChoice, setSourceChoice] = useState('')
  const [destinationChoice, setDestinationChoice] = useState('')
  const [error, setError] = useState('')
  const accounts = accountsQuery.data?.data ?? []
  const source = accounts.find((account) => String(account.id) === sourceChoice) ?? accounts[0]
  const destinations = accounts.filter((account) => account.id !== source?.id)
  const destination = destinations.find((account) => String(account.id) === destinationChoice)

  const transferMutation = useMutation({
    mutationFn: transferBetweenAccounts,
    onSuccess: async () => {
      onSaved()
      toast.success('Transfer completed.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['account-transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ])
    },
    onError: (error) => setError(error.response?.data?.msg || 'Unable to transfer funds.'),
    onSettled: () => onSubmittingChange(false),
  })
  const pending = transferMutation.isPending

  function handleSubmit(event) {
    event.preventDefault()
    if (pending || !source || !destination) return
    setError('')
    const formData = new FormData(event.currentTarget)
    let amount
    try {
      amount = rupeesToPaise(String(formData.get('amount') || ''))
    } catch (error) {
      setError(error.message)
      return
    }
    onSubmittingChange(true)
    transferMutation.mutate({
      from_account_id: source.id,
      to_account_id: destination.id,
      amount,
      note: String(formData.get('note') || '').trim(),
      date: formData.get('date'),
    })
  }

  if (accountsQuery.isPending) return <p role="status" className="finance-status">Loading accounts…</p>
  if (accountsQuery.isError && !accountsQuery.data) {
    return <p role="alert" className="text-sm text-destructive">{accountsQuery.error.response?.data?.msg || 'Unable to load accounts.'}</p>
  }
  if (accounts.length < 2) return <p className="finance-status">Create at least two accounts to transfer money between them.</p>

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="fromAccountId">From account</Label>
          <select id="fromAccountId" name="fromAccountId" className="finance-select" value={String(source.id)} onChange={(event) => {
            setSourceChoice(event.target.value)
            if (event.target.value === destinationChoice) setDestinationChoice('')
          }} disabled={pending} required>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {formatBudgetAmount(account.balance)}</option>)}
          </select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="toAccountId">To account</Label>
          <select id="toAccountId" name="toAccountId" className="finance-select" value={destination ? String(destination.id) : ''} onChange={(event) => setDestinationChoice(event.target.value)} disabled={pending} required>
            <option value="" disabled>Select destination</option>
            {destinations.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="transferAmount">Amount (₹)</Label>
          <Input id="transferAmount" name="amount" type="text" inputMode="decimal" placeholder="0.00" className="h-11" readOnly={pending} required />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="transferDate">Date</Label>
          <Input id="transferDate" name="date" type="date" defaultValue={localDateValue()} className="h-11" readOnly={pending} required />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="transferNote">Note (optional)</Label>
        <Input id="transferNote" name="note" maxLength={500} placeholder="e.g. Move savings" className="h-11" readOnly={pending} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button className="h-12 w-full rounded-xl" type="submit" disabled={pending}>
        {pending ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : <ArrowLeftRight aria-hidden="true" />}
        {pending ? 'Transferring…' : 'Transfer funds'}
      </Button>
    </form>
  )
}

export default function AccountActionDialog({ dialog, accountsQuery, onClose, onClosed }) {
  const [submitting, setSubmitting] = useState(false)
  const isTransfer = dialog.kind === 'transfer'
  const Form = isTransfer ? TransferForm : AddAccountForm

  return (
    <ResponsiveDialog
      open={dialog.open}
      mobile={dialog.mobile}
      title={isTransfer ? 'Transfer between accounts' : 'Add an account'}
      description={isTransfer ? 'Move money between your accounts and record both sides in their ledgers.' : 'The opening balance is recorded in the new account’s ledger.'}
      trigger={dialog.trigger}
      busy={submitting}
      onClose={onClose}
      onClosed={onClosed}
    >
      <Form accountsQuery={accountsQuery} onSaved={onClose} onSubmittingChange={setSubmitting} />
    </ResponsiveDialog>
  )
}
