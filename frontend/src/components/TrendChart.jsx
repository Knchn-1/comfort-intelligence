/**
 * TrendChart — collapsible 24h real-time energy comparison.
 * Shows: Baseline (fixed 22°C setpoint) vs AI-Optimised energy.
 * Moved to "Details" collapsible section — not shown in main demo view.
 */
import React, { useState } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { ChevronDown, ChevronRight } from 'lucide-react'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface-700 border border-slate-600 rounded-xl p-3 text-xs space-y-1">
      <p className="text-slate-400 font-mono">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: {typeof p.value === 'number' ? p.value.toFixed(1) : p.value} kWh
        </p>
      ))}
    </div>
  )
}

export default function TrendChart({ trends }) {
  const [open, setOpen] = useState(false)

  // Use last 24 data points (24 h window)
  const data = (trends || []).slice(-24).map((t) => ({
    time:     t.timestamp?.slice(11, 16) || '',
    baseline: t.baseline_kwh ?? (t.energy_kwh ? parseFloat((t.energy_kwh * 1.28).toFixed(1)) : 0),
    actual:   parseFloat((t.energy_kwh || 0).toFixed(1)),
  }))

  return (
    <div className="card p-4">
      {/* Collapsible header */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-sm font-semibold text-slate-300
                   hover:text-white transition-colors"
      >
        <span>📊 24h Energy Trend — Fixed Setpoint vs AI-Optimised (Details)</span>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button>

      {open && (
        <div className="mt-4">
          {data.length === 0 ? (
            <div className="h-40 flex items-center justify-center text-slate-500 text-sm">
              Collecting trend data…
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={data} margin={{ top: 4, right: 16, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tc-base-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="tc-act-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#25a26e" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#25a26e" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="baseline" name="Fixed setpoint (22°C)"
                    stroke="#f59e0b" fill="url(#tc-base-grad)" strokeWidth={1.5} strokeDasharray="4 2" />
                  <Area type="monotone" dataKey="actual" name="AI-optimised"
                    stroke="#25a26e" fill="url(#tc-act-grad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
              <p className="text-[10px] text-slate-500 mt-2 text-center italic">
                Simulation-projected baselines. Empirical validation requires sub-metered HVAC data.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
