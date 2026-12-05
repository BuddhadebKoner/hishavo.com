import api from '@/config/api'

export async function listTransactions(filters = {}) {
  const response = await api.get('/transactions', {
    params: Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== '' && value !== null && value !== undefined),
    ),
  })
  return response.data
}

export async function createTransaction(transaction) {
  const response = await api.post('/transactions', transaction)
  return response.data
}

export async function updateTransaction(id, changes) {
  const response = await api.put(`/transactions/${id}`, changes)
  return response.data
}

export async function deleteTransaction(id) {
  const response = await api.delete(`/transactions/${id}`)
  return response.data
}
