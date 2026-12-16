import { useEffect, useState } from 'react'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, LoaderCircle, Plus, WalletCards } from 'lucide-react'
import { toast } from 'sonner'
import CycleAllocationForm, { CycleAllocationTotals } from '@/components/CycleAllocationForm'
import PageHeader from '@/components/PageHeader'
import ResponsiveDialog from '@/components/ResponsiveDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCycleDate } from '@/lib/cycleBudget'
import { Link } from 'react-router-dom'
import { listAccounts } from '@/services/accountService'
import {
  closeCycle,
  createCycle,
  getActiveCycle,
  getCycle,
  listCycles,
  updateCycle,
} from '@/services/cycleService'

const pageSize = 10
const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
})
const percentFormatter = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 1 })
const dialogTitles = {
  create: 'Create salary cycle',
  details: 'Salary cycle details',
  edit: 'Edit salary cycle',
  close: 'Close salary cycle',
  allocate: 'Allocate cycle budget',
}
const dialogDescriptions = {
  create: 'Enter the salary in rupees.',
  edit: 'Update the cycle details. Enter the salary in rupees.',
  close: 'Review the balance and choose whether to carry it forward.',
}

function CycleMeter({ label, fraction, valueText, role, fillClass }) {
  const width = Math.max(0, Math.min(1, fraction)) * 100

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-semibold tabular-nums">{percentFormatter.format(fraction)}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-chart-track"
        role={role}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={width}
        aria-valuetext={valueText}
      >
        <div className={`h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none ${fillClass}`} style={{ width: `${width}%` }} />
      </div>
      {valueText && <p className="text-xs text-muted-foreground">{valueText}</p>}
    </div>
  )
}

function rupeesToPaise(value) {
  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) {
    throw new Error('Enter a valid amount with up to 2 decimal places.')
  }

  const paise = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new Error('Salary must be a positive amount.')
  }
  return paise
}

