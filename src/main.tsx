import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './contexts/AuthContext'
import { AppTooltipProvider } from './components/ActionTooltip'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AppTooltipProvider>
          <App />
        </AppTooltipProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)