import { useLayoutEffect, useMemo, useRef, useState } from "react"

import { cn } from "@/lib/utils"

const COMET_STEPS = 14

interface BorderBeamProps {
  /**
   * The arc-length (px) of the glowing comet tail along the border.
   */
  size?: number
  /**
   * Optional explicit corner radius (px). If omitted, automatically measured from computed border-radius.
   */
  cornerRadius?: number
  /**
   * Full lap duration in seconds.
   */
  duration?: number
  /**
   * Animation delay offset in seconds.
   */
  delay?: number
  /**
   * Leading head color of the beam.
   */
  colorFrom?: string
  /**
   * Trailing tail color of the beam.
   */
  colorTo?: string
  /**
   * Kept for backward compatibility.
   */
  transition?: unknown
  /**
   * Additional className for the overlay container.
   */
  className?: string
  /**
   * Additional inline style for the overlay container.
   */
  style?: React.CSSProperties
  /**
   * Reverse travel direction (counter-clockwise).
   */
  reverse?: boolean
  /**
   * Initial offset along perimeter (0-100%).
   */
  initialOffset?: number
  /**
   * Stroke width (px) of the border beam.
   */
  borderWidth?: number
}

export const BorderBeam = ({
  className,
  size = 80,
  cornerRadius,
  delay = 0,
  duration = 9,
  colorFrom = "#ffffff",
  colorTo = "#10b981",
  style,
  reverse = false,
  initialOffset = 0,
  borderWidth = 1.25,
}: BorderBeamProps) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [dims, setDims] = useState<{
    w: number
    h: number
    measuredRadius: number
  }>({ w: 0, h: 0, measuredRadius: 16 })

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return

    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const computed = parseFloat(getComputedStyle(el).borderTopLeftRadius)
      const measuredRadius = Number.isFinite(computed) ? computed : 16
      setDims((prev) =>
        prev.w === w && prev.h === h && prev.measuredRadius === measuredRadius
          ? prev
          : { w, h, measuredRadius }
      )
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const geometry = useMemo(() => {
    const inset = borderWidth / 2
    const rw = Math.max(0, dims.w - borderWidth)
    const rh = Math.max(0, dims.h - borderWidth)
    if (rw <= 0 || rh <= 0) return null

    const rawRadius = cornerRadius ?? dims.measuredRadius
    const r = Math.max(0, Math.min(rawRadius - inset, rw / 2, rh / 2))
    const perimeter =
      2 * (rw - 2 * r) + 2 * (rh - 2 * r) + 2 * Math.PI * r

    if (perimeter <= 0) return null

    const x = inset
    const y = inset
    const d =
      r > 0
        ? `M ${x + r} ${y} H ${x + rw - r} A ${r} ${r} 0 0 1 ${x + rw} ${y + r} V ${y + rh - r} A ${r} ${r} 0 0 1 ${x + rw - r} ${y + rh} H ${x + r} A ${r} ${r} 0 0 1 ${x} ${y + rh - r} V ${y + r} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`
        : `M ${x} ${y} H ${x + rw} V ${y + rh} H ${x} Z`

    const beamLen = Math.min(size * 1.25, perimeter * 0.42)
    const initialShift = (initialOffset / 100) * perimeter

    const layers = Array.from({ length: COMET_STEPS }, (_, i) => {
      const t = i / (COMET_STEPS - 1)
      const len = Math.max(2, beamLen * Math.pow(1 - i / COMET_STEPS, 1.15))
      const gap = Math.max(0.01, perimeter - len)
      const strokeColor = `color-mix(in oklab, ${colorFrom} ${Math.round(t * 100)}%, ${colorTo})`
      const strokeOpacity = Number((0.055 + Math.pow(t, 1.6) * 0.24).toFixed(3))
      const beamStart = reverse ? -initialShift : len - initialShift
      const beamEnd = reverse
        ? perimeter - initialShift
        : len - initialShift - perimeter

      return {
        key: i,
        dashArray: `${len} ${gap}`,
        strokeColor,
        strokeOpacity,
        beamStart,
        beamEnd,
      }
    })

    return { d, perimeter, layers }
  }, [
    dims.w,
    dims.h,
    dims.measuredRadius,
    borderWidth,
    cornerRadius,
    size,
    initialOffset,
    colorFrom,
    colorTo,
    reverse,
  ])

  return (
    <div
      ref={containerRef}
      data-slot="border-beam"
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 rounded-[inherit]",
        className
      )}
      style={style}
    >
      {geometry && (
        <svg
          width={dims.w}
          height={dims.h}
          viewBox={`0 0 ${dims.w} ${dims.h}`}
          fill="none"
          className="size-full overflow-visible"
        >
          {geometry.layers.map((layer) => (
            <path
              key={layer.key}
              d={geometry.d}
              pathLength={geometry.perimeter}
              stroke={layer.strokeColor}
              strokeOpacity={layer.strokeOpacity}
              strokeWidth={borderWidth}
              strokeLinecap="butt"
              strokeDasharray={layer.dashArray}
              className="obsidian-beam-stroke"
              style={
                {
                  "--beam-start": `${layer.beamStart}`,
                  "--beam-end": `${layer.beamEnd}`,
                  "--beam-duration": `${duration}s`,
                  "--beam-delay": `${-delay}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </svg>
      )}
    </div>
  )
}
