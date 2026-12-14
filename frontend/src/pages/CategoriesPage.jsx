import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Pencil, Plus, Tags, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import SamplePicker from '@/components/SamplePicker'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { categorySamples } from '@/constants/formSamples'
import { categoryIcon } from '@/constants/transactionOptions'
import { withAvailableSampleName } from '@/lib/formSamples'
import { createCategory, deleteCategory, listCategories, updateCategory } from '@/services/categoryService'

const categoryTypes = ['expense', 'income', 'saving']
const emptyCategoryDraft = { name: '', type: 'expense', parentId: '', icon: '', color: '#6366f1' }

export default function CategoriesPage() {
  const queryClient = useQueryClient()
  const [typeFilter, setTypeFilter] = useState('')
  const [editingCategory, setEditingCategory] = useState(null)
  const [categoryDraft, setCategoryDraft] = useState(emptyCategoryDraft)
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => listCategories(),
    staleTime: 30_000,
  })
  const categories = categoriesQuery.data?.data ?? []

  useEffect(() => {
    if (categoriesQuery.isError) {
      toast.error(categoriesQuery.error.response?.data?.msg || 'Unable to load categories.')
    }
  }, [categoriesQuery.isError, categoriesQuery.error])

  const saveMutation = useMutation({
    mutationFn: ({ id, category }) => id ? updateCategory(id, category) : createCategory(category),
    onSuccess: async (_, { id }) => {
      toast.success(id ? 'Category updated.' : 'Category created.')
      resetCategoryDraft()
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to save category.'),
  })
  const loadSampleMutation = useMutation({
    mutationFn: async (sample) => {
      const { data } = await categoriesQuery.refetch()
      return withAvailableSampleName(sample, data?.data ?? [])
    },
    onSuccess: (sample) => setCategoryDraft(sample),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteCategory,
    onSuccess: async (_, id) => {
      toast.success('Category removed.')
      if (editingCategory?.id === id) resetCategoryDraft()
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to delete category.'),
  })

  const isFormPending = saveMutation.isPending || loadSampleMutation.isPending

  function resetCategoryDraft() {
    setEditingCategory(null)
    setCategoryDraft(emptyCategoryDraft)
  }

  function updateCategoryDraft(event) {
    const { name, value } = event.target
    setCategoryDraft((draft) => ({ ...draft, [name]: value }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const parentValue = String(formData.get('parentId') || '')
    saveMutation.mutate({
      id: editingCategory?.id,
      category: {
        name: String(formData.get('name') || '').trim(),
        type: formData.get('type'),
        parent_id: parentValue ? Number(parentValue) : null,
        icon: String(formData.get('icon') || '').trim(),
        color: formData.get('color'),
      },
    })
  }

  function startEditing(category) {
    setEditingCategory(category)
    setCategoryDraft({
      name: category.name,
      type: category.type,
      parentId: String(category.parent_id ?? ''),
      icon: category.icon ?? '',
      color: category.color || emptyCategoryDraft.color,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleDelete(category) {
    if (window.confirm(`Delete "${category.name}"? Categories used by transactions cannot be deleted.`)) {
      deleteMutation.mutate(category.id)
    }
  }

  const shownCategories = categories.filter((category) => !typeFilter || category.type === typeFilter)

  return (
    <main className="finance-page">
      <PageHeader icon={Tags} title="Categories" description="Organize expenses, income, and savings." />

      <Card>
        <CardHeader className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">{editingCategory ? 'Edit category' : 'Create a category'}</h2>
            <p className="text-sm text-muted-foreground">Choose a type, optional parent, icon, and color.</p>
          </div>
          {editingCategory && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-11"
              aria-label="Cancel category editing"
              onClick={resetCategoryDraft}
              disabled={isFormPending}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {!editingCategory && (
            <SamplePicker
              label="Sample category"
              samples={categorySamples}
              onLoad={loadSampleMutation.mutate}
              isPending={loadSampleMutation.isPending}
              disabled={saveMutation.isPending}
            />
          )}
          <form
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={handleSubmit}
          >
            <div className="space-y-2">
              <Label htmlFor="categoryName">Name</Label>
              <Input
                id="categoryName"
                name="name"
                maxLength={100}
                value={categoryDraft.name}
                onChange={updateCategoryDraft}
                disabled={isFormPending}
                placeholder="e.g. Groceries"
                className="h-11"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="categoryType">Type</Label>
              <select
                id="categoryType"
                name="type"
                value={categoryDraft.type}
                onChange={updateCategoryDraft}
                disabled={isFormPending}
                className="finance-select"
              >
                {categoryTypes.map((type) => (
                  <option key={type} value={type}>{type[0].toUpperCase() + type.slice(1)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="parentId">Parent category (optional)</Label>
              <select
                id="parentId"
                name="parentId"
                value={categoryDraft.parentId}
                onChange={updateCategoryDraft}
                disabled={isFormPending}
                className="finance-select"
              >
                <option value="">None — top-level category</option>
                {categories
                  .filter((category) => category.id !== editingCategory?.id)
                  .map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="categoryIcon">Icon or emoji (optional)</Label>
              <Input
                id="categoryIcon"
                name="icon"
                maxLength={100}
                value={categoryDraft.icon}
                onChange={updateCategoryDraft}
                disabled={isFormPending}
                placeholder="e.g. 🍎 or shopping-bag"
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="categoryColor">Color</Label>
              <Input
                id="categoryColor"
                name="color"
                type="color"
                value={categoryDraft.color}
                onChange={updateCategoryDraft}
                disabled={isFormPending}
                className="h-11 p-1"
              />
            </div>
            <div className="flex items-end">
              <Button className="h-12 w-full rounded-xl" type="submit" disabled={isFormPending}>
                {saveMutation.isPending
                  ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  : editingCategory
                    ? <Pencil className="size-4" aria-hidden="true" />
                    : <Plus className="size-4" aria-hidden="true" />}
                {saveMutation.isPending ? 'Saving…' : editingCategory ? 'Save category' : 'Create category'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Your categories</h2>
            <p className="text-sm text-muted-foreground">Categories with existing transactions may be protected from deletion.</p>
          </div>
          <Label className="flex w-full items-center gap-2 sm:w-auto">
            <span className="text-sm">Type</span>
            <select
              className="finance-select sm:w-40"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
            >
              <option value="">All</option>
              {categoryTypes.map((type) => (
                <option key={type} value={type}>{type[0].toUpperCase() + type.slice(1)}</option>
              ))}
            </select>
          </Label>
        </div>
        {categoriesQuery.isPending && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Loading categories…
          </div>
        )}
        {categoriesQuery.isError && (
          <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
            {categoriesQuery.error.response?.data?.msg || 'The category service is currently unavailable.'}
          </p>
        )}
        {!categoriesQuery.isPending && !categoriesQuery.isError && shownCategories.length === 0 && (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
              <Tags className="size-7 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">No categories found</p>
              <p className="text-sm text-muted-foreground">Create a category to use it when recording a transaction.</p>
            </CardContent>
          </Card>
        )}
        <ul className="grid gap-2 sm:grid-cols-2">
          {shownCategories.map((category) => {
            const { Icon, glyph } = categoryIcon(category.icon)
            return (
              <li key={category.id} className="flex min-h-16 min-w-0 items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-lg" aria-hidden="true">
                    {glyph || <Icon className="size-5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold [overflow-wrap:anywhere]">{category.name}</p>
                    <p className="flex flex-wrap items-center gap-1.5 text-xs capitalize text-muted-foreground">
                      {category.color && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: category.color }} aria-hidden="true" />}
                      {category.type}{category.parent_id ? ' · subcategory' : ''}
                    </p>
                  </div>
                </div>
                {category.is_default !== true && (
                  <div className="flex shrink-0 gap-1">
                    <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`Edit ${category.name}`} onClick={() => startEditing(category)} disabled={isFormPending}>
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="size-11 text-destructive" aria-label={`Delete ${category.name}`} onClick={() => handleDelete(category)} disabled={deleteMutation.isPending}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </main>
  )
}
