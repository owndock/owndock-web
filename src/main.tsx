import 'antd/dist/reset.css'
import './design-system/tokens.css'
import './styles/global.css'
import './design-system/console.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { AppProviders } from './app/providers/AppProviders'
import { AppRouter } from './app/router/AppRouter'
import './shared/config/i18n'

const root = document.getElementById('root')

if (!root) {
  throw new Error('OwnDock root element is missing')
}

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <AppRouter />
    </AppProviders>
  </StrictMode>,
)
