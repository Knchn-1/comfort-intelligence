/**
 * useZoneData — WebSocket + REST polling hook.
 * Connects to /ws/live for real-time zone state.
 * Falls back to polling /api/zones every 10 s if WebSocket disconnects.
 */
import { useState, useEffect, useRef, useCallback } from 'react'
import axios from 'axios'
import { API_ORIGIN, WS_ORIGIN } from '../lib/api'

const WS_URL   = `${WS_ORIGIN}/ws/live`
const API_BASE = `${API_ORIGIN}/api`

export function useZoneData() {
  const [zones,    setZones]    = useState([])
  const [kpis,     setKpis]     = useState(null)
  const [weather,  setWeather]  = useState(null)
  const [tariff,   setTariff]   = useState(null)
  const [alerts,   setAlerts]   = useState([])
  const [trends,   setTrends]   = useState([])
  const [connected, setConnected] = useState(false)

  const wsRef    = useRef(null)
  const pollRef  = useRef(null)

  // ---- REST fetch helpers ----
  const fetchKpis = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_BASE}/dashboard/kpis`)
      setKpis(data)
    } catch (_) {}
  }, [])

  const fetchTrends = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_BASE}/dashboard/trends?days=30`)
      setTrends(data.trends || [])
    } catch (_) {}
  }, [])

  const fetchAlerts = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_BASE}/dashboard/alerts?limit=50`)
      setAlerts(data)
    } catch (_) {}
  }, [])

  const fetchZones = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API_BASE}/zones`)
      setZones(data)
    } catch (_) {}
  }, [])

  // ---- WebSocket ----
  const connectWs = useCallback(() => {
    if (wsRef.current) wsRef.current.close()

    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      if (pollRef.current) clearInterval(pollRef.current)
    }

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        if (msg.zones) {
          // WS zones are raw simulator dicts — they lack 'name', 'area_m2', etc.
          // Merge with the REST zone list (which has full config) so that
          // SetpointCard and ZoneHeatmap always have zone.name available.
          setZones(prev => {
            const byId = Object.fromEntries((prev || []).map(z => [z.id || z.zone_id, z]))
            return msg.zones.map(wsz => {
              const zid  = wsz.zone_id || wsz.id
              const rest = byId[zid] || {}
              return { ...rest, ...wsz, id: zid, name: rest.name || wsz.name || zid }
            })
          })
        }
        if (msg.weather) setWeather(msg.weather)
        if (msg.tariff)  setTariff(msg.tariff)
      } catch (_) {}
    }

    ws.onclose = () => {
      setConnected(false)
      // Fallback: poll REST every 60 s
      pollRef.current = setInterval(() => {
        fetchZones()
        fetchKpis()
      }, 60_000)
      // Reconnect after 5 s
      setTimeout(connectWs, 5_000)
    }

    ws.onerror = () => ws.close()
  }, [fetchZones, fetchKpis])

  useEffect(() => {
    connectWs()
    fetchKpis()
    fetchTrends()
    fetchAlerts()

    const kpiInterval    = setInterval(fetchKpis,   15_000)
    const trendsInterval = setInterval(fetchTrends, 60_000)
    const alertsInterval = setInterval(fetchAlerts, 60_000)

    return () => {
      if (wsRef.current)    wsRef.current.close()
      if (pollRef.current)  clearInterval(pollRef.current)
      clearInterval(kpiInterval)
      clearInterval(trendsInterval)
      clearInterval(alertsInterval)
    }
  }, [connectWs, fetchKpis, fetchTrends, fetchAlerts])

  return { zones, kpis, weather, tariff, alerts, trends, connected }
}
