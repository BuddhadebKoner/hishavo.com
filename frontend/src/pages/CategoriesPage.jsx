import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Pencil, Plus, Tags, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createCategory, deleteCategory, listCategories, updateCategory } from '@/services/categoryService'

const categoryTypes = ['expense', 'income', 'saving']

export default function CategoriesPage() {
  const queryClient = useQueryClient()
  const [typeFilter, setTypeFilter] = useState('')
  const [editingCategory, setEditingCategory] = useState(null)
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
    onSuccess: async () => {
      toast.success(editingCategory ? 'Category updated.' : 'Category created.')
      setEditingCategory(null)
      document.getElementById('category-form')?.reset()
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to save category.'),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteCategory,
    onSuccess: async () => {
      toast.success('Category removed.')
      if (editingCategory) setEditingCategory(null)
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => toast.error(error.response?.data?.msg || 'Unable to delete category.'),
  })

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
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleDelete(category) {
    if (window.confirm(`Delete "${category.name}"? Categories used by transactions cannot be deleted.`)) {
      deleteMutation.mutate(category.id)
    }
  }

  const shownCategories = categories.filter((category) => !typeFilter || category.type === typeFilter)

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold">Categories</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Organize income and spending. Use parent categories to group subcategories.
        </p>
      </header>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{editingCategory ? 'Edit category' : 'Create a category'}</h2>
            <p className="text-sm text-muted-foreground">Choose a type, optional parent, icon, and color.</p>
          </div>
          {editingCategory && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-11"
              aria-label="Cancel category editing"
              onClick={() => setEditingCategory(null)}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <form
            id="category-form"
            key={editingCategory?.id ?? 'new'}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            onSubmit={handleSubmit}
          >
            <div className="space-y-2">
              <Label htmlFor="categoryName">Name</Label>
              <Input
                id="categoryName"
                name="name"
                maxLength={100}
                defaultValue={editingCategory?.name ?? ''}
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
                defaultValue={editingCategory?.type ?? 'expense'}
                className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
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
                defaultValue={editingCategory?.parent_id ?? ''}
                className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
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
              <Input id="categoryIcon" name="icon" maxLength={100} defaultValue={editingCategory?.icon ?? ''} placeholder="e.g. 🍎 or shopping-bag" className="h-11" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="categoryColor">Color</Label>
              <Input id="categoryColor" name="color" type="color" defaultValue={editingCategory?.color || '#6366f1'} className="h-11 p-1" />
            </div>
            <div className="flex items-end">
              <Button className="min-h-11 w-full" type="submit" disabled={saveMutation.isPending}>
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
            <h2 className="text-lg font-semibold">Your categories</h2>
            <p className="text-sm text-muted-foreground">Categories with existing transactions may be protected from deletion.</p>
          </div>
          <Label className="flex items-center gap-2">
            <span className="text-sm">Type</span>
            <select
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shownCategories.map((category) => (
            <Card key={category.id} className="border-l-4" style={{ borderLeftColor: category.color || '#6366f1' }}>
              <CardContent className="flex items-start justify-between gap-3 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-lg" aria-hidden="true">
                    {category.icon || '•'}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{category.name}</p>
                    <p className="text-xs capitalize text-muted-foreground">
                      {category.type}{category.parent_id ? ' · subcategory' : ''}
                    </p>
                  </div>
                </div>
                {category.is_default !== true && (
                  <div className="flex shrink-0 gap-1">
                    <Button type="button" size="icon" variant="ghost" className="size-10" aria-label={`Edit ${category.name}`} onClick={() => startEditing(category)}>
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="size-10 text-destructive" aria-label={`Delete ${category.name}`} onClick={() => handleDelete(category)} disabled={deleteMutation.isPending}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </main>
  )
}