export default function SalaryCyclesPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState(null)
  const dialogMode = dialog?.mode ?? null
  const selectedCycleId = dialog?.cycleId ?? null
  const [autoStartNext, setAutoStartNext] = useState(false)
  const [carryForward, setCarryForward] = useState(true)
  const allocationSaving = useIsMutating({ mutationKey: ['cycle-allocations', selectedCycleId], exact: true }) > 0

  const cyclesQuery = useQuery({
    queryKey: ['cycles', { status, page, perPage: pageSize }],
    queryFn: () => listCycles({ status, page, perPage: pageSize }),
    staleTime: 30_000,
  })
  const activeCycleQuery = useQuery({
    queryKey: ['active-cycle'],
    queryFn: getActiveCycle,
    staleTime: 30_000,
  })
  const accountsQuery = useQuery({
    queryKey: ['accounts'],
    queryFn: listAccounts,
    staleTime: 30_000,
  })
  const cycleDetailsQuery = useQuery({
    queryKey: ['cycle', selectedCycleId],
    queryFn: () => getCycle(selectedCycleId),
    enabled: Boolean(selectedCycleId) && ['details', 'edit', 'close'].includes(dialogMode),
  })

  useEffect(() => {
    if (cyclesQuery.isError) {
      toast.error(
        cyclesQuery.error.response?.data?.msg || 'Unable to load salary cycles.',
      )
    }
  }, [cyclesQuery.isError, cyclesQuery.error])

  useEffect(() => {
    if (activeCycleQuery.isError) {
      toast.error(
        activeCycleQuery.error.response?.data?.msg || 'Unable to load the active salary cycle.',
      )
    }
  }, [activeCycleQuery.isError, activeCycleQuery.error])

  useEffect(() => {
    if (accountsQuery.isError) {
      toast.error(accountsQuery.error.response?.data?.msg || 'Unable to load accounts.')
    }
  }, [accountsQuery.isError, accountsQuery.error])

  const createMutation = useMutation({
    mutationFn: createCycle,
    onSuccess: async () => {
      toast.success('Salary cycle created.')
      closeDialog()
      setPage(1)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
      ])
    },
    onError: (error) => {
      toast.error(
        error.response?.data?.msg || 'Unable to create salary cycle.',
      )
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, changes }) => updateCycle(id, changes),
    onSuccess: async (_, { id }) => {
      toast.success('Salary cycle updated.')
      closeDialog()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['cycle', id] }),
      ])
    },
    onError: (error) => {
      toast.error(error.response?.data?.msg || 'Unable to update salary cycle.')
    },
  })

  const closeMutation = useMutation({
    mutationFn: ({ id, options }) => closeCycle(id, options),
    onSuccess: async () => {
      toast.success('Salary cycle closed.')
      closeDialog()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['cycle'] }),
      ])
    },
    onError: (error) => {
      toast.error(error.response?.data?.msg || 'Unable to close salary cycle.')
    },
  })

  function openCycleDialog(event, mode, cycleId = null) {
    setAutoStartNext(false)
    setCarryForward(true)
    setDialog({
      mode,
      cycleId,
      open: true,
      mobile: !window.matchMedia('(min-width: 48rem)').matches,
      trigger: event.currentTarget,
    })
  }

  function changeDialogMode(mode) {
    setDialog((current) => current?.open ? { ...current, mode } : current)
  }

  function closeDialog() {
    setDialog((current) => current?.open ? { ...current, open: false } : current)
  }

  function handleSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)

    let salaryAmount
    try {
      salaryAmount = rupeesToPaise(String(formData.get('salaryAmount') || ''))
    } catch (error) {
      toast.error(error.message)
      return
    }

    createMutation.mutate({
      name: String(formData.get('name') || '').trim(),
      start_date: formData.get('startDate'),
      end_date: formData.get('endDate'),
      salary_amount: salaryAmount,
      account_id: Number(formData.get('accountId')),
    })
  }

  function handleEditSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)

    let salaryAmount
    try {
      salaryAmount = rupeesToPaise(String(formData.get('salaryAmount') || ''))
    } catch (error) {
      toast.error(error.message)
      return
    }

    updateMutation.mutate({
      id: selectedCycleId,
      changes: {
        name: String(formData.get('name') || '').trim(),
        start_date: formData.get('startDate'),
        end_date: formData.get('endDate'),
        salary_amount: salaryAmount,
      },
    })
  }

  function handleCloseSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const options = {
      auto_start_next: autoStartNext,
      carry_forward: carryForward,
    }

    if (autoStartNext) {
      let salaryAmount
      try {
        salaryAmount = rupeesToPaise(String(formData.get('nextSalaryAmount') || ''))
      } catch (error) {
        toast.error(error.message)
        return
      }
      options.next_cycle_name = String(formData.get('nextName') || '').trim()
      options.next_start_date = formData.get('nextStartDate')
      options.next_end_date = formData.get('nextEndDate')
      options.next_salary_amount = salaryAmount
      options.next_account_id = Number(formData.get('nextAccountId'))
    }

    closeMutation.mutate({ id: selectedCycleId, options })
  }

  const cycles = cyclesQuery.data?.data ?? []
  const meta = cyclesQuery.data?.meta
  const totalPages = Math.max(1, Math.ceil((meta?.total ?? 0) / pageSize))
  const activeCycle = activeCycleQuery.data?.data ?? null
  const elapsedDays = activeCycle?.elapsed_days ?? 0
  const remainingDays = activeCycle?.remaining_days ?? 0
  const totalDays = elapsedDays + remainingDays
  const allocatedFraction = activeCycle?.total_income > 0
    ? activeCycle.total_allocated / activeCycle.total_income
    : null
  const accounts = accountsQuery.data?.data ?? []
  const cycleDetails = cycleDetailsQuery.data?.data
  const allocationCycle = activeCycle?.id === selectedCycleId
    ? activeCycle
    : cycles.find((cycle) => cycle.id === selectedCycleId)

  return (
    <main className="finance-page">
      <section id="active-budget" className="scroll-mt-4 space-y-4">
        <PageHeader icon={CalendarDays} title="Salary cycles" description="Plan and track your budget by salary period." action={(
          <Button type="button" className="min-h-11 gap-2 rounded-xl" aria-haspopup="dialog" onClick={(event) => openCycleDialog(event, 'create')}>
            <Plus className="size-4" aria-hidden="true" />
            Create cycle
          </Button>
        )} />

        {activeCycle && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">Active cycle</p>
                  <h2 className="text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{activeCycle.name}</h2>
                  <p className="text-xs text-muted-foreground">{formatCycleDate(activeCycle.start_date)} – {formatCycleDate(activeCycle.end_date)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" className="min-h-11 rounded-xl" aria-haspopup="dialog" onClick={(event) => openCycleDialog(event, 'allocate', activeCycle.id)}>
                    Allocate
                  </Button>
                  <Button type="button" variant="outline" className="min-h-11 rounded-xl" aria-haspopup="dialog" onClick={(event) => openCycleDialog(event, 'details', activeCycle.id)}>
                    View details
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
                {totalDays > 0 && (
                  <CycleMeter
                    label="Cycle timeline"
                    fraction={elapsedDays / totalDays}
                    valueText={elapsedDays > 0
                      ? `Day ${elapsedDays} of ${totalDays} · ${remainingDays} ${remainingDays === 1 ? 'day' : 'days'} remaining`
                      : `Starts ${formatCycleDate(activeCycle.start_date)} · ${totalDays} days scheduled`}
                    role="progressbar"
                    fillClass="bg-chart-actual"
                  />
                )}
                {allocatedFraction !== null && (
                  <CycleMeter
                    label="Budget allocated"
                    fraction={allocatedFraction}
                    valueText={activeCycle.unallocated < 0
                      ? `${currencyFormatter.format(-activeCycle.unallocated / 100)} overallocated`
                      : undefined}
                    role="meter"
                    fillClass={allocatedFraction > 1 ? 'bg-destructive' : 'bg-chart-planned'}
                  />
                )}
              </div>
              <CycleAllocationTotals
                income={activeCycle.total_income}
                allocated={activeCycle.total_allocated}
                unallocated={activeCycle.unallocated}
              />
            </CardContent>
          </Card>
        )}
        {activeCycleQuery.isPending && <p role="status" className="finance-status">Loading the active cycle…</p>}
        {activeCycleQuery.isError && !activeCycle && <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive">The active cycle could not be loaded.</p>}
        {activeCycleQuery.isSuccess && !activeCycle && <p className="finance-status">Create a salary cycle to start allocating a budget.</p>}
      </section>

      <section aria-labelledby="cycle-history" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="cycle-history" className="text-lg font-semibold tracking-tight">Cycle history</h2>
          <Label className="flex items-center gap-2">
            <span className="text-sm">Status</span>
            <select
              className="finance-select w-auto"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="closed">Closed</option>
              <option value="draft">Draft</option>
            </select>
          </Label>
        </div>

        {cyclesQuery.isPending && (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Loading salary cycles…
          </div>
        )}
        {cyclesQuery.isError && <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive">Salary cycle history could not be loaded.</p>}

        {!cyclesQuery.isPending && !cyclesQuery.isError && cycles.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
              <WalletCards className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">{status ? 'No cycles with this status' : 'No salary cycles yet'}</p>
              <p className="text-sm text-muted-foreground">
                {status ? 'Choose a different status to see other cycles.' : 'Create a cycle to start organizing your budget.'}
              </p>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {cycles.map((cycle) => (
            <Card key={cycle.id}>
              <CardHeader className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 text-base font-semibold tracking-tight [overflow-wrap:anywhere]">{cycle.name}</h3>
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs capitalize">
                  {cycle.status}
                </span>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  {formatCycleDate(cycle.start_date)} – {formatCycleDate(cycle.end_date)}
                </p>
                <p className="text-xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]">
                  {currencyFormatter.format(cycle.salary_amount / 100)}
                </p>
                {cycle.status === 'active' && activeCycle?.id === cycle.id && (
                  <CycleAllocationTotals
                    income={activeCycle.total_income}
                    allocated={activeCycle.total_allocated}
                    unallocated={activeCycle.unallocated}
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="min-h-11" aria-haspopup="dialog" onClick={(event) => openCycleDialog(event, 'details', cycle.id)}>
                    View details
                  </Button>
                  {cycle.status === 'active' && (
                    <Button type="button" className="min-h-11" aria-haspopup="dialog" onClick={(event) => openCycleDialog(event, 'allocate', cycle.id)}>
                      Allocate
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {meta && meta.total > 0 && (
          <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Cycle pages">
            <p className="text-sm text-muted-foreground">
              Page {page} of {totalPages} · {meta.total} cycle{meta.total === 1 ? '' : 's'}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={page <= 1 || cyclesQuery.isFetching}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={page >= totalPages || cyclesQuery.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </nav>
        )}
      </section>

      {dialog && (
        <ResponsiveDialog
          open={dialog.open}
          mobile={dialog.mobile}
          trigger={dialog.trigger}
          title={dialogTitles[dialogMode]}
          description={dialogMode === 'allocate' ? (
            <>
              {allocationCycle?.name && <span className="block font-medium text-foreground [overflow-wrap:anywhere]">{allocationCycle.name}</span>}
              Estimate spending and savings for this cycle.
            </>
          ) : dialogDescriptions[dialogMode]}
          busy={allocationSaving || createMutation.isPending || updateMutation.isPending || closeMutation.isPending}
          onClose={closeDialog}
          onClosed={() => setDialog((current) => current?.open ? current : null)}
        >
          {dialogMode === 'allocate' && <CycleAllocationForm key={selectedCycleId} cycleId={selectedCycleId} />}
          {dialogMode === 'create' && (
            <form className="space-y-4" onSubmit={handleSubmit}>
              {accounts.length === 0 && (
                <div className="rounded-lg border border-dashed p-4 text-sm">
                  <p className="font-medium">Create an account first</p>
                  <p className="mt-1 text-muted-foreground">
                    The cycle salary is deposited into an account and tracked as an income transaction.
                  </p>
                  <Link className="mt-2 inline-flex min-h-11 items-center text-selection underline-offset-4 hover:underline" to="/accounts">
                    Set up an account
                  </Link>
                </div>
              )}
              {accounts.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="accountId">Deposit salary into</Label>
                  <select
                    id="accountId"
                    name="accountId"
                    className="finance-select"
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>Select an account</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name} · {currencyFormatter.format(account.balance / 100)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="cycleName">Cycle name</Label>
                <Input
                  id="cycleName"
                  name="name"
                  maxLength={100}
                  placeholder="e.g. December 2026"
                  className="h-11"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="startDate">Start date</Label>
                <Input id="startDate" name="startDate" type="date" className="h-11" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="endDate">End date</Label>
                <Input id="endDate" name="endDate" type="date" className="h-11" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="salaryAmount">Salary amount (₹)</Label>
                <Input
                  id="salaryAmount"
                  name="salaryAmount"
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g. 25000.00"
                  className="h-11"
                  required
                />
              </div>
              <Button className="h-12 w-full rounded-xl" type="submit" disabled={createMutation.isPending || accounts.length === 0}>
                {createMutation.isPending
                  ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  : <Plus className="size-4" aria-hidden="true" />}
                {createMutation.isPending ? 'Creating cycle…' : 'Create cycle'}
              </Button>
            </form>
          )}

          {['details', 'edit', 'close'].includes(dialogMode) && (
            cycleDetailsQuery.isPending
              ? (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  Loading cycle details…
                </div>
              )
              : cycleDetailsQuery.isError
                ? <p role="alert" className="text-sm text-destructive">Unable to load cycle details.</p>
                : cycleDetails && (
                  <>
                    {dialogMode === 'details' && (
                      <div className="space-y-4">
                        <dl className="grid grid-cols-2 gap-3 text-sm [overflow-wrap:anywhere] [&>div]:min-w-0">
                          <div><dt className="text-muted-foreground">Status</dt><dd className="capitalize">{cycleDetails.status}</dd></div>
                          <div><dt className="text-muted-foreground">Dates</dt><dd>{formatCycleDate(cycleDetails.start_date)} – {formatCycleDate(cycleDetails.end_date)}</dd></div>
                          <div><dt className="text-muted-foreground">Income</dt><dd>{currencyFormatter.format(cycleDetails.total_income / 100)}</dd></div>
                          <div><dt className="text-muted-foreground">Expenses</dt><dd>{currencyFormatter.format(cycleDetails.total_expense / 100)}</dd></div>
                          {cycleDetails.savings_contributions > 0 && (
                            <div><dt className="text-muted-foreground">Savings contributions</dt><dd>{currencyFormatter.format(cycleDetails.savings_contributions / 100)}</dd></div>
                          )}
                          <div><dt className="text-muted-foreground">Allocated</dt><dd>{currencyFormatter.format(cycleDetails.total_allocated / 100)}</dd></div>
                          <div><dt className="text-muted-foreground">Unallocated</dt><dd>{currencyFormatter.format(cycleDetails.unallocated / 100)}</dd></div>
                        </dl>
                        <div className="flex flex-wrap gap-2">
                          {cycleDetails.status !== 'closed' && (
                            <Button type="button" className="min-h-11 rounded-xl" onClick={() => changeDialogMode('edit')}>Edit cycle</Button>
                          )}
                          {cycleDetails.status === 'active' && (
                            <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={() => changeDialogMode('close')}>
                              Close cycle
                            </Button>
                          )}
                        </div>
                      </div>
                    )}

                    {dialogMode === 'edit' && (
                      <form className="space-y-4" onSubmit={handleEditSubmit}>
                        <div className="space-y-2">
                          <Label htmlFor="editCycleName">Cycle name</Label>
                          <Input id="editCycleName" name="name" maxLength={100} defaultValue={cycleDetails.name} className="h-11" required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="editStartDate">Start date</Label>
                          <Input id="editStartDate" name="startDate" type="date" defaultValue={cycleDetails.start_date} className="h-11" required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="editEndDate">End date</Label>
                          <Input id="editEndDate" name="endDate" type="date" defaultValue={cycleDetails.end_date} className="h-11" required />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="editSalaryAmount">Salary amount (₹)</Label>
                          <Input id="editSalaryAmount" name="salaryAmount" type="text" inputMode="decimal" defaultValue={(cycleDetails.salary_amount / 100).toFixed(2)} className="h-11" required />
                        </div>
                        <Button className="h-12 w-full rounded-xl" type="submit" disabled={updateMutation.isPending}>
                          {updateMutation.isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                          {updateMutation.isPending ? 'Saving changes…' : 'Save changes'}
                        </Button>
                      </form>
                    )}

                    {dialogMode === 'close' && (
                      <form className="space-y-4" onSubmit={handleCloseSubmit}>
                        <p className="text-sm">
                          Closing balance: {currencyFormatter.format((cycleDetails.total_income - cycleDetails.total_expense - (cycleDetails.savings_contributions ?? 0)) / 100)}
                        </p>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={carryForward}
                            onChange={(event) => setCarryForward(event.target.checked)}
                          />
                          Use the signed closing balance as carry-forward
                        </label>
                        <p className="text-xs text-muted-foreground">
                          The balance is applied to a next cycle only if you start one now.
                        </p>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={autoStartNext}
                            onChange={(event) => setAutoStartNext(event.target.checked)}
                          />
                          Start the next cycle now
                        </label>
                        {autoStartNext && (
                          <>
                            <div className="space-y-2">
                              <Label htmlFor="nextCycleName">Next cycle name</Label>
                              <Input id="nextCycleName" name="nextName" maxLength={100} className="h-11" required />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="nextStartDate">Start date</Label>
                              <Input id="nextStartDate" name="nextStartDate" type="date" className="h-11" required />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="nextEndDate">End date</Label>
                              <Input id="nextEndDate" name="nextEndDate" type="date" className="h-11" required />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="nextSalaryAmount">Salary amount (₹)</Label>
                              <Input id="nextSalaryAmount" name="nextSalaryAmount" type="text" inputMode="decimal" className="h-11" required />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="nextAccountId">Deposit salary into</Label>
                              <select
                                id="nextAccountId"
                                name="nextAccountId"
                                className="finance-select"
                                defaultValue=""
                                required
                              >
                                <option value="" disabled>Select an account</option>
                                {accounts.map((account) => (
                                  <option key={account.id} value={account.id}>
                                    {account.name} · {currencyFormatter.format(account.balance / 100)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </>
                        )}
                        <Button className="h-12 w-full rounded-xl" type="submit" disabled={closeMutation.isPending}>
                          {closeMutation.isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                          {closeMutation.isPending ? 'Closing cycle…' : 'Confirm close'}
                        </Button>
                      </form>
                    )}
                  </>
                )
          )}
        </ResponsiveDialog>
      )}
    </main>
  )
}
