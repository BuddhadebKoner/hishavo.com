import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from './components/ui/sonner'
import './index.css'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeProvider'
import App from './App'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')).render(
    <ThemeProvider defaultTheme="system" attribute="class">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <>
            <App />
            <Toaster />
          </>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
)
