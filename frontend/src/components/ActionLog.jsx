/**
 * ActionLog — live scrollable feed of Optimization Engine decisions.
 * Polls GET /api/dashboard/action-log every 15 s.
 * Shows zone, adjustment delta, reason, confidence badge, and status.
 */
import React, { useState, useEffect, useCallback } from 'react'
import axios from 'axios'
import { Brain, CheckCircle2, Clock, ShieldAlert, RefreshCw, Info } from 'lucide-react'

function ComfortInfoTip() {
  const [open, setOpen] = useState(false)
  return (
    <span className="relative inline-block">
      <button onClick={() => setOpen(!open)} className="text-slate-500 hover:text-brand-400 transition-colors" aria-label="Comfort score info">
        <Info size={9} />
      </button>
      {open && (
        <div className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3 rounded-xl bg-surface-800 border border-slate-600 shadow-2xl text-[10px] text-slate-300 leading-relaxed">
          <p className="font-semibold text-white mb-1">Comfort Score Formula</p>
          <p>Based on ASHRAE PMV: comfort_score = 100 − (|PMV| / 3) × 100. A score of 50 = perfectly neutral.</p>
        </div>
      )}
    </span>
  )
}

const STATUS_STYLES = {
  'auto-applied':  { cls: 'border-emerald-500/30 bg-emerald-500/5',  badge: 'bg-emerald-500/20 text-emerald-300', label: 'Auto-applied' },
  'review-queued': { cls: 'border-amber-500/30   bg-amber-500/5',    badge: 'bg-amber-500/20   text-amber-300',   label: 'Queued for review' },
  'held':          { cls: 'border-blue-500/30    bg-blue-500/5',     badge: 'bg-blue-500/20    text-blue-300',    label: 'Hold mode' },
  'overridden':    { cls: 'border-purple-500/30  bg-purple-500/5',   badge: 'bg-purple-500/20  text-purple-300',  label: 'Overridden' },
}

function DeltaBadge({ delta }) {
  if (delta === null || delta === undefined) return null
  if (delta === 0) return (
    <span className="font-mono text-[11px] text-slate-400 px-2 py-0.5 rounded-md bg-slate-700/50">
      No change
    </span>
  )
  const isNeg = delta < 0
  return (
    <span className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-md
      ${isNeg ? 'bg-blue-500/20 text-blue-300' : 'bg-orange-500/20 text-orange-300'}`}>
      Δ{delta > 0 ? '+' : ''}{delta}°C
    </span>
  )
}

function ConfidenceBadge({ confidence, status }) {
  if (status === 'held') return (
    <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center gap-1">
      <ShieldAlert size={9} /> Critical zone
    </span>
  )
  const pct = Math.round((confidence || 0.85) * 100)
  const isHigh = pct >= 70
  return (
    <span className={`text-[10px] px-2 py-0.5 rounded-full border flex items-center gap-1
      ${isHigh
        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
        : 'bg-amber-500/10 text-amber-300 border-amber-500/30'}`}>
      <CheckCircle2 size={9} />
      {pct}% — {isHigh ? 'Auto-applying' : 'Queued for review'}
    </span>
  )
}

function LogEntry({ entry }) {
  const style = STATUS_STYLES[entry.status] || STATUS_STYLES['auto-applied']
  const time  = entry.timestamp
    ? new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—'

  return (
    <div className={`rounded-xl border px-3.5 py-3 space-y-1.5 transition-all ${style.cls}`}>
      {/* Header row */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-mono text-slate-500">[{time}]</span>
        <span className="text-xs font-semibold text-white">{entry.zone_name}</span>
        <DeltaBadge delta={entry.action_delta} />
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${style.badge}`}>
          {style.label}
        </span>
      </div>

      {/* Reason */}
      <p className="text-[11px] text-slate-300 leading-relaxed">{entry.reason}</p>

      {/* Footer: comfort + saving + confidence */}
      <div className="flex items-center gap-3 flex-wrap pt-0.5">
        <span className="text-[10px] text-slate-500">
          Comfort: <span className={`font-semibold ${
            entry.comfort_score >= 80 ? 'text-emerald-400'
            : entry.comfort_score >= 60 ? 'text-amber-400'
            : 'text-red-400'
          }`}>{entry.comfort_score}/100</span> <ComfortInfoTip />
        </span>
        {entry.estimated_saving_inr > 0 && (
          <span className="text-[10px] text-slate-500">
            Est. saving: <span className="text-emerald-400 font-semibold">
              ₹{Math.round(entry.estimated_saving_inr)}/hr
            </span>
          </span>
        )}
        <ConfidenceBadge confidence={entry.confidence} status={entry.status} />
      </div>
    </div>
  )
}

export default function ActionLog({ limit }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState(null)

  const fetchLog = useCallback(async () => {
    try {
      const { data } = await axios.get('/api/dashboard/action-log')
      setEntries(Array.isArray(data) ? data : [])
      setLastUpdated(new Date())
    } catch (_) {
      // silently retry
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLog()
    const interval = setInterval(fetchLog, 12_000)
    return () => clearInterval(interval)
  }, [fetchLog])

  const timeStr = lastUpdated
    ? lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Brain size={14} className="text-brand-400" />
          <p className="section-title mb-0">Optimization Engine {limit ? '— Recent' : '— Full Log'}</p>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-600/20 text-brand-300 border border-brand-500/30 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-400 pulse-dot" />
            live
          </span>
        </div>
        {timeStr && (
          <div className="flex items-center gap-1 text-[10px] text-slate-500">
            <RefreshCw size={9} />
            <span>Updated {timeStr}</span>
          </div>
        )}
      </div>

      {/* Log entries */}
      <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
        {loading ? (
          <div className="flex items-center justify-center h-24 text-slate-500 text-sm">
            <Clock size={14} className="mr-2 animate-spin" />
            Waiting for first optimization cycle…
          </div>
        ) : entries.length === 0 ? (
          <div className="flex items-center justify-center h-24 text-slate-500 text-sm">
            No decisions yet — building simulation starting…
          </div>
        ) : (
          (limit ? entries.slice(0, limit) : entries).map((entry) => (
            <LogEntry key={entry.id || entry.timestamp + entry.zone_id} entry={entry} />
          ))
        )}
      </div>

      {/* Disclaimer */}
      <p className="text-[10px] text-slate-600 mt-3 text-right">
        Decisions are simulation-projected. Live deployment requires direct BMS integration.
      </p>
    </div>
  )
}
