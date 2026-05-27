/** AlertFeed — scrollable list of anomaly/fallback/review-flag alerts */
import React from 'react'
import { AlertTriangle, AlertCircle, Info, CheckCircle } from 'lucide-react'

function severityStyle(sev) {
  switch (sev) {
    case 'critical': return { icon: AlertCircle,   cls: 'text-red-400   border-red-500/30   bg-red-500/10' }
    case 'warning':  return { icon: AlertTriangle, cls: 'text-amber-400 border-amber-500/30 bg-amber-500/10' }
    default:         return { icon: Info,           cls: 'text-blue-400  border-blue-500/30  bg-blue-500/10' }
  }
}

function typeLabel(type) {
  return {
    anomaly:  'Safety flag',
    fallback: 'Fallback',
    review:   'Review',
    fault:    'HVAC alert',
  }[type] || type
}

function AlertRow({ alert }) {
  const { icon: Icon, cls } = severityStyle(alert.severity)
  const time = alert.timestamp
    ? new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—'

  return (
    <div className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 animate-slide-in ${cls}`}>
      <Icon size={14} className="mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
            {typeLabel(alert.type)}
          </span>
          {alert.zone_id && (
            <span className="text-[10px] text-slate-500">{alert.zone_id}</span>
          )}
          {alert.resolved && (
            <CheckCircle size={10} className="text-emerald-400" />
          )}
        </div>
        <p className="text-xs leading-snug break-words">{alert.message}</p>
      </div>
      <span className="text-[10px] text-slate-500 shrink-0 font-mono">{time}</span>
    </div>
  )
}

export default function AlertFeed({ alerts }) {
  const sorted = [...(alerts || [])].sort(
    (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
  ).slice(0, 20)

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="section-title mb-0">Alert Feed</p>
        {alerts?.length > 0 && (
          <span className="badge-red">{alerts.filter((a) => !a.resolved).length} active</span>
        )}
      </div>
      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {sorted.length === 0 ? (
          <div className="flex items-center justify-center h-24 text-slate-600 text-sm">
            <CheckCircle size={16} className="mr-2 text-emerald-600" />
            No alerts — all systems normal
          </div>
        ) : (
          sorted.map((a, i) => <AlertRow key={a.id ?? i} alert={a} />)
        )}
      </div>
    </div>
  )
}
