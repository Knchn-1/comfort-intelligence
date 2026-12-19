import React from 'react'
import ReactDOM from 'react-dom/client'
import axios from 'axios'
import App from './App'
import { API_ORIGIN } from './lib/api'
import './index.css'

// Point every axios call (relative '/api/...' paths) at the deployed backend.
// Empty string keeps local dev on the Vite proxy.
axios.defaults.baseURL = API_ORIGIN

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
