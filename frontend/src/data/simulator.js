/**
 * simulator.js — Self-contained building simulation engine.
 * Generates realistic HVAC data for all 6 zones of Nexus Corporate Tower.
 * Updates every 3 seconds. Handles Judge Mode + Discomfort Ping.
 */
import { useState, useEffect, useCallback, useRef } from 'react'

// ── Zone Configuration ──────────────────────────────────────────────────────
export const ZONE_CONFIGS = [
  { id: 'zone_1', name: 'Open Office (Floors 2–4)', type: 'open_office', area: 800, capacity: 180, critical: false },
  { id: 'zone_2', name: 'Cafeteria',                type: 'cafeteria',   area: 300, capacity: 120, critical: false },
  { id: 'zone_3', name: 'Server Room',              type: 'server_room', area: 60,  capacity: 4,   critical: true  },
  { id: 'zone_4', name: 'Reception / Lobby',        type: 'lobby',       area: 200, capacity: 40,  critical: true  },
  { id: 'zone_5', name: 'Executive Suite',          type: 'exec_suite',  area: 120, capacity: 12,  critical: false },
  { id: 'zone_6', name: 'Basement / Car Park',      type: 'car_park',    area: 1500,capacity: 30,  critical: false },
]

// ── 24-hour Occupancy Patterns ──────────────────────────────────────────────
export const OCCUPANCY_PATTERNS = {
  zone_1: { actual: [0,0,0,0,0,2,8,42,125,155,162,158,105,152,160,142,118,78,22,5,0,0,0,0],
             learned:[0,0,0,0,0,3,10,45,120,150,160,155,100,150,158,140,115,75,20,4,0,0,0,0] },
  zone_2: { actual: [0,0,0,0,0,0,5,15,35,50,65,110,118,102,48,28,18,8,3,0,0,0,0,0],
             learned:[0,0,0,0,0,0,3,12,30,45,60,108,115,100,45,25,15,6,2,0,0,0,0,0] },
  zone_3: { actual: [3,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4,3,3,3,3,3,3],
             learned:[3,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4,3,3,3,3,3,3] },
  zone_4: { actual: [2,2,2,2,2,3,5,12,25,35,32,28,25,28,30,28,22,15,8,5,3,2,2,2],
             learned:[2,2,2,2,2,3,5,10,22,33,30,26,24,26,28,26,20,14,7,4,3,2,2,2] },
  zone_5: { actual: [0,0,0,0,0,0,0,2,5,8,10,9,7,9,10,8,6,3,0,0,0,0,0,0],
             learned:[0,0,0,0,0,0,0,2,4,7,9,8,6,8,9,7,5,2,0,0,0,0,0,0] },
  zone_6: { actual: [0,0,0,0,0,2,5,15,22,25,20,18,15,18,22,20,18,12,8,4,2,0,0,0],
             learned:[0,0,0,0,0,2,4,14,20,23,19,17,14,17,20,19,16,11,7,3,1,0,0,0] },
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function rand(min, max) { return min + Math.random() * (max - min) }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)) }
function jitter(v, amount) { return v + rand(-amount, amount) }
function getHour() { return new Date().getHours() + new Date().getMinutes() / 60 }

function pmvFromTemp(temp, humidity) {
  // Simplified Fanger PMV: neutral at ~23.5°C, sensitivity ~0.35 per °C
  const tDev = temp - 23.5
  const humidityEffect = (humidity - 50) * 0.005
  return clamp(tDev * 0.35 + humidityEffect, -3, 3)
}
function comfortFromPmv(pmv) {
  return clamp(Math.round((100 - (Math.abs(pmv) / 3) * 100) * 10) / 10, 0, 100)
}

