/**
 * Backend origin resolution for REST + WebSocket calls.
 *
 * - Local dev:  VITE_API_URL unset  → '' → Vite proxies /api and /ws to localhost:8000
 * - Deployed:   VITE_API_URL = https://<api-service>.onrender.com
 *
 * A scheme-less value (e.g. the bare host Render's blueprint can inject) is
 * normalised to https://.
 */
function normalize(value) {
  if (!value) return ''
  const trimmed = value.trim().replace(/\/+$/, '')
  return /^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`
}

export const API_ORIGIN = normalize(import.meta.env.VITE_API_URL)

export const WS_ORIGIN = API_ORIGIN
  ? API_ORIGIN.replace(/^http/, 'ws')
  : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`
