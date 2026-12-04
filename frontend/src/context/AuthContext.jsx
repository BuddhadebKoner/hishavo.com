import { createContext, useContext, useEffect, useReducer } from 'react'
import * as authService from '@/services/authService'

const AuthContext = createContext(null)

const initialState = {
  user: null,
  isLoading: true,
  isAuthenticated: false,
}

function authReducer(state, action) {
  switch (action.type) {
    case 'SET_USER':
      return {
        ...state,
        user: action.user,
        isAuthenticated: Boolean(action.user),
      }
    case 'LOGOUT':
      return {
        ...state,
        user: null,
        isAuthenticated: false,
      }
    case 'SET_LOADING':
      return {
        ...state,
        isLoading: action.isLoading,
      }
    default:
      return state
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState)

  useEffect(() => {
    let active = true
    dispatch({ type: 'SET_LOADING', isLoading: true })

    async function rehydrateSession() {
      if (!localStorage.getItem('auth_user')) {
        if (active) dispatch({ type: 'SET_LOADING', isLoading: false })
        return
      }

      try {
        const response = await authService.getMe()
        if (active) dispatch({ type: 'SET_USER', user: response.data })
      } catch {
        if (active) dispatch({ type: 'LOGOUT' })
      } finally {
        if (active) dispatch({ type: 'SET_LOADING', isLoading: false })
      }
    }

    rehydrateSession()
    return () => {
      active = false
    }
  }, [])

  async function login(email, password) {
    const loginResponse = await authService.login(email, password)
    localStorage.setItem('auth_user', JSON.stringify(loginResponse.data))

    try {
      const userResponse = await authService.getMe()
      const user = userResponse.data
      localStorage.setItem(
        'auth_user',
        JSON.stringify({ ...loginResponse.data, user }),
      )
      dispatch({ type: 'SET_USER', user })
      return user
    } catch (error) {
      localStorage.removeItem('auth_user')
      dispatch({ type: 'LOGOUT' })
      throw error
    }
  }

  async function register(name, email, password) {
    await authService.register(name, email, password)
    return login(email, password)
  }

  async function logout() {
    await authService.logout()
    localStorage.removeItem('auth_user')
    dispatch({ type: 'LOGOUT' })
  }

  const value = {
    user: state.user,
    isAuthenticated: state.isAuthenticated,
    isLoading: state.isLoading,
    login,
    register,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
