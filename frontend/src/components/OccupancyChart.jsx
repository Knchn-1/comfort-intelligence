/** OccupancyChart — real occupancy bars + learned pattern line per zone */
import React, { useState } from 'react'
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import axios from 'axios'
import { useEffect } from 'react'

const ZONE_IDS = ['zone_1','zone_2','zone_3','zone_4','zone_5','zone_6']
const ZONE_NAMES = {
  zone_1: 'Open Office',   zone_2: 'Cafeteria',
  zone_3: 'Server Room',   zone_4: 'Lobby',
  zone_5: 'Exec Suite',    zone_6: 'Car Park',
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface-700 border border-slate-600 rounded-xl p-3 text-xs space-y-1">
      <p className="text-slate-400">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: {typeof p.value === 'number' ? p.value.toFixed(1) : p.value}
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
  const real     = zoneData?.real || []
  const learned  = zoneData?.learned || []

  // Build hourly chart data — merge real (last 24h) + learned pattern
  const hourlyReal = Array.from({ length: 24 }, (_, h) => {
    const readings = real.filter((r) => new Date(r.timestamp).getUTCHours() === h)
    const avg = readings.length ? readings.reduce((s, r) => s + r.occupancy, 0) / readings.length : null
    return { hour: `${String(h).padStart(2, '0')}:00`, real: avg }
  })

  const learnedMap = Object.fromEntries(learned.map((l) => [l.hour, l.mean_occupancy]))
  const chartData = hourlyReal.map((d) => ({
    ...d,
    learned: learnedMap[parseInt(d.hour)] ?? null,
  }))

  return (
    <div>
      <p className="section-title">Occupancy Pattern</p>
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

        <ResponsiveContainer width="100%" height={200}>
          <ComposedChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="hour" tick={{ fontSize: 9 }} interval={3} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip content={<CustomTooltip />} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="real" name="Actual Occupancy"
              fill="#6366f1" opacity={0.7} radius={[2, 2, 0, 0]} />
            <Line type="monotone" dataKey="learned" name="Learned Pattern"
              stroke="#25a26e" strokeWidth={2} dot={false}
              strokeDasharray="5 3" connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
        <p className="text-[11px] text-slate-500 mt-2">
          Bars: real 24h occupancy · Dashed line: learned 30-day pattern for today
        </p>
      </div>
    </div>
  )
}
