import { createBrowserRouter, Navigate } from 'react-router-dom'
import AuthLayout from './_auth/AuthLayout'
import RootLayout from './_root/RootLayout'
import ProtectedRoute from './components/ProtectedRoute'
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

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/home" replace />,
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
