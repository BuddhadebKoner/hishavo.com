import api from '@/config/api'

export async function login(email, password) {
  const response = await api.post('/auth/login', { email, password })
  return response.data
}

export async function register(name, email, password) {
  const response = await api.post('/auth/register', { name, email, password })
  return response.data
}

export async function refresh() {
  const response = await api.post('/auth/refresh')
  return response.data
}

export async function logout() {
  const response = await api.post('/auth/logout')
  return response.data
}

export async function getMe() {
  const response = await api.get('/users/me')
  return response.data
}

export async function changePassword(currentPassword, newPassword) {
  const response = await api.put('/users/me/password', {
    current_password: currentPassword,
    new_password: newPassword,
  })
  return response.data
}
