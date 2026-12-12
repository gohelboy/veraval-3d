import { useEffect, useRef, useState } from 'react'
import { drawCityMap } from '../game/drawMap.ts'
import type { MapFilters } from '../game/settings.ts'
import type { MapArea, MapPlace, RoadPolyline } from '../game/WorldGenerator.ts'

type WorldMapProps = {
  roads: RoadPolyline[]
  areas: MapArea[]
  places: MapPlace[]
  filters: MapFilters
  x: number
  z: number
  heading: number
  onFilters: (filters: MapFilters) => void
  onClose: () => void
}

const FILTERS: { key: keyof MapFilters; label: string }[] = [
  { key: 'roads', label: 'Roads' },
  { key: 'parks', label: 'Parks' },
  { key: 'hospitals', label: 'Hospitals' },
  { key: 'worship', label: 'Places of worship' },
  { key: 'civic', label: 'Civic' },
  { key: 'shops', label: 'Shops' },
  { key: 'schools', label: 'Schools' },
]

export function WorldMap({ roads, areas, places, filters, x, z, heading, onFilters, onClose }: WorldMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [center, setCenter] = useState({ x, z })
  const [span, setSpan] = useState(900)
  const drag = useRef<{ x: number; z: number; pointerX: number; pointerY: number } | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const rect = canvas.getBoundingClientRect()
    const width = Math.max(320, Math.floor(rect.width))
    const height = Math.max(240, Math.floor(rect.height))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    drawCityMap(context, width, height, {
      roads,
      areas,
      places,
      filters,
      playerX: x,
      playerZ: z,
      heading,
      centerX: center.x,
      centerZ: center.z,
      span,
    })
  }, [areas, center.x, center.z, filters, heading, places, roads, span, x, z])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      setSpan((current) => Math.min(1400, Math.max(180, current * (event.deltaY > 0 ? 1.12 : 0.88))))
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  return (
    <div className="world-map">
      <div className="world-map-panel">
        <header>
          <div>
            <p className="eyebrow">Veraval, Gujarat</p>
            <h2>Map</h2>
          </div>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </header>
        <canvas
          ref={canvasRef}
          className="world-map-canvas"
          onPointerDown={(event) => {
            drag.current = { x: center.x, z: center.z, pointerX: event.clientX, pointerY: event.clientY }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            const start = drag.current
            const canvas = canvasRef.current
            if (!start || !canvas) return
            const metresPerPixel = span / canvas.clientWidth
            setCenter({
              x: start.x - (event.clientX - start.pointerX) * metresPerPixel,
              z: start.z - (event.clientY - start.pointerY) * metresPerPixel,
            })
          }}
          onPointerUp={() => {
            drag.current = null
          }}
        />
        <div className="map-legend">
          {FILTERS.map((filter) => (
            <label key={filter.key}>
              <input
                type="checkbox"
                checked={filters[filter.key]}
                onChange={(event) => onFilters({ ...filters, [filter.key]: event.target.checked })}
              />
              {filter.label}
            </label>
          ))}
          <p>Names come from the mapped extract. This box has no named school.</p>
        </div>
      </div>
    </div>
  )
}
