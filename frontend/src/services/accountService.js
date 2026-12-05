import api from '@/config/api'

export async function listAccounts() {
  const response = await api.get('/accounts')
  return response.data
}

export async function createAccount(account) {
  const response = await api.post('/accounts', account)
  return response.data
}

export async function transferBetweenAccounts(transfer) {
  const response = await api.post('/accounts/transfer', transfer)
  return response.data
}

export async function listAccountTransactions(accountId, page = 1, perPage = 10) {
  const response = await api.get(`/accounts/${accountId}/transactions`, {
    params: { page, per_page: perPage },
  })
  return response.data
}