// ── Zone State Generator ────────────────────────────────────────────────────
function generateZoneState(cfg, tick, hour, judgePhase, comfortWt) {
  const occ = OCCUPANCY_PATTERNS[cfg.id]
  const hIdx = Math.floor(hour) % 24
  const rawOcc = occ.actual[hIdx] || 0
  const occupancy = Math.round(clamp(jitter(rawOcc, cfg.capacity * 0.04), 0, cfg.capacity))
  const occFrac = occupancy / cfg.capacity

  // Temperature physics
  let baseTemp = cfg.type === 'server_room' ? 20.5 : 23.0
  baseTemp += occFrac * 2.5                           // body heat
  baseTemp += Math.sin((hour - 14) * Math.PI / 12) * 0.8  // solar gain
  let temp = clamp(jitter(baseTemp, 0.3), 18, 38)

  // Setpoint logic (AI-driven, hard-clamped 18–26°C)
  let setpoint
  if (cfg.type === 'server_room') setpoint = 20.0
  else if (cfg.type === 'lobby')  setpoint = 22.5
  else {
    const energyBias = ((100 - comfortWt) / 100) * 1.5
    setpoint = clamp(22.0 + energyBias - occFrac * 1.2 + jitter(0, 0.2), 18, 26)
  }
  setpoint = Math.round(setpoint * 10) / 10

  const humidity = Math.round(clamp(50 + occFrac * 12 + jitter(0, 2), 30, 75))
  const co2 = Math.round(clamp(400 + occupancy * 8 + jitter(0, 15), 350, 2500))
  const pmv = Math.round(pmvFromTemp(temp, humidity) * 100) / 100
  let comfortScore = comfortFromPmv(pmv)

  // ── Judge Mode: zone_1 spike ──
  if (judgePhase === 'spike' && cfg.id === 'zone_1') {
    temp = 27.8 + rand(0, 0.3)
    comfortScore = 68 + rand(-0.5, 0.5)
  }
  if (judgePhase === 'reacting' && cfg.id === 'zone_1') {
    temp = 25.2 + rand(-0.2, 0.2)
    comfortScore = 84 + rand(-0.5, 0.5)
    setpoint = clamp(setpoint - 1, 18, 26)
  }

  temp = Math.round(temp * 10) / 10
  comfortScore = Math.round(comfortScore * 10) / 10

  // ── Decision logic ──
  let lastDelta = 0, mode = 'auto-applied', reason = ''
  const isPeak = (hour >= 18 && hour < 22)

  if (cfg.critical) {
    mode = cfg.type === 'server_room' ? 'Critical zone' : 'Hold mode'
    reason = `Critical zone (24×7) — energy save disabled. Setpoint locked via BACnet/IP override. PMV=${pmv.toFixed(2)}.`
    lastDelta = 0
  } else if (judgePhase === 'spike' && cfg.id === 'zone_1') {
    mode = 'Auto-applied'
    lastDelta = -1
    reason = `🔴 Heat wave detected (41°C outdoor). Comfort dropped to 68/100 (PMV=${pmv.toFixed(2)}). AI reacting — setpoint −1°C via BACnet/IP.`
  } else if (judgePhase === 'reacting' && cfg.id === 'zone_1') {
    mode = 'Auto-applied'
    lastDelta = -1
    reason = `✅ AI recovered comfort to 84/100 within 3s. Setpoint reduced −1°C. ASHRAE 55-2010 adaptive model applied. PMV=${pmv.toFixed(2)}.`
  } else if (occupancy === 0 && !cfg.critical) {
    mode = 'Eco mode'
    lastDelta = 1
    reason = 'Zone unoccupied — eco setpoint via Modbus. Pre-conditioning scheduled per learned pattern.'
  } else if (comfortScore < 72) {
    mode = 'Auto-applied'
    lastDelta = -1
    reason = `Comfort ${comfortScore}/100 below PMV threshold (ISO 7730). Cooling increased −1°C per ASHRAE 55-2010.`
  } else if (comfortScore > 90 && isPeak) {
    mode = 'Peak save'
    lastDelta = 1
    reason = `Peak tariff (18:00–22:00, ₹9.50/kWh). Comfort margin high (${comfortScore}/100). Setpoint relaxed +1°C. w₂ boosted 30%.`
  } else if (occupancy > cfg.capacity * 0.7) {
    mode = 'Auto-applied'
    lastDelta = -1
    reason = `High occupancy (${occupancy}/${cfg.capacity}). Pre-emptive cooling −1°C. PPO confidence ${(rand(0.82, 0.96) * 100).toFixed(0)}%.`
  } else {
    reason = `All metrics within ASHRAE 55 adaptive comfort band. PMV=${pmv.toFixed(2)}, PPD=${(Math.round(5 + Math.abs(pmv) * 20))}%. No adjustment.`
  }

  return { ...cfg, temp, setpoint, humidity, co2, occupancy, comfortScore, pmv, lastDelta, mode, reason }
}

// ── Trend Data Generator ────────────────────────────────────────────────────
function generateTrends() {
  const data = []
  for (let h = 0; h < 24; h++) {
    const baseline = Math.max(3, 11 + Math.sin((h - 6) * Math.PI / 12) * 5.5 + rand(-0.3, 0.3))
    const optimized = baseline * (1 - rand(0.20, 0.28))
    data.push({
      time: `${String(h).padStart(2, '0')}:00`,
      baseline: Math.round(baseline * 10) / 10,
      optimized: Math.round(optimized * 10) / 10,
    })
  }
  return data
}

