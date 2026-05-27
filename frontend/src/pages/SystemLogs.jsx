/**
 * SystemLogs.jsx — Complete decision log + alert feed with live updates.
 */
import React from 'react'
import {
  TerminalSquare, Shield, AlertTriangle, AlertCircle,
  Info, CheckCircle
} from 'lucide-react'

/* ── Decision Log Entry ──────────────────────────────────────────────────── */
function DecisionRow({ d }) {
  const stCls = {
    'Auto-applied': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    'Critical zone': 'bg-blue-500/10 text-blue-300 border-blue-500/25',
    'Hold mode':     'bg-blue-500/10 text-blue-300 border-blue-500/25',
    'Eco mode':      'bg-gray-700/40 text-gray-400 border-gray-600',
    'Peak save':     'bg-amber-500/10 text-amber-300 border-amber-500/25',
    'Manual':        'bg-indigo-500/10 text-indigo-300 border-indigo-500/25',
  }[d.status] || 'bg-gray-700/40 text-gray-400 border-gray-600'

  const dCls = d.deltaNum < 0
    ? 'bg-blue-500/15 text-blue-300'
    : d.deltaNum > 0 ? 'bg-orange-500/15 text-orange-300' : 'bg-gray-700/50 text-gray-400'

  const time = new Date(d.timestamp).toLocaleTimeString([], {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  })

  const comfortCls = (d.comfortScore ?? 0) >= 80
    ? 'text-emerald-400' : (d.comfortScore ?? 0) >= 65 ? 'text-amber-400' : 'text-red-400'

  return (
    <div className={`flex items-start gap-3 py-3 border-b border-gray-800/50 last:border-0 animate-slide-in
      ${d.isFeedback ? 'bg-amber-500/[0.03] rounded-lg px-2 -mx-2' : ''}`}>
      <span className="text-[10px] font-mono text-gray-600 w-[62px] shrink-0 pt-0.5">{time}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="text-xs font-semibold text-white">{d.zoneName}</span>
          <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${dCls}`}>{d.delta}</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${stCls}`}>{d.status}</span>
          {d.comfortScore != null && (
            <span className={`text-[10px] font-mono font-semibold ${comfortCls}`}>
              {Math.round(d.comfortScore)}/100
            </span>
          )}
          {d.isFeedback && <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/20">Feedback</span>}
        </div>
        <p className="text-[11px] text-gray-400 leading-relaxed">{d.reason}</p>
      </div>
    </div>
  )
}

/* ── Alert Entry ─────────────────────────────────────────────────────────── */
function AlertRow({ a }) {
  const sev = {
    critical: { icon: AlertCircle,   cls: 'text-red-400 border-red-500/25 bg-red-500/5' },
    warning:  { icon: AlertTriangle, cls: 'text-amber-400 border-amber-500/25 bg-amber-500/5' },
    info:     { icon: Info,          cls: 'text-blue-400 border-blue-500/25 bg-blue-500/5' },
  }[a.severity] || { icon: Info, cls: 'text-blue-400 border-blue-500/25 bg-blue-500/5' }

  const Icon = sev.icon
  const time = new Date(a.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <div className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 animate-slide-in ${sev.cls}`}>
      <Icon size={14} className="mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
            {a.type === 'safety' ? 'Safety Flag' : a.type === 'warning' ? 'Warning' : 'Info'}
          </span>
          {a.zoneId && <span className="text-[10px] text-gray-400 font-mono">{a.zoneId}</span>}
        </div>
        <p className="text-xs leading-snug break-words">{a.message}</p>
      </div>
      <span className="text-[10px] text-gray-400 shrink-0 font-mono">{time}</span>
    </div>
  )
}

/* ── Main Export ──────────────────────────────────────────────────────────── */
export default function SystemLogs({ sim }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 animate-fade-in" style={{ minHeight: 'calc(100vh - 120px)' }}>
      {/* Decision Log */}
      <div className="card p-5 flex flex-col overflow-hidden">
        <div className="flex items-center gap-2 mb-4">
          <TerminalSquare size={14} className="text-emerald-400" />
          <h3 className="text-sm font-bold text-white">Complete Decision Log</h3>
          <span className="badge-green flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> live
          </span>
          <span className="text-[10px] text-gray-400 ml-auto font-mono">{sim.decisions.length} entries</span>
        </div>
        <div className="flex-1 overflow-y-auto pr-1 min-h-0">
          {sim.decisions.length === 0
            ? <p className="text-sm text-gray-400 py-8 text-center">Waiting for first optimization cycle…</p>
            : sim.decisions.map(d => <DecisionRow key={d.id} d={d} />)
          }
        </div>
        <p className="text-[9px] text-gray-600 mt-3 italic shrink-0">
          Decisions are simulation-projected. Live deployment requires direct BMS integration via BACnet/IP.
        </p>
      </div>

      {/* Alert Feed */}
      <div className="card p-5 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Shield size={14} className="text-amber-400" />
            <h3 className="text-sm font-bold text-white">Alert Feed — Safety Flags</h3>
          </div>
          {sim.alerts.length > 0
            ? <span className="badge-red">{sim.alerts.length} active</span>
            : <span className="text-[10px] text-emerald-400 font-medium">✓ All clear</span>
          }
        </div>
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
          {sim.alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-gray-600">
              <CheckCircle size={28} className="text-emerald-600/50 mb-3" />
              <p className="text-sm font-medium">No alerts — all systems nominal</p>
              <p className="text-[10px] text-gray-700 mt-1">All sensors within ASHRAE 55 bounds</p>
            </div>
          ) : (
            sim.alerts.map(a => <AlertRow key={a.id} a={a} />)
          )}
        </div>
      </div>
    </div>
  )
}
