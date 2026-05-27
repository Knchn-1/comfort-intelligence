/** OccupancyChart — real occupancy bars + learned pattern line per zone.
 *  Falls back to a synthetic 9-to-5 curve when DB history is sparse,
 *  so the chart never looks empty during a fresh demo. */
import React, { useState, useEffect } from 'react'
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import axios from 'axios'

const ZONE_IDS = ['zone_1','zone_2','zone_3','zone_4','zone_5','zone_6']
const ZONE_NAMES = {
  zone_1: 'Open Office',   zone_2: 'Cafeteria',
  zone_3: 'Server Room',   zone_4: 'Lobby',
  zone_5: 'Exec Suite',    zone_6: 'Car Park',
}

// Realistic synthetic occupancy patterns per zone type (people, 24h)
const SYNTHETIC_PATTERNS = {
  zone_1: [0,0,0,0,0,0,0,5,40,120,150,160,100,155,160,140,120,80,20,5,0,0,0,0],
  zone_2: [0,0,0,0,0,0,0,10,30,40,60,110,120,105,50,30,20,10,5,0,0,0,0,0],
  zone_3: [3,3,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,3,3,3,3,3,3],
  zone_4: [0,0,0,0,0,0,0,5,15,30,35,30,25,28,30,25,20,10,5,0,0,0,0,0],
  zone_5: [0,0,0,0,0,0,0,0,5,10,12,10,8,11,12,10,8,4,0,0,0,0,0,0],
  zone_6: [0,0,0,0,0,0,0,5,20,25,22,18,15,18,22,20,18,15,8,5,2,0,0,0],
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface-700 border border-slate-600 rounded-xl p-3 text-xs space-y-1">
      <p className="text-slate-400">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: {typeof p.value === 'number' ? Math.round(p.value) : p.value} people
        </p>
      ))}
    </div>
  )
}

export default function OccupancyChart() {
  const [selectedZone, setSelectedZone] = useState('zone_1')
  const [data, setData] = useState(null)

  useEffect(() => {
    let cancelled = false
    axios.get('/api/dashboard/occupancy').then(({ data: d }) => {
      if (!cancelled) setData(d)
    }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  const zoneData = data?.[selectedZone]
  const real     = zoneData?.real     || []
  const learned  = zoneData?.learned  || []

  // Merge real 24h data by hour
  const hourlyReal = Array.from({ length: 24 }, (_, h) => {
    const readings = real.filter((r) => new Date(r.timestamp).getUTCHours() === h)
    const avg = readings.length
      ? readings.reduce((s, r) => s + r.occupancy, 0) / readings.length
      : null
    return { hour: `${String(h).padStart(2, '0')}:00`, real: avg }
  })

  // Learned pattern from DB (30-day rolling)
  const learnedMap = Object.fromEntries(learned.map((l) => [l.hour, l.mean_occupancy]))

  // Synthetic fallback: use if DB has < 4 learned slots for this zone
  const useSynthetic = learned.length < 4
  const synth = SYNTHETIC_PATTERNS[selectedZone] || []

  const chartData = hourlyReal.map((d, h) => ({
    ...d,
    learned: useSynthetic
      ? synth[h] ?? null
      : (learnedMap[h] ?? null),
  }))

  const learnedLabel = useSynthetic
    ? 'Default pattern (building learning in progress)'
    : 'Learned 30-day pattern'

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="section-title mb-0">Occupancy Pattern</p>
        {useSynthetic && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
            Default pattern active — AI learning in progress
          </span>
        )}
      </div>
      <div className="card p-5">
        {/* Zone selector */}
        <div className="flex flex-wrap gap-2 mb-4">
          {ZONE_IDS.map((id) => (
            <button
              key={id}
              onClick={() => setSelectedZone(id)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all duration-150
                ${selectedZone === id
                  ? 'bg-brand-500 text-white shadow-glow'
                  : 'bg-surface-700 text-slate-400 hover:text-white hover:bg-surface-600'}`}
            >
              {ZONE_NAMES[id]}
            </button>
          ))}
        </div>

        <ResponsiveContainer width="100%" height={220}>
          <ComposedChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="hour" tick={{ fontSize: 9 }} interval={3} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="real" name="Live occupancy (today)"
              fill="#6366f1" opacity={0.75} radius={[3, 3, 0, 0]} />
            <Line type="monotone" dataKey="learned" name={learnedLabel}
              stroke="#25a26e" strokeWidth={2.5} dot={false}
              strokeDasharray="5 3" connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
        <p className="text-[11px] text-slate-500 mt-2">
          Bars: live sensor readings today · Dashed line: {useSynthetic ? 'typical business hours pattern' : '30-day learned baseline'}
        </p>
      </div>
    </div>
  )
}
