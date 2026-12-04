import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'

const api = axios.create({
  baseURL,
  withCredentials: true,
})

let refreshPromise

api.interceptors.request.use((config) => {
  const authUser = JSON.parse(localStorage.getItem('auth_user') || 'null')

  if (authUser?.access_token) {
    config.headers.Authorization = `Bearer ${authUser.access_token}`
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status !== 401) {
      return Promise.reject(error)
    }

    const request = error.config
    const isAuthEndpoint = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']
      .some((path) => request?.url?.startsWith(path))
    const authUser = JSON.parse(localStorage.getItem('auth_user') || 'null')

    if (request && !request._retry && authUser?.access_token && !isAuthEndpoint) {
      request._retry = true

      try {
        if (!refreshPromise) {
          refreshPromise = axios.post(`${baseURL}/auth/refresh`, null, {
            withCredentials: true,
          }).then(({ data }) => {
            const refreshedTokens = data?.data
            if (!refreshedTokens?.access_token) {
              throw new Error('Refresh response did not include an access token')
            }

            const updatedAuthUser = { ...authUser, ...refreshedTokens }
            localStorage.setItem('auth_user', JSON.stringify(updatedAuthUser))
            return refreshedTokens.access_token
          }).finally(() => {
            refreshPromise = null
          })
        }

        const accessToken = await refreshPromise
        request.headers.Authorization = `Bearer ${accessToken}`
        return api.request(request)
      } catch (refreshError) {
        if (refreshError.response?.status !== undefined &&
          refreshError.response.status !== 401 &&
          refreshError.response.status !== 403) {
          return Promise.reject(refreshError)
        }
      }
    }

    {
      localStorage.removeItem('auth_user')
      if (window.location.pathname !== '/login') {
        window.location.replace('/login')
      }
    }

    return Promise.reject(error)
  },
)

export default api
