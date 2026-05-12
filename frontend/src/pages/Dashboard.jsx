/**
 * Dashboard — main view for Comfort Intelligence.
 *
 * Refactored to a Multi-View Enterprise Architecture.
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
import { 
  Wifi, WifiOff, Thermometer, Zap, SmilePlus, 
  LayoutDashboard, BrainCircuit, LineChart, TerminalSquare
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Tradeoff Slider
// ---------------------------------------------------------------------------
function TradeoffSlider() {
  const [value, setValue]   = useState(50)
  const [saving, setSaving] = useState(false)
  const debounceRef = useRef(null)

  const postWeights = useCallback(async (v) => {
    const w_energy  = parseFloat((v / 100).toFixed(3))
    const w_comfort = parseFloat((1 - w_energy).toFixed(3))
    setSaving(true)
    try {
      await axios.post('/config/weights', { w_comfort, w_energy })
    } catch (_) { } finally { setSaving(false) }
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
    <div className="card p-6 border-slate-700/60 shadow-xl bg-surface-800/80 backdrop-blur-xl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-bold text-white">AI Optimization Strategy</h3>
          <p className="text-[11px] text-slate-400 mt-0.5">Tune the PPO reward function weights in real-time</p>
        </div>
        {saving && <span className="text-[10px] px-2 py-1 rounded bg-brand-500/20 text-brand-300 animate-pulse">Updating DB...</span>}
      </div>

      <div className="flex items-center gap-4 text-xs font-semibold py-2">
        <div className="flex items-center gap-2 text-emerald-400 w-28 justify-end">
          <SmilePlus size={16} />
          <span>Max Comfort</span>
        </div>
        <input
          id="tradeoff-slider"
          type="range"
          min={0} max={100} step={5}
          value={value}
          onChange={handleChange}
          className="flex-1 h-2.5 rounded-full accent-brand-500 cursor-pointer bg-slate-700/50"
        />
        <div className="flex items-center gap-2 text-amber-400 w-28 justify-start">
          <span>Max Savings</span>
          <Zap size={16} />
        </div>
      </div>

      <div className="flex items-center justify-center gap-8 text-[11px] mt-4">
        <div className="flex flex-col items-center gap-1">
          <span className="text-slate-500 uppercase tracking-wider">Comfort Weight</span>
          <span className="text-lg font-bold text-emerald-300 font-mono">{comfortWeight}%</span>
        </div>
        <div className="w-px h-8 bg-slate-700/50" />
        <div className="flex flex-col items-center gap-1">
          <span className="text-slate-500 uppercase tracking-wider">Energy Weight</span>
          <span className="text-lg font-bold text-amber-300 font-mono">{energyWeight}%</span>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared Component: AI Impact Panel
// ---------------------------------------------------------------------------
function AIImpactPanel({ kpis }) {
  const baseline  = kpis?.baseline_kwh  ?? 0
  const optimized = kpis?.optimized_kwh ?? 0
  const deltaKwh  = Math.max(0, parseFloat((baseline - optimized).toFixed(1)))
  const deltaInr  = Math.round(deltaKwh * 7)

  return (
    <div className="card p-6 border-slate-700/60 shadow-xl bg-surface-800/80 backdrop-blur-xl h-full flex flex-col justify-center">
      <h3 className="text-sm font-bold text-white mb-6">Simulation Energy Impact</h3>
      <div className="grid grid-cols-2 gap-6 mb-6">
        <div className="rounded-2xl border border-slate-600/40 bg-slate-800/50 p-5">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Without AI (Fixed 22°C)</p>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-bold text-slate-200 font-mono">{baseline.toFixed(1)}</span>
            <span className="text-sm text-slate-500">kWh</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-600/50 mt-4">
            <div className="h-1.5 rounded-full bg-slate-500" style={{ width: '100%' }} />
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 shadow-[0_0_20px_rgba(16,185,129,0.05)]">
          <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-2">With AI Optimization</p>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-bold text-emerald-300 font-mono">{optimized.toFixed(1)}</span>
            <span className="text-sm text-emerald-600">kWh</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-700/50 mt-4 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-700"
              style={{ width: baseline > 0 ? `${Math.round((optimized / baseline) * 100)}%` : '60%' }}
            />
          </div>
        </div>
      </div>
      {deltaKwh > 0 ? (
        <div className="flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-emerald-500/15 border border-emerald-500/20">
          <Zap size={16} className="text-emerald-400 animate-pulse" />
          <span className="text-sm font-bold text-emerald-300">AI saved {deltaKwh.toFixed(1)} kWh (₹{deltaInr})</span>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-slate-800 border border-slate-700">
          <span className="text-sm text-slate-400">Baseline established. Awaiting optimization cycle...</span>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function OverviewView({ kpis, zones }) {
  const statCards = [
    { label: 'Avg Comfort Score', value: kpis?.avg_comfort_score != null ? `${kpis.avg_comfort_score}/100` : '—', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    { label: 'Energy Savings',    value: kpis?.energy_saving_pct != null ? `${kpis.energy_saving_pct}%` : '0%', color: 'text-brand-400', bg: 'bg-brand-500/10', border: 'border-brand-500/20' },
    { label: 'Total Saved (₹)',   value: kpis?.inr_saved_24h != null ? `₹${Math.round(kpis.inr_saved_24h)}` : '₹0', color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
    { label: 'Active Alerts',     value: kpis?.active_alerts ?? 0, color: kpis?.active_alerts > 0 ? 'text-red-400' : 'text-slate-400', bg: kpis?.active_alerts > 0 ? 'bg-red-500/10' : 'bg-slate-800', border: kpis?.active_alerts > 0 ? 'border-red-500/20' : 'border-slate-700' },
  ]

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Premium KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, i) => (
          <div key={i} className={`card p-5 ${card.bg} border ${card.border} backdrop-blur shadow-lg flex flex-col justify-center`}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">{card.label}</p>
            <p className={`text-2xl font-bold font-mono ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <AIImpactPanel kpis={kpis} />
        <div className="card p-0 border-slate-700/60 shadow-xl bg-surface-800/80 backdrop-blur-xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-700/50 bg-slate-800/50">
            <h3 className="text-sm font-bold text-white">Recent AI Decisions</h3>
          </div>
          <div className="flex-1 p-5 overflow-hidden">
            <ActionLog limit={3} />
          </div>
        </div>
      </div>

      <div className="card p-6 border-slate-700/60 shadow-xl bg-surface-800/80 backdrop-blur-xl">
        <ZoneHeatmap zones={zones} />
      </div>
    </div>
  )
}

function ZoneIntelligenceView({ zones }) {
  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <OccupancyChart />
        </div>
        <div className="flex flex-col gap-6">
          <TradeoffSlider />
          <div className="card p-5 border-slate-700/60 flex-1">
             <div className="flex flex-col h-full items-center justify-center text-center p-4">
                <BrainCircuit size={32} className="text-brand-500/50 mb-3" />
                <h4 className="text-sm font-bold text-slate-300">Self-Learning Engine</h4>
                <p className="text-xs text-slate-500 mt-2">The AI models standard occupancy patterns over a 30-day rolling window to pre-condition zones before arrival, reducing peak cooling loads.</p>
             </div>
          </div>
        </div>
      </div>
      <SetpointCard zones={zones} />
    </div>
  )
}

function AnalyticsView({ kpis, trends }) {
  return (
    <div className="space-y-6 animate-fade-up">
      <EnergyTracker kpis={kpis} trends={trends} />
      <div className="card p-6 border-slate-700/60 shadow-xl">
        <TrendChart trends={trends} />
      </div>
    </div>
  )
}

function LogsView({ alerts }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 h-[calc(100vh-140px)] animate-fade-up">
      <div className="card p-6 flex flex-col border-slate-700/60 shadow-xl h-full overflow-hidden">
        <h3 className="text-sm font-bold text-white mb-4">Complete Decision Log</h3>
        <div className="flex-1 overflow-y-auto">
          <ActionLog />
        </div>
      </div>
      <div className="flex flex-col gap-6 h-full overflow-hidden">
        <AlertFeed alerts={alerts} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sidebar Component
// ---------------------------------------------------------------------------
function Sidebar({ currentView, setCurrentView }) {
  const navItems = [
    { id: 'overview',  icon: LayoutDashboard, label: 'Command Center' },
    { id: 'zones',     icon: BrainCircuit,    label: 'Zone Intelligence' },
    { id: 'analytics', icon: LineChart,       label: 'Energy Analytics' },
    { id: 'logs',      icon: TerminalSquare,  label: 'System Logs' },
  ]

  return (
    <aside className="w-64 bg-surface-900 border-r border-slate-800 flex flex-col h-screen sticky top-0 shrink-0">
      <div className="p-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.4)]">
            <Thermometer size={16} className="text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight">Comfort OS</h1>
            <p className="text-[9px] font-bold text-brand-400 uppercase tracking-widest mt-0.5">Enterprise</p>
          </div>
        </div>
      </div>
      
      <nav className="flex-1 px-3 py-6 space-y-1.5">
        <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-600 mb-3">Dashboards</p>
        {navItems.map(item => {
          const Icon = item.icon
          const isActive = currentView === item.id
          return (
            <button
              key={item.id}
              onClick={() => setCurrentView(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200
                ${isActive 
                  ? 'bg-brand-500/10 text-brand-300 border border-brand-500/20 shadow-[inset_0_0_12px_rgba(99,102,241,0.1)]' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'}`}
            >
              <Icon size={16} className={isActive ? 'text-brand-400' : 'text-slate-500'} />
              {item.label}
            </button>
          )
        })}
      </nav>

      <div className="p-4 border-t border-slate-800">
        <div className="rounded-xl bg-slate-800/50 border border-slate-700/50 p-4">
          <p className="text-[10px] text-slate-400 leading-relaxed text-center">
            Nexus Corporate Tower<br/>
            Pune, Maharashtra
          </p>
        </div>
      </div>
    </aside>
  )
}

// ---------------------------------------------------------------------------
// Top Header Component
// ---------------------------------------------------------------------------
function Header({ tariff, weather, connected }) {
  return (
    <header className="h-16 flex items-center justify-between px-8 bg-surface-900/80 backdrop-blur-md border-b border-slate-800 sticky top-0 z-10">
      <div className="flex items-center gap-4">
        <h2 className="text-sm font-bold text-white tracking-wide">Building Simulation Mode</h2>
        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-brand-500/20 text-brand-300 border border-brand-500/30">
          Demo Active
        </span>
      </div>

      <div className="flex items-center gap-5">
        {weather && (
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            {weather.is_heat_wave && <span className="bg-red-500/20 text-red-300 px-1.5 py-0.5 rounded text-[10px] uppercase">Heat Wave</span>}
            <span className="font-mono bg-slate-800 px-2 py-1 rounded-md border border-slate-700">{weather.outdoor_temp}°C Outdoor</span>
          </div>
        )}
        
        {tariff && (
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold font-mono border shadow-sm
            ${tariff.is_peak
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'}`}>
            <div className={`w-1.5 h-1.5 rounded-full pulse-dot ${tariff.is_peak ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            {tariff.window} · ₹{tariff.rate}/kWh
          </div>
        )}

        <div className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${connected ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-slate-500 bg-slate-800 border-slate-700'}`}>
          {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
          <span>{connected ? 'Live Data' : 'Connecting'}</span>
        </div>
      </div>
    </header>
  )
}

// ---------------------------------------------------------------------------
// Main Dashboard Layout
// ---------------------------------------------------------------------------
export default function Dashboard() {
  const { zones, kpis, weather, tariff, alerts, trends, connected } = useZoneData()
  const [currentView, setCurrentView] = useState('overview')

  return (
    <div className="min-h-screen bg-[#0b0f19] flex font-sans text-slate-200">
      <Sidebar currentView={currentView} setCurrentView={setCurrentView} />
      
      <div className="flex-1 flex flex-col min-w-0">
        <Header tariff={tariff} weather={weather} connected={connected} />
        
        <main className="flex-1 p-8 overflow-y-auto overflow-x-hidden">
          <div className="max-w-[1400px] mx-auto">
            {currentView === 'overview'  && <OverviewView kpis={kpis} zones={zones} />}
            {currentView === 'zones'     && <ZoneIntelligenceView zones={zones} />}
            {currentView === 'analytics' && <AnalyticsView kpis={kpis} trends={trends} />}
            {currentView === 'logs'      && <LogsView alerts={alerts} />}
          </div>
        </main>
      </div>
    </div>
  )
}
