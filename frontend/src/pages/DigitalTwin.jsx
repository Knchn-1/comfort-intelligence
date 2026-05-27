/**
 * DigitalTwin.jsx — Embedded 3D Three.js building visualization
 * with fullscreen toggle.
 */
import React, { useRef, useState, useEffect } from 'react'
import { Maximize, Minimize, Box, RotateCcw } from 'lucide-react'

export default function DigitalTwin({ sim }) {
  const containerRef = useRef(null)
  const iframeRef = useRef(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', handler)
    return () => document.removeEventListener('fullscreenchange', handler)
  }, [])

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {})
    } else {
      document.exitFullscreen()
    }
  }

  const reloadTwin = () => {
    if (iframeRef.current) {
      iframeRef.current.src = iframeRef.current.src
    }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Info bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Box size={15} className="text-indigo-400" />
            <h2 className="text-sm font-bold text-white">3D Digital Twin</h2>
          </div>
          <span className="badge-indigo">Interactive Three.js</span>
          {sim.weather.isHeatWave && (
            <span className="badge-red text-[9px]">🔥 Heat Wave Active</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reloadTwin}
            className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white border border-gray-700 transition-all"
            title="Reload 3D model">
            <RotateCcw size={14} />
          </button>
          <button onClick={toggleFullscreen}
            className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white border border-gray-700 transition-all"
            title="Toggle Fullscreen">
            {isFullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
          </button>
        </div>
      </div>

      {/* 3D Container */}
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden bg-[#020617] transition-all duration-300
          ${isFullscreen
            ? 'h-screen rounded-none border-0'
            : 'h-[calc(100vh-180px)] rounded-2xl border border-gray-800 shadow-xl'}`}
      >
        <iframe
          ref={iframeRef}
          src="/3d/index.html"
          style={{
            width: '133.33%',
            height: '133.33%',
            transform: 'scale(0.75)',
            transformOrigin: '0 0',
          }}
          className="absolute top-0 left-0 border-0"
          title="3D Digital Twin — Nexus Corporate Tower"
        />

        {/* Overlay controls */}
        <button
          onClick={toggleFullscreen}
          className="absolute top-5 right-5 z-50 p-2.5 rounded-xl bg-gray-900/60 hover:bg-gray-800
                     text-white/70 hover:text-white border border-white/10 backdrop-blur-md
                     transition-all shadow-lg"
          title="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
        </button>

        {/* Zone status overlay */}
        <div className="absolute bottom-4 left-4 z-40 flex gap-2">
          {sim.zones.slice(0, 4).map(z => (
            <div key={z.id}
              className={`px-2.5 py-1.5 rounded-lg backdrop-blur-md text-[10px] font-medium border
                ${z.comfortScore >= 80
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                  : z.comfortScore >= 65
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/25'
                    : 'bg-red-500/15 text-red-300 border-red-500/25'}`}>
              <span className="font-semibold">{z.name.split(' ')[0]}</span>
              <span className="ml-1.5 font-mono">{Math.round(z.comfortScore)}/100</span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer info */}
      <div className="flex items-center justify-between text-[10px] text-gray-600 px-1">
        <span>Nexus Corporate Tower · 6 zones · BACnet/IP integrated</span>
        <span>Use mouse to rotate · Scroll to zoom · Right-click to pan</span>
      </div>
    </div>
  )
}
