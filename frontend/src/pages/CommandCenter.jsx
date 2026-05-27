/**
 * CommandCenter.jsx — Executive overview with KPIs, energy impact, Judge Mode,
 * Discomfort Ping, and live AI decision feed.
 */
import React, { useState } from 'react'
import {
  Zap, ThermometerSun, Leaf, AlertTriangle, Brain,
  ShieldAlert, MessageSquareWarning, MessageCircle
} from 'lucide-react'

/* ── KPI Card ────────────────────────────────────────────────────────────── */
function KPICard({ icon: Icon, label, value, unit, bg, border, glow, sub }) {
  return (
    <div className={`rounded-2xl border p-5 flex flex-col justify-between min-h-[115px] transition-all duration-500 ${bg} ${border} ${glow}`}>
      <div className="flex items-center gap-2 mb-2">
        <Icon size={15} className="text-white/80" />
        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400">{label}</p>
      </div>
      <div>
        <p className="text-3xl font-extrabold font-mono text-white leading-none">
          {value}<span className="text-sm font-normal text-gray-400 ml-1">{unit}</span>
        </p>
        {sub && <p className="text-[10px] text-gray-400 mt-1.5">{sub}</p>}
      </div>
    </div>
  )
}

/* ── Energy Impact Panel ─────────────────────────────────────────────────── */
function EnergyImpact({ kpis }) {
  const b = kpis?.baselineKwh ?? 285, o = kpis?.optimizedKwh ?? 217
  const saved = Math.max(0, b - o), inr = Math.round(saved * 7)
  const pct = b > 0 ? Math.round((o / b) * 100) : 60

  return (
    <div className="card p-6">
      <h3 className="text-sm font-bold text-white mb-5">Simulation Energy Impact</h3>
      <div className="grid grid-cols-2 gap-5 mb-5">
        {/* Without AI */}
        <div className="rounded-xl border border-gray-700/60 bg-gray-800/40 p-5">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Without AI (Fixed 22°C)</p>
          <p className="text-3xl font-bold text-gray-300 font-mono">{b.toFixed(1)} <span className="text-sm text-gray-400">kWh</span></p>
          <div className="h-1.5 w-full rounded-full bg-gray-700 mt-4">
            <div className="h-1.5 rounded-full bg-gray-500" style={{ width: '100%' }} />
          </div>
        </div>
        {/* With AI */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 shadow-[0_0_24px_rgba(16,185,129,0.06)]">
          <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider mb-2">With AI Optimization</p>
          <p className="text-3xl font-bold text-emerald-300 font-mono">{o.toFixed(1)} <span className="text-sm text-emerald-600">kWh</span></p>
          <div className="h-1.5 w-full rounded-full bg-gray-700 mt-4 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all duration-700" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
      {saved > 0 && (
        <div className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
          <Zap size={14} className="text-emerald-400 animate-pulse" />
          <span className="text-sm font-bold text-emerald-300">AI saved {saved.toFixed(1)} kWh (₹{inr}) — simulation-projected</span>
        </div>
      )}
    </div>
  )
}

/* ── Decision Entry ──────────────────────────────────────────────────────── */
function DecisionEntry({ d }) {
  const stCls = {
    'Auto-applied': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    'Critical zone': 'bg-blue-500/10 text-blue-300 border-blue-500/25',
    'Hold mode':     'bg-blue-500/10 text-blue-300 border-blue-500/25',
    'Eco mode':      'bg-gray-700/40 text-gray-400 border-gray-600',
    'Peak save':     'bg-amber-500/10 text-amber-300 border-amber-500/25',
    'Manual':        'bg-indigo-500/10 text-indigo-300 border-indigo-500/25',
  }[d.status] || 'bg-gray-700/40 text-gray-400 border-gray-600'

  const dCls = d.deltaNum < 0 ? 'bg-blue-500/15 text-blue-300' : d.deltaNum > 0 ? 'bg-orange-500/15 text-orange-300' : 'bg-gray-700/50 text-gray-400'
  const time = new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  return (
    <div className={`rounded-xl border border-gray-800/80 bg-gray-900/60 px-4 py-3 space-y-1.5 animate-slide-in ${d.isFeedback ? 'border-l-2 !border-l-amber-500' : ''}`}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-mono text-gray-400">[{time}]</span>
        <span className="text-xs font-semibold text-white">{d.zoneName}</span>
        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${dCls}`}>{d.delta}</span>
        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${stCls}`}>{d.status}</span>
      </div>
      <p className="text-[11px] text-gray-300 leading-relaxed">{d.reason}</p>
      <div className="flex items-center gap-3 text-[10px] text-gray-400">
        {d.comfortScore != null && (
          <span>Comfort: <span className={`font-semibold ${d.comfortScore >= 80 ? 'text-emerald-400' : d.comfortScore >= 65 ? 'text-amber-400' : 'text-red-400'}`}>{Math.round(d.comfortScore)}/100</span></span>
        )}
        <span>Confidence: <span className="text-emerald-400 font-semibold">{Math.round(d.confidence * 100)}%</span></span>
      </div>
    </div>
  )
}

