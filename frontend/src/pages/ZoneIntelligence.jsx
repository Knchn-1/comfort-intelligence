/**
 * ZoneIntelligence.jsx — Occupancy patterns, AI tradeoff slider,
 * self-learning engine, and per-zone setpoint recommendations.
 */
import React, { useState } from 'react'
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import {
  BrainCircuit, SmilePlus, Zap, Thermometer,
  TrendingDown, TrendingUp, Minus, CheckCircle, ShieldCheck,
  Droplets, Activity, Users, LayoutGrid
} from 'lucide-react'

const ZONE_TABS = [
  { id: 'zone_1', label: 'Open Office' },
  { id: 'zone_2', label: 'Cafeteria' },
  { id: 'zone_3', label: 'Server Room' },
  { id: 'zone_4', label: 'Lobby' },
  { id: 'zone_5', label: 'Exec Suite' },
  { id: 'zone_6', label: 'Car Park' },
]

/* ── Zone Status Heatmap ─────────────────────────────────────────────────── */
function ZoneHeatmap({ zones }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 px-1">
        <h2 className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Zone Status Heatmap</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {zones.map(z => {
          const isComf = z.comfortScore >= 75
          const isMod = z.comfortScore >= 50 && z.comfortScore < 75
          const borderColor = isComf ? 'border-emerald-500/40' : isMod ? 'border-amber-500/40' : 'border-red-500/40'
          const ringColor = isComf ? 'text-emerald-400' : isMod ? 'text-amber-400' : 'text-red-400'
          const bgGlow = isComf ? 'bg-emerald-500/5' : isMod ? 'bg-amber-500/5' : 'bg-red-500/5'
          
          return (
            <div key={z.id} className={`card p-5 border flex flex-col justify-between ${borderColor} ${bgGlow} transition-all duration-500`}>
              {/* Header */}
              <div className="flex justify-between items-start mb-6">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <p className="text-[9px] uppercase tracking-widest text-gray-500 font-bold">{z.type.replace('_', ' ')}</p>
                    {z.critical && <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-blue-500/20 text-blue-300">Hold Mode</span>}
                  </div>
                  <p className="text-[13px] font-bold text-white">{z.name}</p>
                </div>
                {/* Circular Score */}
                <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                  <svg className="absolute inset-0 w-full h-full -rotate-90">
                    <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-gray-800/80" />
                    <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" strokeWidth="2.5" 
                      strokeDasharray="150.8" strokeDashoffset={150.8 - (150.8 * z.comfortScore) / 100}
                      className={`transition-all duration-1000 ${ringColor}`} />
                  </svg>
                  <div className="text-center z-10 flex flex-col items-center justify-center mt-0.5">
                    <span className={`text-lg font-bold leading-none ${ringColor}`}>{Math.round(z.comfortScore)}</span>
                    <span className="text-[7px] text-gray-500 leading-none mt-0.5">/ 100</span>
                  </div>
                </div>
              </div>
              
              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-y-4 gap-x-2 mb-6">
                <div className="flex items-center gap-2 text-gray-300">
                  <Thermometer size={13} className="text-gray-500" />
                  <span className="text-[11px] font-mono font-medium tracking-wide">{z.temp.toFixed(1)}°C</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <Droplets size={13} className="text-gray-500" />
                  <span className="text-[11px] font-mono font-medium tracking-wide">{z.humidity}%</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <Activity size={13} className="text-gray-500" />
                  <span className="text-[11px] font-mono font-medium tracking-wide">{z.co2} ppm</span>
                </div>
                <div className="flex items-center gap-2 text-gray-300">
                  <Users size={13} className="text-gray-500" />
                  <span className="text-[11px] font-mono font-medium tracking-wide">{z.occupancy}</span>
                </div>
              </div>
              
              {/* Footer */}
              <div className="flex justify-between items-center pt-4 border-t border-gray-800/60">
                <span className="text-[10px] text-gray-500">Target setpoint</span>
                <span className="text-xs font-bold font-mono text-gray-200">{z.setpoint.toFixed(1)}°C</span>
              </div>
            </div>
          )
        })}
      </div>
      {/* Legend */}
      <div className="flex items-center gap-6 mt-1 px-1">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="text-[10px] text-gray-500 font-medium">≥ 75 Comfortable</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          <span className="text-[10px] text-gray-500 font-medium">50 - 75 Moderate</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
          <span className="text-[10px] text-gray-500 font-medium">&lt; 50 Uncomfortable</span>
        </div>
      </div>
    </div>
  )
}

