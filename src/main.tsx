import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../theme/fonts.css'
import '../theme/theme.css'
import './styles/app.css'
// @ts-expect-error plain JS file shared by every app's theme copy
import { installDialogKeys } from '../theme/dialog-keys.js'
import App from './App.tsx'
import { startSession } from './state/sync'

startSession()
installDialogKeys()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'))
}
