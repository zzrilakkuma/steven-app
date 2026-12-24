'use client'

import { useEffect, useRef, useState } from 'react'
import type { Circle, Map as LeafletMap, Marker } from 'leaflet'
import { nearest, type DotKind, type LatLng, type Point } from '@/lib/hunt/map'

/** 地圖上的一個點，已經決定好樣子與唸法。 */
export type Dot = { key: string; at: LatLng; kind: DotKind; count: number; label: string; selected: boolean }

type Options = {
  center: LatLng
  centerName: string
  radiusM: number
  dots: Dot[]
  classes: { dotButton: string; dot: string; station: string; circle: string }
  /** 點到某個點；點在空地是 null。 */
  onPick: (key: string | null) => void
}

/** loading → ready；failed 是地圖程式本身沒載到。tilesFailed 只是底圖圖磚載不到，點和圈還在。 */
type State = { status: 'loading' | 'ready' | 'failed'; tilesFailed: boolean }

// OpenStreetMap 的圖磚：免費、不用金鑰。規範要求清楚署名、不大量預抓、帶 Referer
// https://operations.osmfoundation.org/policies/tiles/
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 貢獻者'
const MAX_ZOOM = 19
const MIN_ZOOM = 11
const FIT_PADDING: [number, number] = [12, 12]
/** 手指離點中心多遠還算點到：觸控目標 48 的一半。 */
const TAP_RADIUS = 24
/** 能拖到多遠：圈的直徑的 3 倍，不會迷路，也不會抓一堆用不到的圖磚。 */
const PAN_LIMIT = 3

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Leaflet 的生命週期都關在這裡：React 只給點的清單，不碰地圖的 DOM。 */
export function useLeafletMap(options: Options) {
  const box = useRef<HTMLDivElement>(null)
  const latest = useRef(options)
  const map = useRef<{ L: typeof import('leaflet'); map: LeafletMap; circle: Circle } | null>(null)
  const markers = useRef(new Map<string, { marker: Marker; button: HTMLButtonElement }>())
  const [state, setState] = useState<State>({ status: 'loading', tilesFailed: false })

  useEffect(() => {
    latest.current = options
  })

  const { center, centerName, radiusM } = options
  useEffect(() => {
    let cancelled = false
    const drawn = markers.current

    async function start() {
      const L = (await import('leaflet')).default
      if (cancelled || !box.current) return
      const { classes } = latest.current
      const calm = reducedMotion()
      const m = L.map(box.current, {
        zoomControl: false, // 手機用雙指或點兩下；鍵盤 +／- 也可以
        attributionControl: false,
        zoomSnap: 0, // 雙指停在哪就是哪，圈也剛好貼滿畫面
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        maxBounds: L.latLng(center).toBounds(radiusM * 2 * PAN_LIMIT),
        zoomAnimation: !calm,
        fadeAnimation: !calm,
        markerZoomAnimation: !calm,
        inertia: !calm,
      })
      m.fitBounds(L.latLng(center).toBounds(radiusM * 2), { padding: FIT_PADDING, animate: false })
      L.control.attribution({ prefix: false }).addTo(m)
      L.tileLayer(TILE_URL, { maxZoom: MAX_ZOOM, attribution: ATTRIBUTION, referrerPolicy: 'strict-origin-when-cross-origin' })
        .on('tileload', () => setState((s) => (s.tilesFailed ? { ...s, tilesFailed: false } : s)))
        .on('tileerror', () => setState((s) => (s.tilesFailed ? s : { ...s, tilesFailed: true })))
        .addTo(m)
      const circle = L.circle(center, { radius: radiusM, interactive: false, className: classes.circle }).addTo(m)
      const name = document.createElement('span')
      name.textContent = centerName
      L.marker(center, { interactive: false, keyboard: false, icon: L.divIcon({ className: classes.station, html: name, iconSize: undefined }) }).addTo(m)
      m.on('click', (e) => pickAt(e.containerPoint))
      map.current = { L, map: m, circle }
      setState((s) => ({ ...s, status: 'ready' }))
    }

    function pickAt(tap: Point) {
      const m = map.current?.map
      if (!m) return
      const { dots, onPick } = latest.current
      const points = dots.map((d) => ({ key: d.key, point: m.latLngToContainerPoint(d.at) }))
      onPick(nearest(points, tap, TAP_RADIUS)?.key ?? null)
    }

    start().catch(() => {
      if (!cancelled) setState((s) => ({ ...s, status: 'failed' }))
    })
    return () => {
      cancelled = true
      map.current?.map.remove()
      map.current = null
      drawn.clear()
    }
  }, [center, centerName, radiusM])

  const { dots, classes } = options
  useEffect(() => {
    const current = map.current
    if (state.status !== 'ready' || !current) return
    const { L, map: m } = current
    const drawn = markers.current
    const keys = new Set(dots.map((d) => d.key))
    for (const [key, { marker }] of drawn) {
      if (keys.has(key)) continue
      marker.remove()
      drawn.delete(key)
    }
    for (const dot of dots) {
      let entry = drawn.get(dot.key)
      if (!entry) {
        // 只建一次、之後只改屬性：鍵盤焦點和變色的過場才留得住
        const button = document.createElement('button')
        button.type = 'button'
        const face = document.createElement('span')
        button.append(face)
        const marker = L.marker(dot.at, { keyboard: false, icon: L.divIcon({ className: classes.dotButton, html: button, iconSize: undefined }) })
        marker.on('click', (e) => {
          // 鍵盤按下的 click 沒有座標（detail 是 0），就是這個點自己
          if (e.originalEvent.detail === 0) latest.current.onPick(dot.key)
          else m.fire('click', { containerPoint: m.mouseEventToContainerPoint(e.originalEvent) })
        })
        marker.addTo(m)
        entry = { marker, button }
        drawn.set(dot.key, entry)
      }
      const face = entry.button.firstElementChild as HTMLSpanElement
      face.className = classes.dot
      face.dataset.kind = dot.kind
      face.textContent = dot.count > 1 ? String(dot.count) : ''
      face.toggleAttribute('data-count', dot.count > 1)
      face.toggleAttribute('data-selected', dot.selected)
      entry.button.setAttribute('aria-label', dot.label)
      entry.button.setAttribute('aria-pressed', String(dot.selected))
      // 重疊時：選到的在最上面，再來是沒看過的
      entry.marker.setZIndexOffset(dot.selected ? 2000 : dot.kind === 'unseen' ? 1000 : 0)
    }
  }, [dots, classes, state.status])

  return {
    box,
    ...state,
    /** 點被小卡蓋住時把地圖往上推，讓它露出來。 */
    reveal(at: LatLng, coveredBottom: number) {
      map.current?.map.panInside(at, {
        paddingTopLeft: [TAP_RADIUS, TAP_RADIUS],
        paddingBottomRight: [TAP_RADIUS, coveredBottom + TAP_RADIUS],
        animate: !reducedMotion(),
      })
    },
    /** 回到剛打開時的樣子：整個圈。 */
    showAll() {
      const current = map.current
      current?.map.fitBounds(current.circle.getBounds(), { padding: FIT_PADDING, animate: !reducedMotion() })
    },
  }
}
