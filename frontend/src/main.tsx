import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import './i18n'
import App from './App.tsx'
import { useAuthStore } from './store/auth'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false },
  },
})

// Cached answers belong to whoever was signed in (none of the query keys name the user), so when
// someone signs out, or another account signs in without the page reloading, they are dropped:
// otherwise the next account sees the last one's badges, profile, council role and so on.
let signedIn = useAuthStore.getState().user?.id ?? null
useAuthStore.subscribe((s) => {
  const id = s.user?.id ?? null
  if (id === signedIn) return
  signedIn = id
  queryClient.clear()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
