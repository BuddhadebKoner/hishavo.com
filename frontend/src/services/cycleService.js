import api from '@/config/api'

export async function listCycles({ status, page = 1, perPage = 20 } = {}) {
  const response = await api.get('/cycles', {
    params: {
      ...(status ? { status } : {}),
      page,
      per_page: perPage,
    },
  })
  return response.data
}

export async function createCycle(cycle) {
  const response = await api.post('/cycles', cycle)
  return response.data
}

export async function getActiveCycle() {
  const response = await api.get('/cycles/active')
  return response.data
}

export async function getCycle(id) {
  const response = await api.get(`/cycles/${id}`)
  return response.data
}

export async function updateCycle(id, changes) {
  const response = await api.put(`/cycles/${id}`, changes)
  return response.data
}

export async function closeCycle(id, options) {
  const response = await api.post(`/cycles/${id}/close`, options)
  return response.data
}

export async function listCycleAllocations(id) {
  const response = await api.get(`/cycles/${id}/allocations`)
  return response.data
}

export async function setCycleAllocation(id, allocation) {
  const response = await api.post(`/cycles/${id}/allocations`, allocation)
  return response.data
}

export async function getCycleDailyActivity(id, timezone) {
  const response = await api.get(`/cycles/${id}/daily-activity`, {
    headers: { 'X-Timezone': timezone },
  })
  return response.data
}
