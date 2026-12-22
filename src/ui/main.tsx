import '@fontsource-variable/schibsted-grotesk'
import { createRoot } from 'react-dom/client'
import { App } from './app.tsx'
import { listenToRecorder } from './recorder-link.ts'
import { useFirstlook } from './store.ts'
import './styles.css'

listenToRecorder()
useFirstlook.getState().loadNormally()
createRoot(document.getElementById('root')!).render(<App />)
