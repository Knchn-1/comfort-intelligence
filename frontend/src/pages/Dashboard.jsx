/**
 * Dashboard — main view for Comfort Intelligence.
 *
 * Layout priority (top → bottom):
 *  1. Header bar: system name + mode + uptime
 *  2. Zone comparison panel (With AI vs Without AI)
 *  3. ZoneHeatmap (live comfort scores)
 *  4. Comfort/Energy tradeoff slider
 *  5. ActionLog (Optimization Engine — Decision Log)
 *  6. EnergyTracker (kWh saved, ₹ saved, avg comfort)
 *  7. SetpointCard (per-zone recommended adjustments + confidence badges)
 *  8. OccupancyChart (supporting detail)
 *  9. AlertFeed (bottom)
 * 10. TrendChart (collapsible details)
 */
import React, { useState, useCallback, useRef, useEffect } from 'react'
import axios from 'axios'
import ZoneHeatmap    from '../components/ZoneHeatmap'
import EnergyTracker  from '../components/EnergyTracker'
import TrendChart     from '../components/TrendChart'
import OccupancyChart from '../components/OccupancyChart'
import AlertFeed      from '../components/AlertFeed'
import SetpointCard   from '../components/SetpointCard'
import ActionLog      from '../components/ActionLog'
import { useZoneData } from '../hooks/useZoneData'
import { Wifi, WifiOff, Thermometer, Zap, SmilePlus, BarChart3 } from 'lucide-react'

