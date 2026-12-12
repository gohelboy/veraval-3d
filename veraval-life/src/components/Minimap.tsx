import { useEffect, useRef } from 'react'
import { drawCityMap } from '../game/drawMap.ts'
import type { MapFilters } from '../game/settings.ts'
import type { MapArea, MapPlace, RoadPolyline } from '../game/WorldGenerator.ts'

type MinimapProps = {
  roads: RoadPolyline[]
  areas: MapArea[]
  places: MapPlace[]
  filters: MapFilters
  x: number
  z: number
  heading: number
  onOpen: () => void
}

const SIZE = 168

export function Minimap({ roads, areas, places, filters, x, z, heading, onOpen }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    drawCityMap(context, SIZE, SIZE, {
      roads,
      areas,
      places,
      filters,
      playerX: x,
      playerZ: z,
      heading,
      centerX: 0,
      centerZ: 0,
      span: 1100,
    })
  }, [areas, filters, heading, places, roads, x, z])

  return (
    <canvas
      ref={canvasRef}
      className="minimap"
      width={SIZE}
      height={SIZE}
      role="button"
      tabIndex={0}
      aria-label="Open the Veraval map"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onOpen()
      }}
    />
  )
}
