import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import AuthLayout from './_auth/AuthLayout'
import RootLayout from './_root/RootLayout'
import ProtectedRoute from './components/ProtectedRoute'
import SplashScreen from './components/SplashScreen'
import { useAuth } from './context/AuthContext'
import HomePage from './pages/HomePage'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import SalaryCyclesPage from './pages/SalaryCyclesPage'
import AccountsPage from './pages/AccountsPage'
import AccountLedgerPage from './pages/AccountLedgerPage'
import TransactionsPage from './pages/TransactionsPage'
import TransactionHistoryPage from './pages/TransactionHistoryPage'
import CategoriesPage from './pages/CategoriesPage'
import AnalysisPage from './pages/AnalysisPage'
import SettingsPage from './pages/SettingsPage'

function StartupRedirect() {
  const { isAuthenticated } = useAuth()
  return <Navigate to={isAuthenticated ? '/home' : '/login'} replace />
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <StartupRedirect />,
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RootLayout />,
        children: [
          { path: '/home', element: <HomePage /> },
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/cycles', element: <SalaryCyclesPage /> },
          { path: '/accounts', element: <AccountsPage /> },
          { path: '/accounts/:accountId/ledger', element: <AccountLedgerPage /> },
          { path: '/transactions', element: <TransactionsPage /> },
          { path: '/transactions/history', element: <TransactionHistoryPage /> },
          { path: '/categories', element: <CategoriesPage /> },
          { path: '/analysis', element: <AnalysisPage /> },
          { path: '/settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
])

export default function App() {
  const { isLoading } = useAuth()
  return isLoading ? <SplashScreen /> : <RouterProvider router={router} />
}
