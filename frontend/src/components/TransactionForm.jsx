import { useEffect, useId, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Plus, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import TransactionChoices from '@/components/TransactionChoices'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { accountIcons, transactionCategoryOptions, transactionTypes } from '@/constants/transactionOptions'
import { useAuth } from '@/context/AuthContext'
import { useAccounts, useActiveCycle, useCategories } from '@/hooks/useTransactionQueries'
import { formatBudgetAmount } from '@/lib/cycleBudget'
import { getBudgetVsActual } from '@/services/analyticsService'
import { createTransaction } from '@/services/transactionService'

function parseAmount(value) {
  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) return { paise: null, error: 'Enter a valid amount with up to 2 decimal places.' }
  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  if (!Number.isSafeInteger(paise) || paise <= 0) return { paise: null, error: 'Amount must be positive.' }
  return { paise, error: null }
}

function CategoryBudgetDetails({ category, query, allocated, recorded, isIncome }) {
  if (query.isPending) {
    return <p className="mt-3 text-sm text-muted-foreground" role="status">Loading the category allocation…</p>
  }
  if (query.isError) {
    return <p className="mt-3 text-sm text-muted-foreground" role="status">Category allocation unavailable.</p>
  }
  if (allocated <= 0) {
    return (
      <p className="mt-3 text-sm text-muted-foreground">
        No planned limit for {category}.{recorded > 0 && ` ${formatBudgetAmount(recorded)} recorded this cycle.`}
      </p>
    )
  }

  const remaining = allocated - recorded
  return (
    <div className="mt-3 space-y-2 rounded-lg border bg-muted/40 p-3">
      <p className="text-sm font-semibold">{category} budget</p>
      <dl className={`grid gap-3 text-sm ${isIncome ? '' : 'grid-cols-2 sm:grid-cols-3'}`}>
        <div>
          <dt className="text-xs text-muted-foreground">Planned limit</dt>
          <dd className="mt-1 font-medium tabular-nums">{formatBudgetAmount(allocated)}</dd>
        </div>
        {!isIncome && (
          <>
            <div>
              <dt className="text-xs text-muted-foreground">Recorded outflow</dt>
              <dd className="mt-1 font-medium tabular-nums">{formatBudgetAmount(recorded)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Left in plan</dt>
              <dd className="mt-1 font-medium tabular-nums">{formatBudgetAmount(Math.max(0, remaining))}</dd>
              {remaining < 0 && <dd className="text-xs text-destructive">{formatBudgetAmount(-remaining)} over plan</dd>}
            </div>
          </>
        )}
      </dl>
    </div>
  )
}

export default function TransactionForm({ compact = false, initialType = 'expense', initialCategory = '', onSaved, onSubmittingChange }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const accountStorageKey = `finance:last-transaction-account:${user?.id}`
  const formId = useId()
  const formRef = useRef(null)
  const amountRef = useRef(null)
  const [transactionType, setTransactionType] = useState(initialType)
  const [categoryChoice, setCategoryChoice] = useState(initialCategory)
  const [accountChoice, setAccountChoice] = useState(() => {
    try {
      return localStorage.getItem(accountStorageKey) ?? ''
    } catch {
      return ''
    }
  })
  const [missingChoice, setMissingChoice] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [saveError, setSaveError] = useState('')
  const accountsQuery = useAccounts()
  const categoriesQuery = useCategories()
  const activeCycleQuery = useActiveCycle()
  const accounts = accountsQuery.data?.data ?? []
  const categories = categoriesQuery.data?.data ?? []
  const activeCycle = activeCycleQuery.data?.data
  const cycleId = activeCycle?.id
  const categoryBudgetQuery = useQuery({
    queryKey: ['analytics', 'budget-vs-actual', cycleId],
    queryFn: () => getBudgetVsActual(cycleId),
    enabled: Boolean(cycleId),
    staleTime: 30_000,
  })
  const canSaveToCycle = activeCycle?.id && !activeCycleQuery.isError
  const categoryBudgets = new Map(
    (categoryBudgetQuery.data?.data ?? []).map((row) => [String(row.category_id), row]),
  )
  const categoryOptions = transactionCategoryOptions(categories, transactionType).map((option) => {
    if (!categoryBudgetQuery.isSuccess) return option
    const allocated = categoryBudgets.get(option.value)?.allocated ?? 0
    return {
      ...option,
      detail: allocated > 0 ? `${formatBudgetAmount(allocated)} planned` : 'No allocation',
    }
  })
  const selectedCategory = categoryOptions.find((option) => option.value === categoryChoice)
  const categoryBudget = categoryBudgets.get(categoryChoice)
  const allocated = categoryBudget?.allocated ?? 0
  const recorded = (categoryBudget?.expenses ?? 0) + (categoryBudget?.savings ?? 0)
  const { paise, error: amountError } = parseAmount(amountInput)
  const overPlan = selectedCategory && categoryBudgetQuery.isSuccess && transactionType !== 'income' && allocated > 0 && paise !== null
    ? Math.max(0, recorded + paise - allocated)
    : 0
  const accountOptions = accounts.map((account) => ({
    value: String(account.id),
    label: account.name,
    detail: formatBudgetAmount(account.balance),
    Icon: accountIcons[account.type] ?? Wallet,
  }))
  const selectedAccount = accountOptions.find((option) => option.value === accountChoice)
  const canFocusAmount = Boolean(initialCategory) && accountsQuery.isSuccess && categoriesQuery.isSuccess && accounts.length > 0

  useEffect(() => {
    if (canFocusAmount) amountRef.current?.focus()
  }, [canFocusAmount])

  const saveMutation = useMutation({
    mutationFn: async (transaction) => {
      const { data: response } = await activeCycleQuery.refetch({ throwOnError: true })
      const cycleId = response?.data?.id
      if (!cycleId) throw new Error('Start an active salary cycle before recording a transaction.')
      return createTransaction({ ...transaction, cycle_id: cycleId })
    },
    onSuccess: async (_, transaction) => {
      try {
        localStorage.setItem(accountStorageKey, String(transaction.account_id))
      } catch {
        // Account memory is optional when storage is unavailable.
      }
      if (onSaved) {
        onSaved()
      } else {
        formRef.current?.reset()
        setTransactionType('expense')
        setCategoryChoice('')
        setAccountChoice(String(transaction.account_id))
        setMissingChoice('')
        setAmountInput('')
      }
      toast.success('Transaction recorded.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['analytics', 'budget-vs-actual'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['account-transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['cycle'] }),
      ])
    },
    onError: (error) => {
      const message = error.response?.data?.msg || error.message || 'Unable to save transaction.'
      if (compact) setSaveError(message)
      else toast.error(message)
      if (error.response?.status === 409) void activeCycleQuery.refetch()
    },
    onSettled: () => onSubmittingChange?.(false),
  })

  function handleSave(event) {
    event.preventDefault()
    if (saveMutation.isPending || !canSaveToCycle) return
    setSaveError('')
    const formData = new FormData(event.currentTarget)
    if (!selectedCategory) {
      setMissingChoice('category')
      event.currentTarget.querySelector('input[name="categoryChoice"]')?.focus()
      return
    }
    if (!selectedAccount) {
      setMissingChoice('account')
      event.currentTarget.querySelector('input[name="accountChoice"]')?.focus()
      return
    }
    if (amountError) {
      if (compact) {
        setSaveError(amountError)
        amountRef.current?.focus()
      } else toast.error(amountError)
      return
    }
    onSubmittingChange?.(true)
    saveMutation.mutate({
      type: transactionType,
      amount: paise,
      category_id: Number(selectedCategory.value),
      account_id: Number(selectedAccount.value),
      note: String(formData.get('note') || '').trim(),
    })
  }

  const amountField = (
    <div className="space-y-2">
      <Label htmlFor={`${formId}-amount`}>{compact ? 'Amount' : 'Amount (₹)'}</Label>
      <div className={compact ? 'flex min-w-0 items-center gap-2 rounded-xl border border-input bg-card px-3 focus-within:ring-2 focus-within:ring-ring' : undefined}>
        {compact && <span className="text-3xl font-semibold" aria-hidden="true">₹</span>}
        <Input
          ref={amountRef}
          id={`${formId}-amount`}
          name="amount"
          type="text"
          inputMode="decimal"
          value={amountInput}
          onChange={(event) => setAmountInput(event.target.value)}
          aria-describedby={overPlan > 0 ? `${formId}-budget-warning` : undefined}
          className={compact ? 'h-16 min-w-0 border-0 bg-transparent px-0 text-4xl font-semibold tabular-nums shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:text-4xl' : 'h-11'}
          placeholder={compact ? '0.00' : undefined}
          readOnly={saveMutation.isPending}
          required
        />
      </div>
      {overPlan > 0 && (
        <p id={`${formId}-budget-warning`} role="status" className="text-sm text-destructive">
          This would put {selectedCategory.label} {formatBudgetAmount(overPlan)} over its plan.
        </p>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      {!compact && canSaveToCycle && (
        <p className="text-sm text-muted-foreground">
          Active salary cycle <span className="font-medium text-foreground">{activeCycle.name}</span>
        </p>
      )}
      {activeCycleQuery.isPending && (
        <p role="status" className="text-sm text-muted-foreground">Checking the active salary cycle…</p>
      )}
      {activeCycleQuery.isError && (
        <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
          {activeCycleQuery.error.response?.data?.msg || 'The active salary cycle could not be loaded.'}
        </p>
      )}
      {activeCycleQuery.isSuccess && !activeCycle?.id && (
        <div className="rounded-lg border border-dashed p-4 text-sm">
          <p className="font-medium">Start a salary cycle to record a transaction</p>
          <Link className="mt-2 inline-flex min-h-11 items-center text-selection underline-offset-4 hover:underline" to="/cycles">
            Go to salary cycles
          </Link>
        </div>
      )}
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
          <Link className="mt-2 inline-flex min-h-11 items-center text-selection underline-offset-4 hover:underline" to="/accounts">
            Set up an account
          </Link>
        </div>
      ) : (
        <form
          ref={formRef}
          className={compact ? 'grid gap-4' : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'}
          onSubmit={handleSave}
        >
          <TransactionChoices
            label="Type"
            name="transactionType"
            options={transactionTypes}
            value={transactionType}
            onChange={(type) => {
              setTransactionType(type)
              setCategoryChoice('')
              if (missingChoice === 'category') setMissingChoice('')
            }}
            disabled={saveMutation.isPending}
            equalWidth
            compact={compact}
          />
          {compact && amountField}
          <TransactionChoices
            label="Category"
            name="categoryChoice"
            options={categoryOptions}
            value={categoryChoice}
            onChange={(option) => {
              setCategoryChoice(option)
              if (missingChoice === 'category') setMissingChoice('')
            }}
            error={missingChoice === 'category' ? 'Choose a category.' : undefined}
            disabled={saveMutation.isPending}
            compact={compact}
          >
            {categoryOptions.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No categories for this type.{' '}
                <Link className="font-medium text-selection underline-offset-4 hover:underline" to="/categories">
                  Manage categories
                </Link>
              </p>
            )}
            {!compact && cycleId && selectedCategory && (
              <CategoryBudgetDetails
                category={selectedCategory.label}
                query={categoryBudgetQuery}
                allocated={allocated}
                recorded={recorded}
                isIncome={transactionType === 'income'}
              />
            )}
          </TransactionChoices>
          {!compact && amountField}
          <TransactionChoices
            label="Account"
            name="accountChoice"
            options={accountOptions}
            value={selectedAccount?.value ?? ''}
            onChange={(option) => {
              setAccountChoice(option)
              if (missingChoice === 'account') setMissingChoice('')
            }}
            error={missingChoice === 'account' ? 'Choose an account.' : undefined}
            disabled={saveMutation.isPending}
            compact={compact}
          />
          <div className={compact ? 'space-y-2' : 'space-y-2 sm:col-span-2 lg:col-span-3'}>
            <Label htmlFor={`${formId}-note`}>{compact ? 'Note (optional)' : 'Note'}</Label>
            <Input id={`${formId}-note`} name="note" maxLength={500} placeholder="What was this transaction for?" className="h-11" readOnly={saveMutation.isPending} />
          </div>
          {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
          <Button className={compact ? 'h-12 w-full' : 'min-h-11 sm:col-span-2 lg:col-span-3'} type="submit" disabled={saveMutation.isPending || categoryOptions.length === 0 || !canSaveToCycle}>
            {saveMutation.isPending
              ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              : <Plus className="size-4" aria-hidden="true" />}
            {saveMutation.isPending ? 'Saving…' : 'Record transaction'}
          </Button>
        </form>
      )}
    </div>
  )
}
