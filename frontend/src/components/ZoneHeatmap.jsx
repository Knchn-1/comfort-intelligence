/**
 * ZoneHeatmap — 2×3 grid of zone tiles.
 * Color: green > 75, yellow 50–75, red < 50 (comfort score).
 */
import React, { useState } from 'react'
import { Thermometer, Wind, Users, Activity, Info } from 'lucide-react'

function ComfortTooltip() {
  const [open, setOpen] = useState(false)
  return (
    <span className="relative inline-block">
      <button onClick={() => setOpen(!open)} className="text-slate-500 hover:text-brand-400 transition-colors" aria-label="Comfort score info">
        <Info size={11} />
      </button>
      {open && (
        <div className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3 rounded-xl bg-surface-800 border border-slate-600 shadow-2xl text-[10px] text-slate-300 leading-relaxed">
          <p className="font-semibold text-white mb-1">How Comfort Score is Calculated</p>
          <p>Based on the <span className="text-brand-300">ASHRAE PMV</span> (Predicted Mean Vote) standard. PMV uses room temperature, humidity, air speed, and occupant density to rate comfort from −3 (very cold) to +3 (very hot).</p>
          <p className="mt-1.5 font-mono text-[9px] text-brand-300 bg-brand-500/10 rounded px-2 py-1">comfort_score = 100 − (|PMV| / 3) × 100</p>
          <p className="mt-1.5">50 = perfectly neutral. Below 30 = unacceptable discomfort.</p>
        </div>
      )}
    </span>
  )
}

function comfortColor(score) {
  if (score == null) return { bg: 'bg-slate-700', text: 'text-slate-400', border: 'border-slate-600', glow: '' }
  if (score >= 75)   return { bg: 'bg-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-500/40', glow: 'shadow-[0_0_16px_rgba(16,185,129,0.2)]' }
  if (score >= 50)   return { bg: 'bg-amber-500/15',   text: 'text-amber-300',   border: 'border-amber-500/40',   glow: 'shadow-[0_0_16px_rgba(245,158,11,0.2)]' }
  return               { bg: 'bg-red-500/15',           text: 'text-red-300',     border: 'border-red-500/40',     glow: 'shadow-[0_0_16px_rgba(239,68,68,0.2)]' }
}

function ZoneTile({ zone }) {
  const score  = zone.comfort_score != null ? Math.round(zone.comfort_score) : null
  const colors = comfortColor(score)
  const isEmpty = zone.occupancy === 0

  return (
    <div className={`relative rounded-2xl border p-4 transition-all duration-500 cursor-default
                     hover:scale-[1.02] hover:-translate-y-0.5
                     ${colors.bg} ${colors.border} ${colors.glow}`}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">{zone.type?.replace(/_/g, ' ')}</p>
          <h3 className="text-sm font-semibold text-white mt-0.5 leading-tight">{zone.name}</h3>
        </div>
        <div className="flex flex-col items-end gap-1">
          {!zone.is_valid && (
            <span className="badge-red text-[10px]">⚠ Sensor</span>
          )}
          {isEmpty && (
            <span className="badge-blue text-[10px]">Hold Mode</span>
          )}
        </div>
      </div>

      {/* Comfort score ring */}
      <div className="flex items-center justify-center my-3">
        <div className={`relative w-16 h-16 rounded-full border-4 ${colors.border}
                         flex items-center justify-center`}>
          <span className={`text-xl font-bold ${colors.text}`}>
            {score ?? '—'}
          </span>
          <span className="absolute -bottom-1 text-[9px] text-slate-400 flex items-center gap-0.5">/ 100 <ComfortTooltip /></span>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2 mt-3">
        <div className="flex items-center gap-1.5">
          <Thermometer size={12} className="text-slate-400 shrink-0" />
          <span className="text-xs text-slate-300 font-mono">
            {zone.zone_temp != null ? `${zone.zone_temp.toFixed(1)}°C` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Wind size={12} className="text-slate-400 shrink-0" />
          <span className="text-xs text-slate-300 font-mono">
            {zone.humidity != null ? `${zone.humidity.toFixed(0)}%` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Activity size={12} className="text-slate-400 shrink-0" />
          <span className="text-xs text-slate-300 font-mono">
            {zone.co2 != null ? `${Math.round(zone.co2)} ppm` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Users size={12} className="text-slate-400 shrink-0" />
          <span className="text-xs text-slate-300 font-mono">
            {zone.occupancy ?? 0}
          </span>
        </div>
      </div>

      {/* Setpoint badge */}
      <div className="mt-3 pt-3 border-t border-slate-700/60 flex items-center justify-between">
        <span className="text-[11px] text-slate-400">Target setpoint</span>
        <span className="text-[11px] font-bold text-white font-mono">
          {zone.setpoint != null ? `${zone.setpoint.toFixed(1)}°C` : '—'}
          {zone.recommended_delta != null && zone.recommended_delta !== 0 && (
            <span className={`ml-1 text-[10px] ${zone.recommended_delta < 0 ? 'text-blue-400' : 'text-orange-400'}`}>
              adj. {zone.recommended_delta > 0 ? '+' : ''}{zone.recommended_delta}°C
            </span>
          )}
        </span>
      </div>
    </div>
  )
}

export default function ZoneHeatmap({ zones }) {
  return (
    <div>
      <p className="section-title">Zone Status Heatmap</p>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {zones.length === 0
          ? Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="card h-52 animate-pulse bg-surface-700/50 rounded-2xl" />
            ))
          : zones.map((zone) => <ZoneTile key={zone.id || zone.zone_id} zone={zone} />)
        }
      </div>
      {/* Legend */}
      <div className="flex items-center gap-5 mt-3 px-1">
        {[
          { color: 'bg-emerald-500', label: '≥ 75 Comfortable' },
          { color: 'bg-amber-500',   label: '50–75 Moderate' },
          { color: 'bg-red-500',     label: '< 50 Uncomfortable' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className={`w-2.5 h-2.5 rounded-full ${color} opacity-70`} />
            <span className="text-[11px] text-slate-500">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
