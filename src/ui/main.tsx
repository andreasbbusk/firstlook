import '@fontsource-variable/schibsted-grotesk'
import { createRoot } from 'react-dom/client'
import { App } from './app.tsx'
import { listenToRecorder } from './recorder-link.ts'
import { useFirstlook } from './store.ts'
import { continueSession } from './session.ts'
import './styles.css'

// Text that changes its font moves everything around it.
await document.fonts.load('1em "Schibsted Grotesk Variable"').catch(() => [])

continueSession()
listenToRecorder()
useFirstlook.getState().reload()
createRoot(document.getElementById('root')!).render(<App />)
