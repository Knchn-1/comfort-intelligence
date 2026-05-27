/**
 * App.jsx — Root layout: sidebar navigation + header bar + view router.
 */
import React, { useState } from 'react'
import { useSimulation } from './data/simulator'
import CommandCenter from './pages/CommandCenter'
import ZoneIntelligence from './pages/ZoneIntelligence'
import EnergyAnalytics from './pages/EnergyAnalytics'
import AIIntelligence from './pages/AIIntelligence'
import DigitalTwin from './pages/DigitalTwin'
import SystemLogs from './pages/SystemLogs'
import {
  LayoutDashboard, BrainCircuit, LineChart, Cpu, Box, TerminalSquare,
  Thermometer, Wifi
} from 'lucide-react'

const NAV = [
  { id: 'command',   icon: LayoutDashboard, label: 'Command Center' },
  { id: 'zones',     icon: BrainCircuit,    label: 'Zone Intelligence' },
  { id: 'energy',    icon: LineChart,        label: 'Energy Analytics' },
  { id: 'ai',        icon: Cpu,             label: 'AI Intelligence' },
  { id: 'twin',      icon: Box,             label: '3D Digital Twin' },
  { id: 'logs',      icon: TerminalSquare,  label: 'System Logs' },
]

/* ── Sidebar ─────────────────────────────────────────────────────────────── */
function Sidebar({ view, setView }) {
  return (
    <aside className="w-[232px] bg-gray-900/70 backdrop-blur-xl border-r border-gray-800/80 flex flex-col h-screen sticky top-0 shrink-0">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-gray-800/80">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/25">
            <Thermometer size={17} className="text-white" />
          </div>
          <div>
            <h1 className="text-[15px] font-extrabold text-white tracking-tight leading-none">Comfort OS</h1>
            <p className="text-[8px] font-bold text-emerald-400 uppercase tracking-[0.25em] mt-0.5">Enterprise HVAC AI</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-5 space-y-1">
        <p className="px-3 text-[9px] font-bold uppercase tracking-[0.2em] text-gray-600 mb-3">Dashboards</p>
        {NAV.map(n => {
          const I = n.icon; const on = view === n.id
          return (
            <button key={n.id} onClick={() => setView(n.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200
                ${on ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 shadow-[inset_0_0_12px_rgba(16,185,129,0.08)]'
                     : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/60 border border-transparent'}`}>
              <I size={15} className={on ? 'text-emerald-400' : 'text-gray-400'} />
              {n.label}
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-gray-800/80">
        <div className="rounded-xl bg-gray-800/40 border border-gray-700/40 p-3 text-center space-y-0.5">
          <p className="text-[10px] text-gray-400 font-medium">Nexus Corporate Tower</p>
          <p className="text-[9px] text-gray-600">Pune, Maharashtra</p>
          <p className="text-[8px] text-gray-600 mt-1">BACnet/IP · Modbus RTU</p>
        </div>
      </div>
    </aside>
  )
}

/* ── Header ──────────────────────────────────────────────────────────────── */
function Header({ sim }) {
  const mc = {
    REACTIVE:  'bg-amber-500/15 text-amber-300 border-amber-500/30',
    LEARNING:  'bg-blue-500/15 text-blue-300 border-blue-500/30',
    OPTIMIZED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  }
  return (
    <header className="h-[52px] flex items-center justify-between px-6 bg-gray-950/80 backdrop-blur-lg border-b border-gray-800/60 sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <span className="text-xs font-bold text-gray-300 tracking-wide">Building Simulation</span>
        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${mc[sim.aiMode]}`}>
          AI: {sim.aiMode}
        </span>
        {sim.judgeModeActive && (
          <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-red-500/20 text-red-300 border border-red-500/30 animate-pulse">
            ⚡ Judge Mode ({sim.judgeModePhase})
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        {sim.weather.isHeatWave && (
          <span className="badge-red text-[9px] uppercase font-bold">🔥 Heat Wave</span>
        )}
        <span className="text-[11px] font-mono bg-gray-800/80 px-2.5 py-1 rounded-lg border border-gray-700 text-gray-300">
          {sim.weather.outdoorTemp}°C Outdoor
        </span>
        <span className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5
          ${sim.tariff.isPeak
            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
            : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${sim.tariff.isPeak ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
          {sim.tariff.window} · ₹{sim.tariff.rate}/kWh
        </span>
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold bg-emerald-500/8 px-2.5 py-1 rounded-lg border border-emerald-500/15">
          <Wifi size={11} />
          <span>Live Data</span>
        </div>
      </div>
    </header>
  )
}

/* ── Root ─────────────────────────────────────────────────────────────────── */
export default function App() {
  const sim = useSimulation()
  const [view, setView] = useState('command')
  return (
    <div className="min-h-screen bg-gray-950 flex font-sans text-gray-200">
      <Sidebar view={view} setView={setView} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header sim={sim} />
        <main className="flex-1 p-6 overflow-y-auto overflow-x-hidden">
          <div className="max-w-[1420px] mx-auto">
            {view === 'command' && <CommandCenter sim={sim} />}
            {view === 'zones'   && <ZoneIntelligence sim={sim} />}
            {view === 'energy'  && <EnergyAnalytics sim={sim} />}
            {view === 'ai'      && <AIIntelligence sim={sim} />}
            {view === 'twin'    && <DigitalTwin sim={sim} />}
            {view === 'logs'    && <SystemLogs sim={sim} />}
          </div>
        </main>
      </div>
    </div>
  )
}
