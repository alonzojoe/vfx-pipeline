import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { TitleBarCheck } from './check/TitleBarCheck'
import '@fontsource/poppins/400.css'
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/poppins/700.css'
import './styles/globals.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {location.hash === '#check-titlebar' ? <TitleBarCheck /> : <App />}
  </React.StrictMode>
)
