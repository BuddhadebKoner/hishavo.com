import api from '@/config/api'

export async function listTransactions(filters = {}) {
  const response = await api.get('/transactions', {
    ...(filters.from_date || filters.to_date
      ? { headers: { 'X-Timezone': Intl.DateTimeFormat().resolvedOptions().timeZone } }
      : {}),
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
