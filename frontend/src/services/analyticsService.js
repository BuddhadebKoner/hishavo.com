import api from '@/config/api'

export async function getCategoryBreakdown(cycleId) {
  const response = await api.get('/analytics/category-breakdown', {
    params: cycleId ? { cycle_id: cycleId } : {},
  })
  return response.data
}

export async function getBudgetVsActual(cycleId) {
  const response = await api.get('/analytics/budget-vs-actual', {
    params: { cycle_id: cycleId },
  })
  return response.data
}

export async function compareCycles(cycleAId, cycleBId) {
  const response = await api.get('/analytics/cycle-comparison', {
    params: { cycle_a_id: cycleAId, cycle_b_id: cycleBId },
  })
  return response.data
}