/* ── Occupancy Chart ─────────────────────────────────────────────────────── */
function OccupancyChart({ occupancyData, zone, setZone }) {
  const d = occupancyData[zone] || { actual: [], learned: [] }
  const chartData = Array.from({ length: 24 }, (_, h) => ({
    hour: `${String(h).padStart(2, '0')}:00`,
    actual: d.actual[h] ?? 0,
    learned: d.learned[h] ?? 0,
  }))

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-sm font-bold text-white">Occupancy Pattern</p>
          <p className="text-[10px] text-gray-400 mt-0.5">Actual vs 30-day Learned Baseline — ASHRAE 62.1 ventilation correlation</p>
        </div>
      </div>

      {/* Zone tabs */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {ZONE_TABS.map(t => (
          <button key={t.id} onClick={() => setZone(t.id)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all duration-200
              ${zone === t.id
                ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      <ResponsiveContainer width="100%" height={210}>
        <ComposedChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis dataKey="hour" tick={{ fontSize: 9, fill: '#6b7280' }} interval={3} />
          <YAxis tick={{ fontSize: 10, fill: '#6b7280' }} />
          <Tooltip contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: '12px', fontSize: '11px' }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="actual" name="Live occupancy (today)" fill="#6366f1" opacity={0.7} radius={[3, 3, 0, 0]} />
          <Line type="monotone" dataKey="learned" name="30-day learned pattern"
            stroke="#10b981" strokeWidth={2.5} dot={false} strokeDasharray="5 3" connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="text-[10px] text-gray-400 mt-2">
        Bars = live PIR/CO₂ sensors · Dashed line = rolling 30-day average per (day_of_week, hour) bin
      </p>
    </div>
  )
}

/* ── Tradeoff Slider ─────────────────────────────────────────────────────── */
function TradeoffSlider({ comfortWeight, setTradeoff }) {
  return (
    <div className="card p-5">
      <h3 className="text-sm font-bold text-white mb-1">AI Optimization Strategy</h3>
      <p className="text-[10px] text-gray-400 mb-4">
        Adjust RL reward weights — changes apply in real-time to PPO policy (Stable-Baselines3)
      </p>

      <div className="flex items-center gap-4 text-xs font-semibold py-2">
        <div className="flex items-center gap-1.5 text-emerald-400 w-28 justify-end">
          <SmilePlus size={14} /><span>Max Comfort</span>
        </div>
        <input type="range" min={0} max={100} step={5} value={comfortWeight}
          onChange={e => setTradeoff(parseInt(e.target.value, 10))}
          className="flex-1 h-2 rounded-full accent-emerald-500 cursor-pointer bg-gray-700/50 appearance-auto" />
        <div className="flex items-center gap-1.5 text-amber-400 w-28">
          <span>Max Savings</span><Zap size={14} />
        </div>
      </div>

      <div className="flex justify-center gap-8 text-[11px] mt-3">
        <div className="text-center">
          <span className="text-gray-400 uppercase tracking-wider text-[9px] block">Comfort w₁</span>
          <span className="text-lg font-bold text-emerald-300 font-mono">{comfortWeight}%</span>
        </div>
        <div className="w-px h-10 bg-gray-700" />
        <div className="text-center">
          <span className="text-gray-400 uppercase tracking-wider text-[9px] block">Energy w₂</span>
          <span className="text-lg font-bold text-amber-300 font-mono">{100 - comfortWeight}%</span>
        </div>
      </div>
    </div>
  )
}

/* ── Self-Learning Engine Card ───────────────────────────────────────────── */
function SelfLearningCard() {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-3">
        <BrainCircuit size={16} className="text-emerald-400" />
        <h3 className="text-sm font-bold text-white">Self-Learning Engine</h3>
      </div>
      <div className="space-y-2.5 text-xs text-gray-400 leading-relaxed">
        <p>The AI observes building occupancy over a <span className="text-emerald-300 font-semibold">30-day rolling window</span> and
          pre-cools zones up to <span className="text-emerald-300 font-semibold">20 minutes</span> before predicted arrival.</p>
        <div className="space-y-1.5 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="badge-amber">Days 0–7</span>
            <span className="text-gray-400">REACTIVE — Observe only, ASHRAE defaults</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="badge-blue">Days 7–30</span>
            <span className="text-gray-400">LEARNING — Low-confidence pattern matching</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="badge-green">Day 30+</span>
            <span className="text-gray-400">OPTIMIZED — Full pre-conditioning enabled</span>
          </div>
        </div>
        <p className="text-[10px] text-gray-400 italic mt-2">
          Integration: BACnet/IP setpoint writes · Modbus RTU sensor polling · ASHRAE 55-2010 adaptive model
        </p>
      </div>
    </div>
  )
}

/* ── Setpoint Row ────────────────────────────────────────────────────────── */
function SetpointRow({ zone, applySetpoint }) {
  const recommended = Math.round(Math.min(26, Math.max(18, zone.setpoint + (zone.lastDelta || 0))) * 10) / 10
  const delta = zone.lastDelta || 0

  return (
    <div className="flex items-center gap-4 py-3.5 border-b border-gray-800/60 last:border-0">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <p className="text-xs font-semibold text-white truncate">{zone.name}</p>
          {zone.critical && <span className="badge-blue text-[9px]">24×7 Critical</span>}
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[11px] text-gray-400 font-mono">Current: {zone.setpoint}°C</span>
          {delta < 0 ? <TrendingDown size={12} className="text-blue-400" />
           : delta > 0 ? <TrendingUp size={12} className="text-orange-400" />
           : <Minus size={12} className="text-gray-400" />}
          <span className={`text-[11px] font-mono font-semibold
            ${delta < 0 ? 'text-blue-400' : delta > 0 ? 'text-orange-400' : 'text-gray-400'}`}>
            → {recommended}°C
          </span>
        </div>
        <span className={`text-[10px] ${zone.comfortScore >= 80 ? 'text-emerald-400' : zone.comfortScore >= 65 ? 'text-amber-400' : 'text-red-400'}`}>
          Comfort: {Math.round(zone.comfortScore)}/100 · PMV: {zone.pmv?.toFixed(2)}
        </span>
      </div>
      <div className="shrink-0">
        {zone.critical ? (
          <span className="text-[10px] px-2.5 py-1.5 rounded-lg bg-blue-500/10 text-blue-300 border border-blue-500/30 flex items-center gap-1">
            <ShieldCheck size={10} />Hold mode
          </span>
        ) : delta !== 0 ? (
          <button onClick={() => applySetpoint(zone.id, recommended)}
            className="px-3.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20 transition-all">
            Apply
          </button>
        ) : (
          <CheckCircle size={15} className="text-emerald-500/70" />
        )}
      </div>
    </div>
  )
}

/* ── Main Export ──────────────────────────────────────────────────────────── */
export default function ZoneIntelligence({ sim }) {
  const [selZone, setSelZone] = useState('zone_1')

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top Heatmap Section */}
      <ZoneHeatmap zones={sim.zones} />

      {/* Analytics Section */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 pt-2 border-t border-gray-800/60">
        <div className="xl:col-span-2">
          <OccupancyChart occupancyData={sim.occupancyData} zone={selZone} setZone={setSelZone} />
        </div>
        <div className="flex flex-col gap-5">
          <TradeoffSlider comfortWeight={sim.comfortWeight} setTradeoff={sim.setTradeoff} />
          <SelfLearningCard />
        </div>
      </div>

      {/* Recommended Adjustments */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Thermometer size={14} className="text-emerald-400" />
          <h3 className="text-sm font-bold text-white">Recommended Adjustments</h3>
          <span className="text-[10px] text-gray-400 font-mono">(hard limit: 18°C – 26°C per ASHRAE 55)</span>
        </div>
        {sim.zones.map(z => <SetpointRow key={z.id} zone={z} applySetpoint={sim.applySetpoint} />)}
        <p className="text-[9px] text-gray-600 mt-3 italic">
          Decisions are simulation-projected. Live deployment requires direct BMS integration via BACnet/IP.
        </p>
      </div>
    </div>
  )
}
