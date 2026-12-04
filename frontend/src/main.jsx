import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import './index.css'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeProvider'
import { router } from './App'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')).render(
    <ThemeProvider defaultTheme="system" attribute="class">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <>
            <RouterProvider router={router} />
            <Toaster />
          </>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
)