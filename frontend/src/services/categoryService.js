import api from '@/config/api'

export async function listCategories({ type = '', includeSubcategories = true } = {}) {
  const response = await api.get('/categories', {
    params: {
      ...(type ? { type } : {}),
      include_subcategories: includeSubcategories,
    },
  })
  return response.data
}

export async function createCategory(category) {
  const response = await api.post('/categories', category)
  return response.data
}

export async function updateCategory(id, changes) {
  const response = await api.put(`/categories/${id}`, changes)
  return response.data
}

export async function deleteCategory(id) {
  const response = await api.delete(`/categories/${id}`)
  return response.data
}