// ── Main Hook ───────────────────────────────────────────────────────────────
export function useSimulation() {
  const tickRef = useRef(0)
  const [zones, setZones]                 = useState([])
  const [weather, setWeather]             = useState({ outdoorTemp: 34.2, isHeatWave: false })
  const [tariff, setTariff]               = useState({ rate: 5.5, isPeak: false, window: 'Off-Peak' })
  const [aiMode, setAiMode]               = useState('REACTIVE')
  const [kpis, setKpis]                   = useState(null)
  const [decisions, setDecisions]         = useState([])
  const [alerts, setAlerts]               = useState([])
  const [trends]                          = useState(() => generateTrends())
  const [comfortWeight, setComfortWeight] = useState(50)
  const [judgeModeActive, setJudgeModeActive] = useState(false)
  const judgePhaseRef = useRef(null)
  const [judgeModePhase, setJudgeModePhase]   = useState(null)
  const [complaintsResolved, setComplaintsResolved] = useState(0)

  const energyWeight = 100 - comfortWeight

  // ── Simulation loop (every 3 s) ──
  useEffect(() => {
    function tick() {
      tickRef.current += 1
      const t = tickRef.current
      const hour = getHour()
      const phase = judgePhaseRef.current

      // Weather
      const baseSun = 32 + Math.sin((hour - 14) * Math.PI / 12) * 5
      let outdoorTemp = clamp(jitter(baseSun, 0.4), 24, 42)
      let isHeatWave = false
      if (phase === 'spike' || phase === 'reacting') { outdoorTemp = 41 + rand(0, 0.5); isHeatWave = true }
      setWeather({ outdoorTemp: Math.round(outdoorTemp * 10) / 10, isHeatWave })

      // Tariff
      const isPeak = (hour >= 18 && hour < 22) || (hour >= 9 && hour < 12)
      setTariff({
        rate: isPeak ? 9.5 : 5.5,
        isPeak,
        window: isPeak ? (hour >= 18 ? 'Peak (18:00–22:00)' : 'Peak (09:00–12:00)') : 'Off-Peak',
      })

      // AI Mode progression
      if (t < 15)      setAiMode('REACTIVE')
      else if (t < 50) setAiMode('LEARNING')
      else             setAiMode('OPTIMIZED')

      // Zone states
      const newZones = ZONE_CONFIGS.map(cfg => generateZoneState(cfg, t, hour, phase, comfortWeight))
      setZones(newZones)

      // KPIs
      const avgComfort = newZones.reduce((s, z) => s + z.comfortScore, 0) / newZones.length
      const baseKwh = 280 + jitter(0, 8)
      const savPct = 22 + rand(0, 6)
      const optKwh = baseKwh * (1 - savPct / 100)
      const saved = baseKwh - optKwh
      setKpis({
        avgComfort:      Math.round(avgComfort * 10) / 10,
        energySavingPct: Math.round(savPct * 10) / 10,
        co2Avoided:      Math.round(saved * 0.82 * 10) / 10,
        activeAlerts:    newZones.filter(z => z.comfortScore < 70).length + (isHeatWave ? 1 : 0),
        kwhSaved24h:     Math.round(saved * 10) / 10,
        inrSaved24h:     Math.round(saved * 7),
        baselineKwh:     Math.round(baseKwh * 10) / 10,
        optimizedKwh:    Math.round(optKwh * 10) / 10,
      })

      // Decisions (pick 3-4 zones per tick)
      const picked = newZones.filter((_, i) => i < 2 || Math.random() > 0.5)
      const newDecs = picked.map(z => ({
        id: `d${t}_${z.id}`,
        timestamp: new Date().toISOString(),
        zoneId: z.id,
        zoneName: z.name,
        delta: z.lastDelta === 0 ? 'No change' : `${z.lastDelta > 0 ? '+' : ''}${z.lastDelta}°C`,
        deltaNum: z.lastDelta,
        reason: z.reason,
        comfortScore: z.comfortScore,
        status: z.mode,
        confidence: z.critical ? 1.0 : Math.round(rand(0.78, 0.97) * 100) / 100,
        isFeedback: false,
      }))
      setDecisions(prev => [...newDecs, ...prev].slice(0, 50))

      // Alerts
      const newAlerts = []
      if (isHeatWave) {
        newAlerts.push({
          id: `a_hw_${t}`, timestamp: new Date().toISOString(), zoneId: null,
          type: 'warning', severity: 'warning',
          message: `Outdoor ${Math.round(outdoorTemp)}°C exceeds heat wave threshold (38°C). All zones: pre-emptive cooling via BACnet/IP.`,
        })
      }
      newZones.forEach(z => {
        if (z.comfortScore < 70) newAlerts.push({
          id: `a_c_${t}_${z.id}`, timestamp: new Date().toISOString(), zoneId: z.id,
          type: 'safety', severity: 'critical',
          message: `[${z.name}] Comfort ${Math.round(z.comfortScore)}/100 below ASHRAE 55 threshold. PMV=${z.pmv.toFixed(2)}. Setpoint adjusted.`,
        })
      })
      if (newAlerts.length) setAlerts(prev => [...newAlerts, ...prev].slice(0, 30))
    }

    tick() // immediate first tick
    const id = setInterval(tick, 3000)
    return () => clearInterval(id)
  }, [comfortWeight]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Judge Mode ──
  const triggerJudgeMode = useCallback(() => {
    if (judgeModeActive) return
    setJudgeModeActive(true)
    judgePhaseRef.current = 'spike'
    setJudgeModePhase('spike')

    setTimeout(() => {
      judgePhaseRef.current = 'reacting'
      setJudgeModePhase('reacting')
      setDecisions(prev => [{
        id: `d_judge_${Date.now()}`, timestamp: new Date().toISOString(),
        zoneId: 'zone_1', zoneName: 'Open Office (Floors 2–4)',
        delta: '−1°C', deltaNum: -1,
        reason: '⚡ JUDGE MODE: Outdoor spiked to 41°C → comfort dropped to 68/100 → AI reacted in 3s → setpoint −1°C → comfort recovered to 84/100. ASHRAE 55-2010 adaptive model.',
        comfortScore: 84, status: 'Auto-applied', confidence: 0.94, isFeedback: false,
      }, ...prev].slice(0, 50))
    }, 3000)

    setTimeout(() => { judgePhaseRef.current = 'recovered'; setJudgeModePhase('recovered') }, 9000)
    setTimeout(() => { judgePhaseRef.current = null; setJudgeModePhase(null); setJudgeModeActive(false) }, 15000)
  }, [judgeModeActive])

  // ── Discomfort Ping ──
  const submitFeedback = useCallback((zoneId, type) => {
    const cfg = ZONE_CONFIGS.find(z => z.id === zoneId)
    if (!cfg) return
    const action = type === 'too_hot' ? '−1°C' : '+1°C'
    setDecisions(prev => [{
      id: `d_fb_${Date.now()}`, timestamp: new Date().toISOString(),
      zoneId, zoneName: cfg.name,
      delta: action, deltaNum: type === 'too_hot' ? -1 : 1,
      reason: `🗣️ Occupant feedback: "${type === 'too_hot' ? 'Too Hot' : 'Too Cold'}". Complaint integrated into RL reward (w₃=0.2). Setpoint ${action} via BACnet/IP.`,
      comfortScore: type === 'too_hot' ? 78 : 82,
      status: 'Auto-applied', confidence: 0.88, isFeedback: true,
    }, ...prev].slice(0, 50))
    setComplaintsResolved(prev => prev + 1)
  }, [])

  // ── Tradeoff Slider ──
  const setTradeoff = useCallback((pct) => setComfortWeight(clamp(pct, 0, 100)), [])

  // ── Manual Setpoint ──
  const applySetpoint = useCallback((zoneId, sp) => {
    const clamped = clamp(Math.round(sp * 10) / 10, 18, 26)
    setZones(prev => prev.map(z => z.id === zoneId ? { ...z, setpoint: clamped } : z))
    const cfg = ZONE_CONFIGS.find(z => z.id === zoneId)
    setDecisions(prev => [{
      id: `d_man_${Date.now()}`, timestamp: new Date().toISOString(),
      zoneId, zoneName: cfg?.name || zoneId,
      delta: `→ ${clamped}°C`, deltaNum: 0,
      reason: `Manual override: setpoint → ${clamped}°C (clamped 18–26°C). BACnet/Modbus command issued.`,
      comfortScore: null, status: 'Manual', confidence: 1.0, isFeedback: false,
    }, ...prev].slice(0, 50))
  }, [])

  return {
    zones, weather, tariff, aiMode, kpis, decisions, alerts,
    occupancyData: OCCUPANCY_PATTERNS, trends,
    comfortWeight, energyWeight, judgeModeActive, judgeModePhase,
    complaintsResolved,
    triggerJudgeMode, submitFeedback, setTradeoff, applySetpoint,
  }
}
