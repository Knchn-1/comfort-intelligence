/** SetpointCard — per-zone recommended adjustments with confidence badges */
import React, { useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { Thermometer, TrendingUp, TrendingDown, Minus, CheckCircle, ShieldCheck, Clock } from 'lucide-react'

function DeltaIcon({ delta }) {
  if (!delta || delta === 0) return <Minus size={14} className="text-slate-400" />
  if (delta < 0) return <TrendingDown size={14} className="text-blue-400" />
  return <TrendingUp size={14} className="text-orange-400" />
}

function ConfidenceBadge({ confidence, autoApply }) {
  const pct = Math.round((confidence ?? 0.85) * 100)
  if (pct >= 70) {
    return (
      <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full
                       bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
        <ShieldCheck size={9} />
        {pct}% — Auto-applying
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full
                     bg-amber-500/10 text-amber-300 border border-amber-500/30">
      <Clock size={9} />
      {pct}% — Queued for review
    </span>
  )
}

function SetpointRow({ zone }) {
  const [applying, setApplying] = useState(false)

  const recommendedSp = zone.setpoint != null
    ? (zone.setpoint + (zone.recommended_delta || 0))
    : 24.0

  // Positive delta = higher setpoint = less cooling = energy saved
  // Negative delta = lower setpoint = more cooling = energy cost
  const energySavingEst = zone.recommended_delta
    ? zone.recommended_delta * (zone.area_m2 || 200) * 0.05
    : 0

  const applySetpoint = async () => {
    setApplying(true)
    try {
      await axios.post(`/api/zones/${zone.id || zone.zone_id}/setpoint`, {
        setpoint: Math.min(28, Math.max(18, parseFloat(recommendedSp.toFixed(1))))
      })
      toast.success(`✓ Adjustment applied for ${zone.name}`)
    } catch {
      toast.error(`Failed to apply adjustment for ${zone.name}`)
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="flex items-start gap-3 py-3 border-b border-slate-700/50 last:border-0">
      <div className="flex-1 min-w-0 space-y-1.5">
        <p className="text-xs font-semibold text-white truncate">{zone.name}</p>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-400 font-mono">
            Current: {zone.setpoint?.toFixed(1) ?? '—'}°C
          </span>
          <DeltaIcon delta={zone.recommended_delta} />
          <span className={`text-[11px] font-mono font-semibold
            ${(zone.recommended_delta || 0) < 0 ? 'text-blue-400'
            : (zone.recommended_delta || 0) > 0 ? 'text-orange-400'
            : 'text-slate-400'}`}>
            {recommendedSp.toFixed(1)}°C
          </span>
        </div>
        {energySavingEst > 0 && (
          <p className="text-[10px] text-emerald-500">
            ~{energySavingEst.toFixed(1)} kWh est. saving
          </p>
        )}
        {/* Confidence badge */}
        <ConfidenceBadge confidence={zone.confidence} />
      </div>

      <div className="text-right shrink-0 pt-0.5">
        <p className={`text-xs font-medium mb-2
          ${(zone.comfort_score ?? 0) >= 75 ? 'text-emerald-400'
          : (zone.comfort_score ?? 0) >= 50 ? 'text-amber-400'
          : 'text-red-400'}`}>
          {zone.comfort_score != null ? Math.round(zone.comfort_score) : '—'}
          <span className="text-slate-500 font-normal">/100</span>
        </p>
        {zone.recommended_delta !== 0 ? (
          <button
            onClick={applySetpoint}
            disabled={applying}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold
                       bg-brand-600/30 hover:bg-brand-600 text-brand-300 hover:text-white
                       border border-brand-600/40 transition-all duration-150 disabled:opacity-40"
          >
            {applying ? '…' : 'Apply'}
          </button>
        ) : (
          <CheckCircle size={14} className="text-emerald-500 mx-auto" />
        )}
      </div>
    </div>
  )
}

export default function SetpointCard({ zones }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Thermometer size={14} className="text-brand-400" />
        <p className="section-title mb-0">Recommended Adjustments</p>
      </div>
      <div className="card px-4 py-2">
        {zones.length === 0
          ? <p className="text-slate-500 text-sm py-6 text-center">Loading zones…</p>
          : zones.map((z) => <SetpointRow key={z.id || z.zone_id} zone={z} />)
        }
      </div>
    </div>
  )
}
