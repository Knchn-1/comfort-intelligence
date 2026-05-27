/**
 * EnergyAnalytics.jsx — KPI stat cards, 24h energy comparison chart,
 * CO₂ reduction metric, ASHRAE/DOE footnotes.
 */
import React from 'react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts'
import { Zap, IndianRupee, SmilePlus } from 'lucide-react'

/* ── Stat Card ───────────────────────────────────────────────────────────── */
function StatCard({ icon: Icon, label, value, unit, color, sub }) {
  return (
    <div className="card p-5 flex items-center gap-4">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
        <Icon size={20} className="text-white" />
      </div>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400">{label}</p>
        <p className="text-2xl font-bold font-mono text-white">
          {value ?? '—'}
          {unit && <span className="text-sm font-normal text-gray-400 ml-1">{unit}</span>}
        </p>
        {sub && <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

/* ── Custom Tooltip ──────────────────────────────────────────────────────── */
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-3 text-[11px] space-y-1 shadow-xl">
      <p className="text-gray-400 font-mono">{label}</p>
      {payload.map(p => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: <span className="font-semibold">{typeof p.value === 'number' ? p.value.toFixed(1) : p.value} kWh</span>
        </p>
      ))}
    </div>
  )
}

/* ── Main Export ──────────────────────────────────────────────────────────── */
export default function EnergyAnalytics({ sim }) {
  const k = sim.kpis
  const co2 = k ? (k.kwhSaved24h * 0.82).toFixed(1) : '—'

  return (
    <div className="space-y-6 animate-fade-in">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 mb-1">Energy & Savings</p>

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={Zap} label="kWh Saved (24h)"
          value={k?.kwhSaved24h?.toFixed(1)} unit="kWh"
          color="bg-blue-600/80"
          sub={`Projected ${k?.energySavingPct?.toFixed(1) ?? '—'}% reduction`} />
        <StatCard icon={IndianRupee} label="₹ Saved (24h)"
          value={k?.inrSaved24h ?? null} unit="₹"
          color="bg-indigo-600/80"
          sub="@ ₹7/kWh avg Maharashtra commercial tariff" />
        <StatCard icon={SmilePlus} label="Avg Comfort Score"
          value={k?.avgComfort?.toFixed(1)} unit="/100"
          color="bg-emerald-600/80"
          sub="ISO 7730 PMV/PPD weighted across 6 zones" />
      </div>

      {/* CO₂ Metric */}
      <div className="card p-5 border-teal-500/20 bg-teal-500/[0.03] flex items-center gap-5">
        <div className="w-14 h-14 rounded-2xl bg-teal-600/20 border border-teal-500/20 flex items-center justify-center shrink-0">
          <span className="text-2xl">🌱</span>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-teal-400">Carbon Reduction</p>
          <p className="text-3xl font-bold font-mono text-teal-300 mt-0.5">
            {co2} <span className="text-sm font-normal text-teal-600">kg CO₂</span>
          </p>
          <p className="text-[10px] text-gray-400 mt-1">India CEA 2023 grid emission factor: <span className="font-mono text-teal-400">0.82 kg CO₂/kWh</span></p>
        </div>
      </div>

      {/* 24h Energy Chart */}
      <div className="card p-6">
        <div className="mb-4">
          <p className="text-sm font-bold text-white">Fixed Setpoint (22°C) vs AI-Optimised — 24h Energy</p>
          <p className="text-[10px] text-gray-400 mt-0.5">Hourly energy consumption comparison (simulation environment)</p>
        </div>

        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={sim.trends} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id="ea-base" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="ea-opt" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#6b7280' }} />
            <YAxis tick={{ fontSize: 10, fill: '#6b7280' }} label={{ value: 'kWh', angle: -90, position: 'insideLeft', style: { fontSize: 10, fill: '#6b7280' }}} />
            <Tooltip content={<ChartTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11, paddingTop: '8px' }} />
            <Area type="monotone" dataKey="baseline" name="Fixed setpoint (22°C)"
              stroke="#f59e0b" fill="url(#ea-base)" strokeWidth={1.5} strokeDasharray="5 3" />
            <Area type="monotone" dataKey="optimized" name="AI-optimised"
              stroke="#10b981" fill="url(#ea-opt)" strokeWidth={2.5} />
          </AreaChart>
        </ResponsiveContainer>

        <p className="text-[10px] text-gray-400 mt-4 text-center italic leading-relaxed">
          Projected 22–28% reduction (ASHRAE/DOE benchmarks, simulation-validated).<br />
          Baseline = fixed 22°C setpoint across all zones. CO₂ = kWh_saved × 0.82 kg/kWh (India CEA 2023).<br />
          Monetary savings = kWh_saved × ₹7/kWh (Maharashtra commercial avg tariff).
        </p>
      </div>

      <p className="text-[9px] text-gray-600 italic text-right">
        Decisions are simulation-projected. Live deployment requires direct BMS integration via BACnet/IP.
      </p>
    </div>
  )
}
