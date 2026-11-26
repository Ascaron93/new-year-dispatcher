import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/golos-text'
import './styles.css'
import './story/story.css'
import './story/radio.css'
import './story/guide.css'
import { App } from './app.tsx'
import { autoplayMusic } from './sound.ts'

autoplayMusic()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
