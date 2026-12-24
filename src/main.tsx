import '@fontsource-variable/noto-sans-hebrew/wdth.css'
import '@fontsource-variable/open-sans/wght.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { I18nProvider } from './i18n/I18n'
import { rememberJoinCode } from './joinCode'
import './styles/base.css'
import './styles/voter.css'
import './styles/admin.css'

rememberJoinCode()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
)