// ---------------------------------------------------------------------------
// Zone Comparison Panel (With AI vs Without AI)
// ---------------------------------------------------------------------------
function ZoneComparisonPanel({ kpis }) {
  const baseline  = kpis?.baseline_kwh  ?? 0
  const optimized = kpis?.optimized_kwh ?? 0
  const deltaKwh  = Math.max(0, parseFloat((baseline - optimized).toFixed(1)))
  const deltaInr  = Math.round(deltaKwh * 7)   // ₹7/kWh avg

  return (
    <div className="card p-5">
      <p className="section-title mb-4">Building Simulation — AI Impact This Session</p>
      <div className="grid grid-cols-2 gap-4">
        {/* Without AI */}
        <div className="rounded-xl border border-slate-600/50 bg-slate-800/40 p-4 space-y-2">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Without AI (Fixed 22°C)
          </p>
          <p className="text-2xl font-bold text-slate-300 font-mono">
            {baseline.toFixed(1)}
            <span className="text-sm font-normal text-slate-500 ml-1">kWh</span>
          </p>
          <p className="text-xs text-slate-500">Fixed full-load estimate (2.5 kW/zone)</p>
          <div className="h-1.5 w-full rounded-full bg-slate-600/50">
            <div className="h-1.5 rounded-full bg-slate-500" style={{ width: '100%' }} />
          </div>
        </div>

        {/* With AI */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
          <p className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
            With AI Optimisation
          </p>
          <p className="text-2xl font-bold text-emerald-300 font-mono">
            {optimized.toFixed(1)}
            <span className="text-sm font-normal text-emerald-600 ml-1">kWh</span>
          </p>
          <p className="text-xs text-slate-500">Occupancy-adjusted COP model</p>
          <div className="h-1.5 w-full rounded-full bg-slate-600/50">
            <div
              className="h-1.5 rounded-full bg-emerald-500 transition-all duration-700"
              style={{ width: baseline > 0 ? `${Math.round((optimized / baseline) * 100)}%` : '60%' }}
            />
          </div>
        </div>
      </div>

      {/* Delta */}
      {deltaKwh > 0 && (
        <div className="mt-4 flex items-center justify-center gap-3 py-3 rounded-xl
                        bg-emerald-500/10 border border-emerald-500/20">
          <Zap size={14} className="text-emerald-400" />
          <span className="text-sm font-bold text-emerald-300">
            AI saved {deltaKwh.toFixed(1)} kWh
          </span>
          <span className="text-slate-500 text-xs">·</span>
          <span className="text-sm font-bold text-emerald-300">₹{deltaInr} this session</span>
          <span className="text-[10px] text-slate-500 italic">(simulation-projected)</span>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tradeoff Slider
// ---------------------------------------------------------------------------
function TradeoffSlider() {
  const [value, setValue]   = useState(50)   // 0 = max comfort, 100 = max savings
  const [saving, setSaving] = useState(false)
  const debounceRef = useRef(null)

  const postWeights = useCallback(async (v) => {
    const w_energy  = parseFloat((v / 100).toFixed(3))
    const w_comfort = parseFloat((1 - w_energy).toFixed(3))
    setSaving(true)
    try {
      await axios.post('/config/weights', { w_comfort, w_energy })
    } catch (_) {
      // silently ignore — backend may not be running yet
    } finally {
      setSaving(false)
    }
  }, [])

  const handleChange = (e) => {
    const v = parseInt(e.target.value, 10)
    setValue(v)
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => postWeights(v), 400)
  }

  useEffect(() => () => clearTimeout(debounceRef.current), [])

  const comfortWeight = Math.round(100 - value)
  const energyWeight  = value

  return (
    <div className="card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <p className="section-title mb-0">Optimise For</p>
        {saving && <span className="text-[10px] text-brand-400 animate-pulse">Updating…</span>}
      </div>

      <div className="flex items-center gap-3 text-xs text-slate-400 font-semibold">
        <SmilePlus size={14} className="text-emerald-400 shrink-0" />
        <span className="w-24 text-right text-emerald-300">Max Comfort</span>
        <input
          id="tradeoff-slider"
          type="range"
          min={0} max={100} step={5}
          value={value}
          onChange={handleChange}
          className="flex-1 h-2 rounded-full accent-brand-500 cursor-pointer"
        />
        <span className="w-24 text-left text-amber-300">Max Savings</span>
        <Zap size={14} className="text-amber-400 shrink-0" />
      </div>

      <div className="flex items-center justify-center gap-6 text-xs">
        <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
          Comfort weight: {comfortWeight}%
        </span>
        <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300">
          Energy weight: {energyWeight}%
        </span>
      </div>

      <p className="text-[10px] text-slate-600 text-center">
        Adjusts the optimization engine's multi-objective reward function in real time.
        Zone setpoints update on the next optimization cycle (~10 s).
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Top bar
// ---------------------------------------------------------------------------
function TopBar({ kpis, tariff, weather, connected }) {
  const [uptime, setUptime] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setUptime((u) => u + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const uptimeStr = `${Math.floor(uptime / 60)}m ${uptime % 60}s`

  return (
    <header className="flex items-center justify-between px-6 py-4 border-b border-slate-700/50 bg-surface-800/60 backdrop-blur sticky top-0 z-10">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-brand-600 flex items-center justify-center shadow-glow">
          <Thermometer size={16} className="text-white" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white leading-none">Comfort Intelligence</h1>
          <p className="text-[10px] text-slate-500 mt-0.5">
            AI-Powered HVAC Optimization · Mode: Building Simulation · Uptime: {uptimeStr}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {tariff && (
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border
            ${tariff.is_peak
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'}`}>
            <div className={`w-1.5 h-1.5 rounded-full pulse-dot ${tariff.is_peak ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            {tariff.window} · ₹{tariff.rate}/kWh
          </div>
        )}

        {weather && (
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400">
            {weather.is_heat_wave && <span className="badge-red text-[10px]">🌡 Heat Wave</span>}
            <span className="font-mono">{weather.outdoor_temp}°C outdoor</span>
          </div>
        )}

        {kpis && (
          <div className="hidden md:flex items-center gap-1.5">
            <span className="stat-label text-[10px]">Avg Comfort</span>
            <span className={`text-sm font-bold ${
              kpis.avg_comfort_score >= 75 ? 'text-emerald-400'
              : kpis.avg_comfort_score >= 50 ? 'text-amber-400'
              : 'text-red-400'}`}>
              {kpis.avg_comfort_score}/100
            </span>
          </div>
        )}

        <div className={`flex items-center gap-1.5 text-xs ${connected ? 'text-emerald-400' : 'text-slate-500'}`}>
          {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
          <span className="hidden sm:inline">{connected ? 'Live' : 'Polling'}</span>
        </div>
      </div>
    </header>
  )
}

// ---------------------------------------------------------------------------
// KPI strip
// ---------------------------------------------------------------------------
function KPIStrip({ kpis }) {
  const items = [
    { label: 'Complaints (24h)',  value: kpis?.complaints_24h ?? '—', colorClass: 'text-red-400' },
    { label: 'Energy Saving',     value: kpis?.energy_saving_pct != null ? `${kpis.energy_saving_pct}%` : '0%', colorClass: 'text-brand-400' },
    { label: 'kWh Saved',         value: kpis?.kwh_saved_24h != null ? `${kpis.kwh_saved_24h.toFixed(1)} kWh` : '0.0 kWh', colorClass: 'text-blue-400' },
    { label: '\u20b9 Saved',           value: kpis?.inr_saved_24h != null ? `\u20b9${Math.round(kpis.inr_saved_24h)}` : '\u20b90', colorClass: 'text-emerald-400' },
    { label: 'Avg Comfort Score', value: kpis?.avg_comfort_score != null ? `${kpis.avg_comfort_score}/100` : '—', colorClass: 'text-teal-400' },
    { label: 'Active Alerts',     value: kpis?.active_alerts ?? 0, colorClass: kpis?.active_alerts > 0 ? 'text-amber-400' : 'text-slate-400' },
  ]

  return (
    <div className="grid grid-cols-3 lg:grid-cols-6 gap-3 px-6 py-3 bg-surface-800/40 border-b border-slate-700/30">
      {items.map(({ label, value, colorClass }) => (
        <div key={label} className="text-center">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</p>
          <p className={`text-sm font-bold mt-0.5 ${colorClass}`}>{value}</p>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Dashboard
// ---------------------------------------------------------------------------
export default function Dashboard() {
  const { zones, kpis, weather, tariff, alerts, trends, connected } = useZoneData()

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar kpis={kpis} tariff={tariff} weather={weather} connected={connected} />
      <KPIStrip kpis={kpis} />

      <main className="flex-1 p-6 space-y-6 max-w-[1600px] mx-auto w-full">

        {/* 1. Zone Comparison — immediate impact */}
        <section className="animate-fade-up">
          <ZoneComparisonPanel kpis={kpis} />
        </section>

        {/* 2. Zone Heatmap — live comfort */}
        <section className="animate-fade-up">
          <ZoneHeatmap zones={zones} />
        </section>

        {/* 3. Tradeoff Slider */}
        <section className="animate-fade-up">
          <TradeoffSlider />
        </section>

        {/* 4. Action Log — live decision feed */}
        <section className="card p-5 animate-fade-up">
          <ActionLog />
        </section>

        {/* 5. Energy Tracker + Setpoint Recommendations */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 animate-fade-up">
          <EnergyTracker kpis={kpis} trends={trends} />
          <SetpointCard zones={zones} />
        </div>

        {/* 6. Occupancy + Alert Feed */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 animate-fade-up">
          <OccupancyChart />
          <AlertFeed alerts={alerts} />
        </div>

        {/* 7. Trend Chart — collapsible details */}
        <section className="animate-fade-up">
          <TrendChart trends={trends} />
        </section>

        {/* Footer */}
        <footer className="text-center text-[11px] text-slate-600 pb-4">
          Comfort Intelligence v1.0 · Nexus Corporate Tower, Pune
          · Optimization Engine: ASHRAE-trained LightGBM + Safety Layer
          · Building simulation mode — empirical validation requires live BMS integration
        </footer>
      </main>
    </div>
  )
}
