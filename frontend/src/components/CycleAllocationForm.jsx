import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import CategoryMark from '@/components/CategoryMark'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { flattenCategories } from '@/constants/transactionOptions'
import { listCategories } from '@/services/categoryService'
import { listCycleAllocations, setCycleAllocation } from '@/services/cycleService'

const currencyFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

function parseAllocation(value) {
  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/)
  if (!match) return null
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(paise) ? paise : null
}

export function CycleAllocationTotals({ income, allocated, unallocated }) {
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3 [overflow-wrap:anywhere] sm:gap-3">
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">Cycle income</dt>
        <dd className="mt-1 font-semibold tabular-nums">{currencyFormatter.format(income / 100)}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">Allocated</dt>
        <dd className="mt-1 font-semibold tabular-nums">{currencyFormatter.format(allocated / 100)}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">Unallocated</dt>
        <dd className={`mt-1 font-semibold tabular-nums ${unallocated < 0 ? 'text-destructive' : ''}`}>
          {currencyFormatter.format(unallocated / 100)}
        </dd>
      </div>
    </dl>
  )
}

export default function CycleAllocationForm({ cycleId }) {
  const queryClient = useQueryClient()
  const amountRef = useRef(null)
  const [categoryId, setCategoryId] = useState('')
  const [amount, setAmount] = useState('')
  const allocationsKey = ['cycle-allocations', cycleId]
  const allocationsQuery = useQuery({ queryKey: allocationsKey, queryFn: () => listCycleAllocations(cycleId) })
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => listCategories(),
    staleTime: 30_000,
    refetchOnMount: 'always',
  })
  const allocations = allocationsQuery.data?.data ?? []
  const summary = allocationsQuery.data?.summary
  const pending = allocationsQuery.isPending || categoriesQuery.isPending
  const readError = allocationsQuery.error ?? categoriesQuery.error
  const categories = flattenCategories(categoriesQuery.data?.data ?? [])
  const categoriesById = new Map(categories.map((category) => [category.id, category]))
  const selectedAllocation = allocations.find((row) => String(row.category_id) === categoryId)
  const options = selectedAllocation && !categoriesById.has(selectedAllocation.category_id)
    ? [...categories, {
      id: selectedAllocation.category_id,
      name: `Category #${selectedAllocation.category_id}`,
      removalOnly: true,
    }]
    : categories
  const selectedCategory = options.find((category) => String(category.id) === categoryId)
  const previous = selectedAllocation?.allocated ?? 0
  const planned = parseAllocation(amount)
  const change = selectedCategory && planned !== null ? planned - previous : 0
  const exceedsBudget = change > 0 && change > (summary?.unallocated ?? 0)
  const amountError = selectedCategory && amount.trim() && planned === null
    ? 'Enter a nonnegative amount with up to 2 decimal places.'
    : exceedsBudget
      ? 'This amount exceeds the unallocated budget.'
      : selectedCategory?.removalOnly && planned > 0
        ? 'Set this allocation to zero to release it.'
        : ''

  const saveMutation = useMutation({
    mutationKey: allocationsKey,
    mutationFn: (allocation) => setCycleAllocation(cycleId, allocation),
    onSuccess: async () => {
      toast.success('Allocation saved.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: allocationsKey }),
        queryClient.invalidateQueries({ queryKey: ['active-cycle'] }),
        queryClient.invalidateQueries({ queryKey: ['cycle', cycleId] }),
        queryClient.invalidateQueries({ queryKey: ['analytics', 'budget-vs-actual', cycleId] }),
      ])
    },
  })

  function chooseCategory(value) {
    const saved = allocations.find((row) => String(row.category_id) === value)
    setCategoryId(value)
    setAmount(saved ? (saved.allocated / 100).toFixed(2) : '')
    saveMutation.reset()
  }

  function openSavedAllocation(categoryId) {
    chooseCategory(String(categoryId))
    requestAnimationFrame(() => amountRef.current?.focus())
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!selectedCategory || planned === null || amountError || !summary || saveMutation.isPending) return
    saveMutation.mutate({ category_id: selectedCategory.id, allocated: planned })
  }

  if (pending) {
    return (
      <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading allocations…
      </p>
    )
  }
  if (readError || !summary) {
    return <p role="alert" className="text-sm text-destructive">{readError?.response?.data?.msg || 'Unable to load allocations.'}</p>
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        {change !== 0 && <p className="text-xs font-medium text-selection">Preview before saving</p>}
        <CycleAllocationTotals
          income={summary.total_income}
          allocated={summary.total_allocated + change}
          unallocated={summary.unallocated - change}
        />
      </div>

      {options.length > 0 ? (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="allocation-category">Category</Label>
              <select
                id="allocation-category"
                className="finance-select"
                value={categoryId}
                onChange={(event) => chooseCategory(event.target.value)}
                disabled={saveMutation.isPending}
                required
              >
                <option value="" disabled>Choose a category</option>
                {options.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="allocation-amount">Planned amount (₹)</Label>
              <Input
                ref={amountRef}
                id="allocation-amount"
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value)
                  saveMutation.reset()
                }}
                disabled={!selectedCategory || saveMutation.isPending}
                aria-invalid={Boolean(amountError)}
                aria-describedby="allocation-amount-help"
                className="h-11"
                required
              />
            </div>
          </div>
          <p id="allocation-amount-help" className={`text-sm ${amountError ? 'text-destructive' : 'text-muted-foreground'}`}>
            {amountError || 'Enter ₹0 to clear this estimate.'}
          </p>
          {saveMutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {saveMutation.error.response?.data?.msg || 'Unable to save the allocation.'}
            </p>
          )}
          <Button className="min-h-11 w-full" type="submit" disabled={!selectedCategory || planned === null || Boolean(amountError) || saveMutation.isPending}>
            {saveMutation.isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            {saveMutation.isPending ? 'Saving…' : 'Save allocation'}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Create a category to start planning.{' '}
          <Link to="/categories" className="font-medium text-selection underline underline-offset-4">Go to categories</Link>
        </p>
      )}

      {allocations.length > 0 && (
        <section className="space-y-2" aria-label="Saved allocations">
          <h3 className="text-sm font-semibold">Saved allocations</h3>
          <ul className="divide-y rounded-lg border">
            {allocations.map((row) => {
              const category = categoriesById.get(row.category_id)
              const name = category?.name ?? `Category #${row.category_id}`
              return (
                <li key={row.category_id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11 w-full justify-between gap-3 rounded-none px-3"
                    aria-label={`Adjust allocation for ${name}`}
                    disabled={saveMutation.isPending}
                    onClick={() => openSavedAllocation(row.category_id)}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {category && <CategoryMark category={category} />}
                      <span className="truncate">{name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 tabular-nums">
                      {currencyFormatter.format(row.allocated / 100)}
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </span>
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
