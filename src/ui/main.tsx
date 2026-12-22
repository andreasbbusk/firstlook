import '@fontsource-variable/schibsted-grotesk'
import { createRoot } from 'react-dom/client'
import { App } from './app.tsx'
import { listenToRecorder } from './recorder-link.ts'
import { useFirstlook } from './store.ts'
import { continueSession } from './session.ts'
import './styles.css'

continueSession()
listenToRecorder()
useFirstlook.getState().reload()
createRoot(document.getElementById('root')!).render(<App />)
