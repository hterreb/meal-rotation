import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from '@sentry/react'
import { initMonitoring } from './monitoring/init'
import { ErrorFallback } from './components/ErrorFallback'
import { requestPersistentStorage } from './db/db'
import { App } from './App'
import { UpdateToast } from './components/UpdateToast'
import './styles.css'

initMonitoring()
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={({ error }) => <ErrorFallback error={error} />}>
      <App />
      <UpdateToast />
    </ErrorBoundary>
  </StrictMode>,
)
