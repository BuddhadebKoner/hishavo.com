import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Plus, WalletCards, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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

function formatCycleDate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export default function SalaryCyclesPage() {
  const queryClient = useQueryClient()
  const formRef = useRef(null)
  const editFormRef = useRef(null)
  const dialogRef = useRef(null)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [dialogMode, setDialogMode] = useState(null)
  const [selectedCycleId, setSelectedCycleId] = useState(null)
  const [autoStartNext, setAutoStartNext] = useState(false)
  const [carryForward, setCarryForward] = useState(true)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (dialogMode && !dialog.open) {
      dialog.showModal()
    } else if (!dialogMode && dialog.open) {
      dialog.close()
    }
  }, [dialogMode])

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
      formRef.current?.reset()
      setDialogMode(null)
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
    onSuccess: async () => {
      toast.success('Salary cycle updated.')
      setDialogMode(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cycles'] }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['cycle', selectedCycleId] }),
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
      setDialogMode(null)
      setSelectedCycleId(null)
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

  function openCycleDialog(mode, cycleId = null) {
    setSelectedCycleId(cycleId)
    setAutoStartNext(false)
    setCarryForward(true)
    setDialogMode(mode)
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
  const accounts = accountsQuery.data?.data ?? []
  const cycleDetails = cycleDetailsQuery.data?.data

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <section className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Salary cycles</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Organize your budget by salary period.
            </p>
          </div>
          <Button className="min-h-11" onClick={() => openCycleDialog('create')}>
            <Plus className="size-4" aria-hidden="true" />
            Create cycle
          </Button>
        </header>

        {activeCycle && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">Active cycle</p>
                  <h2 className="text-lg font-semibold">{activeCycle.name}</h2>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openCycleDialog('details', activeCycle.id)}
                >
                  View details
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex justify-between gap-3 text-sm">
                <span>{activeCycle.elapsed_days} days elapsed</span>
                <span>{activeCycle.remaining_days} days remaining</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label="Cycle progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={activeCycle.progress_percent}
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${activeCycle.progress_percent}%` }}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                {currencyFormatter.format(activeCycle.unallocated / 100)} unallocated
              </p>
            </CardContent>
          </Card>
        )}

        <Label className="flex w-fit items-center gap-2">
          <span className="text-sm">Status</span>
          <select
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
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

        {cyclesQuery.isPending && (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Loading salary cycles…
          </div>
        )}

        {!cyclesQuery.isPending && !cyclesQuery.isError && cycles.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
              <WalletCards className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">No salary cycles yet</p>
              <p className="text-sm text-muted-foreground">
                Create a cycle to start organizing your budget.
              </p>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {cycles.map((cycle) => (
            <Card key={cycle.id}>
              <CardHeader className="flex-row items-start justify-between gap-3">
                <h2 className="min-w-0 break-words text-base font-semibold">{cycle.name}</h2>
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs capitalize">
                  {cycle.status}
                </span>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  {formatCycleDate(cycle.start_date)} – {formatCycleDate(cycle.end_date)}
                </p>
                <p className="text-lg font-medium">
                  {currencyFormatter.format(cycle.salary_amount / 100)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openCycleDialog('details', cycle.id)}
                >
                  View details
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        {meta && meta.total > 0 && (
          <nav className="flex items-center justify-between gap-3" aria-label="Cycle pages">
            <p className="text-sm text-muted-foreground">
              Page {page} of {totalPages} · {meta.total} cycle{meta.total === 1 ? '' : 's'}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1 || cyclesQuery.isFetching}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={page >= totalPages || cyclesQuery.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </nav>
        )}
      </section>

      <dialog
        ref={dialogRef}
        aria-labelledby="cycle-dialog-title"
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/50"
        onClose={() => setDialogMode(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close()
        }}
      >
        <Card className="border-0 shadow-none ring-0">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <h2 id="cycle-dialog-title" className="text-xl font-semibold">
                {dialogMode === 'create' && 'Create salary cycle'}
                {dialogMode === 'details' && 'Salary cycle details'}
                {dialogMode === 'edit' && 'Edit salary cycle'}
                {dialogMode === 'close' && 'Close salary cycle'}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {dialogMode === 'create' && 'Salary is entered in rupees and saved in paise.'}
                {dialogMode === 'edit' && 'Update the cycle details. Salary is entered in rupees.'}
                {dialogMode === 'close' && 'Review the balance and choose whether to carry it forward.'}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-11 shrink-0"
              aria-label="Close salary cycle dialog"
              onClick={() => dialogRef.current?.close()}
            >
              <X aria-hidden="true" />
            </Button>
          </CardHeader>
          <CardContent>
            {dialogMode === 'create' && (
              <form ref={formRef} className="space-y-4" onSubmit={handleSubmit}>
                {accounts.length === 0 && (
                  <div className="rounded-lg border border-dashed p-4 text-sm">
                    <p className="font-medium">Create an account first</p>
                    <p className="mt-1 text-muted-foreground">
                      The cycle salary is deposited into an account and tracked as an income transaction.
                    </p>
                    <Link className="mt-2 inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline" to="/accounts">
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
                      className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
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
                <Button className="min-h-11 w-full" type="submit" disabled={createMutation.isPending || accounts.length === 0}>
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
                          <dl className="grid grid-cols-2 gap-3 text-sm">
                            <div><dt className="text-muted-foreground">Status</dt><dd className="capitalize">{cycleDetails.status}</dd></div>
                            <div><dt className="text-muted-foreground">Dates</dt><dd>{formatCycleDate(cycleDetails.start_date)} – {formatCycleDate(cycleDetails.end_date)}</dd></div>
                            <div><dt className="text-muted-foreground">Income</dt><dd>{currencyFormatter.format(cycleDetails.total_income / 100)}</dd></div>
                            <div><dt className="text-muted-foreground">Expenses</dt><dd>{currencyFormatter.format(cycleDetails.total_expense / 100)}</dd></div>
                            <div><dt className="text-muted-foreground">Allocated</dt><dd>{currencyFormatter.format(cycleDetails.total_allocated / 100)}</dd></div>
                            <div><dt className="text-muted-foreground">Unallocated</dt><dd>{currencyFormatter.format(cycleDetails.unallocated / 100)}</dd></div>
                          </dl>
                          <div className="flex flex-wrap gap-2">
                            {cycleDetails.status !== 'closed' && (
                              <Button type="button" onClick={() => setDialogMode('edit')}>Edit cycle</Button>
                            )}
                            {cycleDetails.status === 'active' && (
                              <Button type="button" variant="outline" onClick={() => setDialogMode('close')}>
                                Close cycle
                              </Button>
                            )}
                          </div>
                        </div>
                      )}

                      {dialogMode === 'edit' && (
                        <form ref={editFormRef} className="space-y-4" onSubmit={handleEditSubmit}>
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
                          <Button className="min-h-11 w-full" type="submit" disabled={updateMutation.isPending}>
                            {updateMutation.isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                            {updateMutation.isPending ? 'Saving changes…' : 'Save changes'}
                          </Button>
                        </form>
                      )}

                      {dialogMode === 'close' && (
                        <form className="space-y-4" onSubmit={handleCloseSubmit}>
                          <p className="text-sm">
                            Closing balance: {currencyFormatter.format((cycleDetails.total_income - cycleDetails.total_expense) / 100)}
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
                                  className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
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
                          <Button className="min-h-11 w-full" type="submit" disabled={closeMutation.isPending}>
                            {closeMutation.isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                            {closeMutation.isPending ? 'Closing cycle…' : 'Confirm close'}
                          </Button>
                        </form>
                      )}
                    </>
                  )
            )}
          </CardContent>
        </Card>
      </dialog>
    </main>
  )
}