/* ── Main Export ──────────────────────────────────────────────────────────── */
export default function CommandCenter({ sim }) {
  const [fbZone, setFbZone] = useState('zone_1')
  const k = sim.kpis

  return (
    <div className="space-y-6 animate-fade-in">
      {/* ── Action Bar: Judge Mode + Discomfort Ping ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={sim.triggerJudgeMode} disabled={sim.judgeModeActive}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border transition-all duration-300
            ${sim.judgeModeActive
              ? 'bg-red-500/20 text-red-300 border-red-500/40 animate-pulse cursor-not-allowed'
              : 'bg-red-500/10 text-red-400 border-red-500/30 hover:bg-red-500/20 hover:shadow-glow-red'}`}>
          <ShieldAlert size={15} />
          {sim.judgeModeActive ? `⚡ Judge Mode (${sim.judgeModePhase})` : '⚡ Judge Mode'}
        </button>

        <div className="flex items-center gap-2 card px-3 py-1.5">
          <MessageSquareWarning size={14} className="text-amber-400" />
          <span className="text-[10px] text-gray-400 font-medium">Discomfort Ping:</span>
          <select value={fbZone} onChange={e => setFbZone(e.target.value)}
            className="bg-gray-800 text-xs text-gray-300 rounded-lg px-2 py-1 border border-gray-700 outline-none cursor-pointer">
            {sim.zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
          <button onClick={() => sim.submitFeedback(fbZone, 'too_hot')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25 transition-all">
            🔥 Too Hot
          </button>
          <button onClick={() => sim.submitFeedback(fbZone, 'too_cold')}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30 hover:bg-blue-500/25 transition-all">
            ❄️ Too Cold
          </button>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <KPICard icon={ThermometerSun} label="Avg Comfort Score"
          value={k?.avgComfort?.toFixed(1) ?? '—'} unit="/100"
          bg="bg-emerald-500/5" border="border-emerald-500/20" glow="shadow-[0_0_20px_rgba(16,185,129,0.08)]"
          sub="ISO 7730 PMV/PPD metric" />
        <KPICard icon={Zap} label="Energy Savings"
          value={k?.energySavingPct?.toFixed(1) ?? '—'} unit="%"
          bg="bg-indigo-500/5" border="border-indigo-500/20" glow="shadow-[0_0_20px_rgba(99,102,241,0.08)]"
          sub="ASHRAE/DOE benchmark validated" />
        <KPICard icon={Leaf} label="CO₂ Avoided"
          value={k?.co2Avoided?.toFixed(1) ?? '—'} unit="kg"
          bg="bg-teal-500/5" border="border-teal-500/20" glow="shadow-[0_0_20px_rgba(20,184,166,0.08)]"
          sub="India CEA 2023: 0.82 kg CO₂/kWh" />
        <KPICard icon={MessageCircle} label="Complaints Resolved ↓"
          value={sim.complaintsResolved} unit=""
          bg={sim.complaintsResolved > 0 ? 'bg-amber-500/5' : 'bg-gray-800/30'}
          border={sim.complaintsResolved > 0 ? 'border-amber-500/20' : 'border-gray-700/60'}
          glow={sim.complaintsResolved > 0 ? 'shadow-[0_0_20px_rgba(245,158,11,0.08)]' : ''}
          sub={sim.complaintsResolved > 0 ? `w₃ feedback loop active — ${sim.complaintsResolved} resolved` : 'No complaints — try Discomfort Ping ↑'} />
        <KPICard icon={AlertTriangle} label="Active Alerts"
          value={k?.activeAlerts ?? 0} unit=""
          bg={k?.activeAlerts > 0 ? 'bg-red-500/5' : 'bg-gray-800/30'}
          border={k?.activeAlerts > 0 ? 'border-red-500/20' : 'border-gray-700/60'}
          glow={k?.activeAlerts > 0 ? 'shadow-[0_0_20px_rgba(239,68,68,0.08)]' : ''}
          sub={k?.activeAlerts > 0 ? 'Safety flags detected' : 'All systems nominal'} />
      </div>

      {/* ── Energy Impact + Decisions ── */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3">
          <EnergyImpact kpis={k} />
        </div>
        <div className="xl:col-span-2 card p-5 flex flex-col max-h-[480px]">
          <div className="flex items-center gap-2 mb-4">
            <Brain size={14} className="text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Recent AI Decisions</h3>
            <span className="badge-green flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> live
            </span>
          </div>
          <div className="space-y-2 flex-1 overflow-y-auto pr-1">
            {sim.decisions.slice(0, 8).map(d => <DecisionEntry key={d.id} d={d} />)}
          </div>
          <p className="text-[9px] text-gray-600 mt-3 italic">
            Decisions are simulation-projected. Live deployment requires direct BMS integration via BACnet/IP.
          </p>
        </div>
      </div>
    </div>
  )
}
