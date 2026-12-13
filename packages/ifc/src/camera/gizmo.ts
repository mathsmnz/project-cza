import { Color, Quaternion, Vector3 } from 'three'
import type { Context } from '../internal/context'
import {
  cubeRegions,
  pickRegionByProximity,
  snapDirection,
  viewAngles,
  type ProjectedRegion,
} from './cube'

import type { IsometricCorner, ProjectionMode, SavedCameraView } from './views'
import type { ModelOrientation } from '../presentation/orientation'

export interface GizmoHudBridge {
  getProjection(): ProjectionMode
  setProjection(mode: ProjectionMode): Promise<void>
  getAutoOrtho(): boolean
  setAutoOrtho(enabled: boolean): void
  getSnap(): boolean
  setSnap(enabled: boolean): void
  getCanGoBack(): boolean
  goBack(): Promise<void>
  getIsRolled(): boolean
  resetUp(): Promise<void>
  setIsometric(corner: IsometricCorner): Promise<void>
  architect?: {
    getHasCustomHome(): boolean
    setCustomHome(): boolean
    clearCustomHome(): void
    getSavedViews(): readonly SavedCameraView[]
    saveView(): SavedCameraView | null
    applySavedView(id: string): Promise<void>
    deleteSavedView(id: string): void
  }
  subscribe(listener: () => void): () => void
}

export interface GizmoOptions {
  home: () => Promise<void>
  frame?: () => Promise<void>
  snap?: () => boolean
  roll?: (direction: 'cw' | 'ccw') => Promise<void>
  onAlign?: (isCardinalFace: boolean) => void
  onOrbit?: () => void
  hud?: GizmoHudBridge
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, parent: Element, attributes: Record<string, string> = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value)
  parent.append(element)
  return element
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isCoarsePointer() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
}

export function setupGizmo(
  world: Context['world'],
  homeOrOptions: (() => Promise<void>) | GizmoOptions,
) {
  const options: GizmoOptions = typeof homeOrOptions === 'function'
    ? { home: homeOrOptions }
    : homeOrOptions
  const renderer = world.renderer
  const parent = renderer?.three.domElement.parentElement
  if (!parent || !renderer) return () => {}

  // Sibling of the WebGL canvas so that only painted targets intercept gestures.
  const host = document.createElement('div')
  host.style.cssText = 'position:absolute;top:8px;right:8px;width:min(156px,34%,32vh);pointer-events:none;user-select:none;z-index:2'
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = `
    .gizmo-shell {
      --gizmo-stroke: #74899c;
      --gizmo-hover-fill: #7cd0ff;
      --gizmo-hover-stroke: #076eb3;
      --gizmo-focus-stroke: #04548c;
      --gizmo-text: #1b3044;
      --gizmo-home-fill: #f5f8fc;
      --gizmo-home-stroke: #74899c;
      --gizmo-home-icon: #263c50;
      --gizmo-home-hover: #d4efff;
      --gizmo-arrow-fill: #445b70;
      --gizmo-arrow-stroke: #f5f8fc;
      --gizmo-arrow-hover: #076eb3;
      --gizmo-axis-x: #b82e3d;
      --gizmo-axis-y: #1f7a44;
      --gizmo-axis-z: #225cc0;
      --gizmo-axis-halo: rgba(245, 248, 252, 0.92);
      --gizmo-surface: rgba(245, 248, 252, 0.96);
      --gizmo-surface-hover: #d8f0ff;
      --gizmo-surface-active: #076eb3;
      --gizmo-surface-active-text: #ffffff;
      --gizmo-muted: #50667a;
      --gizmo-divider: rgba(116, 137, 156, 0.3);
      --gizmo-shadow: 0 8px 20px rgba(15, 28, 42, 0.16);
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      pointer-events: none;
    }
    .gizmo-shell[data-theme="dark"] {
      --gizmo-stroke: #5b748c;
      --gizmo-hover-fill: #2779b5;
      --gizmo-hover-stroke: #80d6ff;
      --gizmo-focus-stroke: #9be0ff;
      --gizmo-text: #e4effa;
      --gizmo-home-fill: #1f2d3d;
      --gizmo-home-stroke: #5b748c;
      --gizmo-home-icon: #e0ecf8;
      --gizmo-home-hover: #295275;
      --gizmo-arrow-fill: #a2bad0;
      --gizmo-arrow-stroke: #151e29;
      --gizmo-arrow-hover: #80d6ff;
      --gizmo-axis-x: #f26c79;
      --gizmo-axis-y: #52d184;
      --gizmo-axis-z: #6eaaff;
      --gizmo-axis-halo: rgba(21, 30, 41, 0.92);
      --gizmo-surface: rgba(25, 37, 51, 0.96);
      --gizmo-surface-hover: #295275;
      --gizmo-surface-active: #2779b5;
      --gizmo-surface-active-text: #f4faff;
      --gizmo-muted: #9fb7cc;
      --gizmo-divider: rgba(128, 158, 184, 0.28);
      --gizmo-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
    }
    svg {
      display: block;
      width: 100%;
      overflow: visible;
      font: 600 9px Arial, sans-serif;
      opacity: 0.72;
      transition: opacity 180ms ease;
    }
    .gizmo-shell:hover svg,
    .gizmo-shell:focus-within svg,
    .gizmo-shell.menu-open svg,
    svg:hover, svg:focus-within, svg.is-active, svg.dragging { opacity: 1; }
    .hud-popover {
      position: absolute;
      top: calc(100% + 4px);
      right: 0;
      width: 192px;
      max-height: 260px;
      overflow-y: auto;
      padding: 8px;
      border-radius: 8px;
      border: 1px solid var(--gizmo-home-stroke);
      background: var(--gizmo-surface);
      color: var(--gizmo-text);
      box-shadow: var(--gizmo-shadow);
      font: 500 11.5px/1.3 Arial, sans-serif;
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      gap: 7px;
      z-index: 4;
    }
    .hud-popover[hidden] { display: none; }
    .hud-section-title {
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--gizmo-muted);
      margin: 0;
    }
    .hud-divider {
      height: 1px;
      background: var(--gizmo-divider);
      margin: 1px 0;
    }
    .hud-action {
      width: 100%;
      appearance: none;
      border: 1px solid var(--gizmo-divider);
      background: transparent;
      color: var(--gizmo-text);
      font: 600 11px/1.2 Arial, sans-serif;
      padding: 5px 8px;
      border-radius: 5px;
      cursor: pointer;
      text-align: left;
      transition: background 120ms ease, border-color 120ms ease;
    }
    .hud-action:hover, .hud-action:focus-visible {
      background: var(--gizmo-surface-hover);
      border-color: var(--gizmo-hover-stroke);
      outline: none;
    }
    .hud-check {
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      font-size: 11px;
      user-select: none;
    }
    .hud-check input {
      margin: 0;
      accent-color: var(--gizmo-surface-active);
      cursor: pointer;
    }
    .hud-saved-list {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .hud-saved-row {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .hud-saved-row .hud-action { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hud-del {
      appearance: none;
      border: 1px solid var(--gizmo-divider);
      background: transparent;
      color: var(--gizmo-muted);
      font: 700 11px/1 Arial, sans-serif;
      width: 22px;
      height: 22px;
      border-radius: 5px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .hud-del:hover, .hud-del:focus-visible {
      background: var(--gizmo-surface-hover);
      color: var(--gizmo-text);
      border-color: var(--gizmo-hover-stroke);
      outline: none;
    }
    .hud-row-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px;
    }
    .hud-row-2 .hud-action { text-align: center; padding: 5px 4px; }
    [role=button] { pointer-events: all; cursor: pointer; outline: none; touch-action: none; }
    .hit-pad { fill: transparent; stroke: transparent; pointer-events: all; }
    .cube-hit { fill: transparent; stroke: transparent; stroke-width: 10; stroke-linejoin: round; pointer-events: all; cursor: pointer; touch-action: none; }
    polygon.region {
      stroke: var(--gizmo-stroke);
      stroke-width: 0.85;
      stroke-linejoin: round;
      transition: fill 140ms ease, stroke 140ms ease;
    }
    polygon.region.is-hovered,
    polygon.region:focus-visible {
      fill: var(--gizmo-hover-fill);
      stroke: var(--gizmo-hover-stroke);
    }
    polygon.region:focus-visible {
      stroke: var(--gizmo-focus-stroke);
      stroke-width: 1.8;
    }
    .home-btn .home-bg {
      fill: var(--gizmo-home-fill);
      stroke: var(--gizmo-home-stroke);
      stroke-width: 1;
      transition: fill 140ms ease, stroke 140ms ease;
    }
    .home-btn .home-icon {
      fill: none;
      stroke: var(--gizmo-home-icon);
      stroke-width: 1.7;
      stroke-linejoin: round;
      stroke-linecap: round;
      pointer-events: none;
    }
    .home-btn:hover .home-bg,
    .home-btn:focus-visible .home-bg {
      fill: var(--gizmo-home-hover);
      stroke: var(--gizmo-hover-stroke);
    }
    .home-btn:focus-visible .home-bg {
      stroke: var(--gizmo-focus-stroke);
      stroke-width: 2;
    }
    .home-btn[aria-pressed="true"] .home-bg,
    .home-btn[aria-expanded="true"] .home-bg {
      fill: var(--gizmo-surface-active);
      stroke: var(--gizmo-hover-stroke);
    }
    .home-btn[aria-pressed="true"] .home-icon,
    .home-btn[aria-expanded="true"] .home-icon {
      stroke: var(--gizmo-surface-active-text);
    }
    .arrow-btn .arrow-shape {
      fill: var(--gizmo-arrow-fill);
      stroke: var(--gizmo-arrow-stroke);
      stroke-width: 1;
      stroke-linejoin: round;
      transition: fill 140ms ease, stroke 140ms ease;
    }
    .arrow-btn:hover .arrow-shape,
    .arrow-btn:focus-visible .arrow-shape {
      fill: var(--gizmo-arrow-hover);
      stroke: var(--gizmo-focus-stroke);
    }
    .arrow-btn:focus-visible .arrow-shape { stroke-width: 1.6; }
    .roll-btn .roll-arc {
      fill: none;
      stroke: var(--gizmo-arrow-fill);
      stroke-width: 2;
      stroke-linecap: round;
      transition: stroke 140ms ease;
    }
    .roll-btn .roll-head {
      fill: var(--gizmo-arrow-fill);
      stroke: var(--gizmo-arrow-stroke);
      stroke-width: 0.7;
      stroke-linejoin: round;
      transition: fill 140ms ease, stroke 140ms ease;
    }
    .roll-btn:hover .roll-arc,
    .roll-btn:focus-visible .roll-arc {
      stroke: var(--gizmo-arrow-hover);
    }
    .roll-btn:hover .roll-head,
    .roll-btn:focus-visible .roll-head {
      fill: var(--gizmo-arrow-hover);
      stroke: var(--gizmo-focus-stroke);
    }
    .roll-btn:focus-visible .roll-arc { stroke-width: 2.5; }
    text.face-label {
      pointer-events: none;
      text-anchor: middle;
      dominant-baseline: central;
      fill: var(--gizmo-text);
      letter-spacing: 0.2px;
    }
    .axes { pointer-events: none; }
    .axes line { pointer-events: none; }
    .axes text {
      pointer-events: none;
      text-anchor: middle;
      dominant-baseline: central;
      font-size: 10.5px;
      stroke: var(--gizmo-axis-halo);
      stroke-width: 2.3;
      paint-order: stroke;
    }
    .axes .axis-x { stroke: var(--gizmo-axis-x); }
    .axes .axis-y { stroke: var(--gizmo-axis-y); }
    .axes .axis-z { stroke: var(--gizmo-axis-z); }
    .axes .label-x { fill: var(--gizmo-axis-x); }
    .axes .label-y { fill: var(--gizmo-axis-y); }
    .axes .label-z { fill: var(--gizmo-axis-z); }
    .compass-ring { pointer-events: none; }
    .compass-band {
      fill: rgba(116, 137, 156, 0.16);
      stroke: var(--gizmo-stroke);
      stroke-width: 1.2;
      fill-rule: evenodd;
      pointer-events: all;
      cursor: ew-resize;
      touch-action: none;
      transition: fill 140ms ease, stroke 140ms ease;
    }
    .gizmo-shell[data-theme="dark"] .compass-band {
      fill: rgba(130, 162, 190, 0.18);
    }
    .compass-band:hover {
      fill: rgba(7, 110, 179, 0.22);
      stroke: var(--gizmo-hover-stroke);
    }
    .compass-arrows { pointer-events: none; }
    .compass-btn { pointer-events: all; cursor: pointer; outline: none; touch-action: none; }
    .compass-btn .compass-arrow {
      fill: var(--gizmo-arrow-fill);
      stroke: var(--gizmo-arrow-stroke);
      stroke-width: 0.9;
      stroke-linejoin: round;
      transition: fill 140ms ease, stroke 140ms ease;
    }
    .compass-btn.is-north .compass-arrow {
      fill: var(--gizmo-axis-x);
    }
    .compass-btn.is-project-north .compass-arrow {
      fill: var(--gizmo-hover-stroke);
    }
    .compass-btn:hover .compass-arrow,
    .compass-btn:focus-visible .compass-arrow {
      fill: var(--gizmo-arrow-hover);
      stroke: var(--gizmo-focus-stroke);
      stroke-width: 1.4;
    }
    .compass-btn text {
      pointer-events: none;
      text-anchor: middle;
      dominant-baseline: central;
      font: 700 8.5px Arial, sans-serif;
      fill: var(--gizmo-text);
      stroke: var(--gizmo-axis-halo);
      stroke-width: 2.2;
      paint-order: stroke;
    }
    .compass-btn.is-north text { fill: var(--gizmo-axis-x); font-size: 9px; }
    .compass-btn.is-project-north text { fill: var(--gizmo-hover-stroke); font-size: 8px; }
    svg.dragging, svg.dragging polygon.region, svg.dragging .cube-hit, svg.dragging .compass-band { cursor: grabbing; }
    @media (prefers-reduced-motion: reduce) {
      svg, polygon.region, .home-btn .home-bg, .arrow-btn .arrow-shape { transition: none !important; }
    }
  `
  root.append(style)
  parent.append(host)

  const shell = document.createElement('div')
  shell.className = 'gizmo-shell'
  root.append(shell)

  const panel = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  shell.append(panel)
  panel.setAttribute('viewBox', '0 0 166 166')
  panel.setAttribute('aria-label', 'Orientação do modelo')
  panel.setAttribute('aria-roledescription', 'cubo de orientação')
  panel.setAttribute('role', 'group')

  const { controls } = world.camera
  let coarse = isCoarsePointer()
  let activeTimer: ReturnType<typeof setTimeout> | undefined

  function markActive(holdMs = 0) {
    panel.classList.add('is-active')
    shell.classList.add('is-active')
    if (activeTimer) clearTimeout(activeTimer)
    if (holdMs > 0) {
      activeTimer = setTimeout(() => {
        activeTimer = undefined
        panel.classList.remove('is-active')
        shell.classList.remove('is-active')
      }, holdMs)
    }
  }

  function updateHints() {
    const homeHint = coarse
      ? 'Enquadrar na vista inicial · Toque para restaurar'
      : 'Enquadrar na vista inicial · Clique ou pressione Home'
    resetTitle.textContent = homeHint
    for (const region of regions) {
      const hint = region.face
        ? (coarse
          ? `${region.name} · Toque para alinhar, toque duplo para enquadrar, arraste para girar`
          : `${region.name} · Clique para alinhar, duplo clique para enquadrar, arraste para girar`)
        : (coarse
          ? `${region.name} · Toque para alinhar, arraste para girar`
          : `${region.name} · Clique para alinhar, arraste para girar`)
      region.title.textContent = hint
    }
  }

  function button(element: SVGElement, name: string, action: () => void) {
    element.setAttribute('role', 'button')
    element.setAttribute('aria-label', name)
    element.setAttribute('tabindex', '0')
    const title = svg('title', element)
    title.textContent = name
    element.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        e.stopPropagation()
        markActive(1200)
        action()
      }
    })
    element.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' && !coarse) {
        coarse = true
        updateHints()
      }
      markActive(1600)
    })
    element.addEventListener('click', e => {
      e.stopPropagation()
      if (!dragged && !suppressNextClick) action()
    })
    return title
  }

  const reset = svg('g', panel, { class: 'home-btn' })
  // Expanded hit pad so near-misses around Home don't leak to the canvas.
  svg('circle', reset, { class: 'hit-pad', cx: '18', cy: '18', r: '18' })
  svg('circle', reset, { class: 'home-bg', cx: '18', cy: '18', r: '14' })
  svg('path', reset, {
    class: 'home-icon',
    d: 'M10 17l8-7 8 7 M12 16v9h4v-6h4v6h4v-9',
  })
  const resetTitle = button(reset, 'Enquadrar na vista inicial', () => { void options.home() })

  // Circular satellite buttons around the cube (matching Home's clean icon language).
  let backBtn: SVGGElement | undefined
  let uprightBtn: SVGGElement | undefined
  let projBtn: SVGGElement | undefined
  let projPerspIcon: SVGPathElement | undefined
  let projOrthoIcon: SVGPathElement | undefined
  let projTitle: SVGTitleElement | undefined
  let gearBtn: SVGGElement | undefined

  if (options.frame) {
    const fitIconBtn = svg('g', panel, { class: 'home-btn' })
    svg('circle', fitIconBtn, { class: 'hit-pad', cx: '18', cy: '50', r: '16' })
    svg('circle', fitIconBtn, { class: 'home-bg', cx: '18', cy: '50', r: '12.5' })
    svg('path', fitIconBtn, {
      class: 'home-icon',
      d: 'M12 47v-3h3 M21 44h3v3 M24 53v3h-3 M15 56h-3v-3 M16.5 50h3 M18 48.5v3',
    })
    button(fitIconBtn, 'Enquadrar modelo', () => { void options.frame?.() })
  }

  if (options.hud) {
    backBtn = svg('g', panel, { class: 'home-btn' })
    svg('circle', backBtn, { class: 'hit-pad', cx: '18', cy: '82', r: '16' })
    svg('circle', backBtn, { class: 'home-bg', cx: '18', cy: '82', r: '12.5' })
    svg('path', backBtn, {
      class: 'home-icon',
      d: 'M15 78l-4 4 4 4 M11 82h8a4.5 4.5 0 0 1 0 9h-3',
    })
    button(backBtn, 'Voltar vista', () => { void options.hud?.goBack() })
    backBtn.style.display = 'none'
    backBtn.setAttribute('tabindex', '-1')

    uprightBtn = svg('g', panel, { class: 'home-btn' })
    svg('circle', uprightBtn, { class: 'hit-pad', cx: '50', cy: '18', r: '16' })
    svg('circle', uprightBtn, { class: 'home-bg', cx: '50', cy: '18', r: '12.5' })
    svg('path', uprightBtn, {
      class: 'home-icon',
      d: 'M50 25V11 M46 15l4-4 4 4',
    })
    button(uprightBtn, 'Restaurar vertical', () => { void options.hud?.resetUp() })
    uprightBtn.style.display = 'none'
    uprightBtn.setAttribute('tabindex', '-1')

    // Projection toggle: wireframe 3D cube (Perspective) <-> parallel 2x2 grid (Orthographic).
    projBtn = svg('g', panel, { class: 'home-btn' })
    svg('circle', projBtn, { class: 'hit-pad', cx: '116', cy: '148', r: '16' })
    svg('circle', projBtn, { class: 'home-bg', cx: '116', cy: '148', r: '12.5' })
    projPerspIcon = svg('path', projBtn, {
      class: 'home-icon',
      d: 'M116 141.5l5.8 3.3v6.4l-5.8 3.3-5.8-3.3v-6.4z M116 148v6.5 M116 148l5.8-3.2 M116 148l-5.8-3.2',
    })
    projOrthoIcon = svg('path', projBtn, {
      class: 'home-icon',
      d: 'M110.5 142.5h11v11h-11z M116 142.5v11 M110.5 148h11',
    })
    projOrthoIcon.style.display = 'none'
    projTitle = button(projBtn, 'Alternar projeção ortográfica', () => {
      const next = options.hud!.getProjection() === 'Orthographic' ? 'Perspective' : 'Orthographic'
      void options.hud!.setProjection(next)
    })

    // Compact preferences gear button at bottom-right.
    gearBtn = svg('g', panel, { class: 'home-btn' })
    svg('circle', gearBtn, { class: 'hit-pad', cx: '148', cy: '148', r: '16' })
    svg('circle', gearBtn, { class: 'home-bg', cx: '148', cy: '148', r: '12.5' })
    svg('circle', gearBtn, { class: 'home-icon', cx: '148', cy: '148', r: '2.6' })
    svg('path', gearBtn, {
      class: 'home-icon',
      d: 'M148 141.2v2 M148 152.8v2 M141.2 148h2 M152.8 148h2 M143.2 143.2l1.4 1.4 M151.4 151.4l1.4 1.4 M152.8 143.2l-1.4 1.4 M144.6 151.4l-1.4 1.4',
    })
    svg('circle', gearBtn, { class: 'home-icon', cx: '148', cy: '148', r: '5.1' })
    button(gearBtn, 'Preferências do cubo', () => { setMenuOpen(!menuOpen) })
    gearBtn.setAttribute('aria-haspopup', 'menu')
    gearBtn.setAttribute('aria-expanded', 'false')
  }

  const cube = svg('g', panel, { transform: 'translate(85 78)' })
  // ViewCube-style orientation ring band + 4 cardinal alignment arrows behind the cube
  // so the cube naturally occludes back-side arrows while front/side arrows protrude clearly.
  const compassRing = svg('g', cube, { class: 'compass-ring' })
  const compassRingBand = svg('path', compassRing, { class: 'compass-band' })
  svg('title', compassRingBand).textContent = 'Anel de orientação · Arraste para girar na horizontal'
  compassRing.style.display = 'none'

  const compassArrowsGroup = svg('g', cube, { class: 'compass-arrows' })
  const compassDirs = [new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(-1, 0, 0)]
  const compassButtons = ([0, 1, 2, 3] as const).map((idx) => {
    const group = svg('g', compassArrowsGroup, { class: 'compass-btn' })
    const pad = svg('circle', group, { class: 'hit-pad', r: '11' })
    const arrow = svg('path', group, { class: 'compass-arrow' })
    const label = svg('text', group)
    const defaultName = idx === 0 ? 'Alinhar ao norte' : `Alinhar orientação ${idx * 90}°`
    const title = button(group, defaultName, () => { void alignCompassAzimuth(compassDirs[idx]!) })
    group.setAttribute('tabindex', '-1')
    return { group, pad, arrow, label, title }
  })
  compassArrowsGroup.style.display = 'none'

  // Compact 2D compass shown only in Plan mode when orientation metadata is present.
  let planCompassHost: HTMLDivElement | undefined
  let planCompassNeedle: SVGGElement | undefined
  let planCompassLabel: SVGTextElement | undefined
  let planCompassSvg: SVGSVGElement | undefined

  function ensurePlanCompass() {
    if (planCompassHost) return
    planCompassHost = document.createElement('div')
    planCompassHost.style.cssText = 'position:absolute;top:10px;right:10px;width:46px;height:46px;pointer-events:none;user-select:none;z-index:2'
    planCompassHost.hidden = true
    const pr = planCompassHost.attachShadow({ mode: 'open' })
    const ps = document.createElement('style')
    ps.textContent = `
      svg { display:block; width:100%; height:100%; font:700 9px Arial,sans-serif; }
      circle { fill:rgba(255,255,255,0.92); stroke:#74899c; stroke-width:1.2; }
      .north { fill:#b82e3d; }
      .north.is-project { fill:#50667a; }
      .south { fill:#cbd6e2; }
      text { text-anchor:middle; dominant-baseline:central; fill:#1b3044; }
    `
    pr.append(ps)
    planCompassSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    planCompassSvg.setAttribute('viewBox', '0 0 46 46')
    planCompassSvg.setAttribute('role', 'img')
    svg('circle', planCompassSvg, { cx: '23', cy: '23', r: '20' })
    planCompassNeedle = svg('g', planCompassSvg, { transform: 'translate(23 26)' })
    svg('polygon', planCompassNeedle, { class: 'north', points: '0,-9.5 3.5,0 -3.5,0' })
    svg('polygon', planCompassNeedle, { class: 'south', points: '0,9.5 3.5,0 -3.5,0' })
    planCompassLabel = svg('text', planCompassSvg, { x: '23', y: '9.5' })
    planCompassLabel.textContent = 'N'
    pr.append(planCompassSvg)
    parent!.append(planCompassHost)
  }

  // Invisible expanded rim behind the cube catches grazing touches/clicks on small bevels
  // without capturing distant empty corners of the SVG.
  const cubeHitPath = svg('path', cube, { class: 'cube-hit' })

  function align(direction: Vector3, isCardinalFace = false) {
    const { azimuth, polar } = viewAngles(direction, controls.azimuthAngle)
    options.onAlign?.(isCardinalFace)
    return controls.rotateTo(azimuth, polar, !prefersReducedMotion())
  }

  function alignCompassAzimuth(direction: Vector3) {
    const { azimuth } = viewAngles(direction, controls.azimuthAngle)
    // Preserve current vertical pitch (or tilt slightly off top-down pole so alignment reads clearly).
    const polar = controls.polarAngle < 0.25 ? Math.PI / 3 : controls.polarAngle
    return controls.rotateTo(azimuth, polar, !prefersReducedMotion())
  }

  async function alignAndFrame(direction: Vector3, isCardinalFace = false) {
    await align(direction, isCardinalFace)
    await options.frame?.()
  }

  const cubeData = cubeRegions()
  const regions = cubeData.map((region, index) => {
    const polygon = svg('polygon', cube, { class: 'region' })
    const title = button(polygon, region.name, () => { void align(region.normal, region.face) })
    if (region.face) {
      polygon.addEventListener('dblclick', e => {
        e.preventDefault()
        e.stopPropagation()
        if (!dragged) void alignAndFrame(region.normal, true)
      })
    }
    const label = region.face ? svg('text', cube, { class: 'face-label' }) : null
    if (label) {
      label.textContent = region.name.toUpperCase()
      if (region.name.length >= 7) {
        label.setAttribute('textLength', '36')
        label.setAttribute('lengthAdjust', 'spacingAndGlyphs')
      }
    }
    return { ...region, index, polygon, label, title }
  })

  const arrows = svg('g', cube)
  const arrowButtons: SVGElement[] = []
  const neighbors = ['acima', 'à direita', 'abaixo', 'à esquerda'].map((name, i) => {
    const group = svg('g', arrows, { class: 'arrow-btn', transform: `rotate(${i * 90})` })
    svg('rect', group, { class: 'hit-pad', x: '-16', y: '-62', width: '32', height: '22', rx: '4' })
    svg('path', group, { class: 'arrow-shape', d: 'M-10 -45 L0 -56 L10 -45 Z' })
    const direction = new Vector3()
    button(group, 'Vista ' + name, () => { void align(direction, true) })
    arrowButtons.push(group)
    return direction
  })

  // Curved 90° screen-plane roll arrows (distinct from straight neighbor-face triangles).
  const rollGroup = svg('g', cube)
  const rollButtons: SVGElement[] = []
  if (options.roll) {
    const ccw = svg('g', rollGroup, { class: 'roll-btn' })
    svg('rect', ccw, { class: 'hit-pad', x: '24', y: '-63', width: '22', height: '22', rx: '4' })
    svg('path', ccw, { class: 'roll-arc', d: 'M41 -46 A16 16 0 0 0 29 -56' })
    svg('path', ccw, { class: 'roll-head', d: 'M26 -56 L32 -60 L32 -52 Z' })
    button(ccw, 'Girar vista 90° à esquerda', () => { void options.roll?.('ccw') })
    rollButtons.push(ccw)

    const cw = svg('g', rollGroup, { class: 'roll-btn' })
    svg('rect', cw, { class: 'hit-pad', x: '44', y: '-46', width: '22', height: '22', rx: '4' })
    svg('path', cw, { class: 'roll-arc', d: 'M49 -40 A16 16 0 0 1 58 -28' })
    svg('path', cw, { class: 'roll-head', d: 'M59 -24 L54 -30 L62 -30 Z' })
    button(cw, 'Girar vista 90° à direita', () => { void options.roll?.('cw') })
    rollButtons.push(cw)
  }
  rollGroup.style.display = 'none'

  const triad = svg('g', panel, { class: 'axes', transform: 'translate(22 142)' })
  const axes = (['x', 'y', 'z'] as const).map((axisName, i) => {
    const line = svg('line', triad, { class: `axis-${axisName}`, 'stroke-width': '2', 'stroke-linecap': 'round' })
    const label = svg('text', triad, { class: `label-${axisName}` })
    label.textContent = axisName.toUpperCase()
    return { direction: new Vector3().setComponent(i, 1), line, label }
  })

  updateHints()

  let projectedCandidates: ProjectedRegion[] = []
  let hoveredIndex = -1
  let suppressNextClick = false
  let lastTap: { time: number; index: number } | undefined

  function setHovered(index: number) {
    if (hoveredIndex === index) return
    if (hoveredIndex >= 0) regions[hoveredIndex]?.polygon.classList.remove('is-hovered')
    hoveredIndex = index
    if (hoveredIndex >= 0) regions[hoveredIndex]?.polygon.classList.add('is-hovered')
  }

  function cubePointFromClient(clientX: number, clientY: number): [number, number] | null {
    const rect = panel.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    const svgX = ((clientX - rect.left) / rect.width) * 166
    const svgY = ((clientY - rect.top) / rect.height) * 166
    return [svgX - 85, svgY - 78]
  }

  function resolveCubeRegion(e: PointerEvent): number {
    const pt = cubePointFromClient(e.clientX, e.clientY)
    if (!pt || !projectedCandidates.length) return -1
    return pickRegionByProximity(pt[0], pt[1], projectedCandidates, e.pointerType === 'touch')
  }

  function isCubeTarget(target: EventTarget | null) {
    return target instanceof Element &&
      (target.classList.contains('region') || target.classList.contains('cube-hit'))
  }

  function isRingTarget(target: EventTarget | null) {
    return target instanceof Element && target.classList.contains('compass-band')
  }

  let drag: {
    id: number
    x: number
    y: number
    azimuth: number
    polar: number
    threshold: number
    targetIndex: number
    pointerType: string
    mode: 'cube' | 'ring'
  } | undefined
  let dragged = false

  function finishDrag(applySnap: boolean, activateTap: boolean, e?: PointerEvent) {
    const current = drag
    if (!current) return
    drag = undefined
    panel.classList.remove('dragging')
    if (dragged) {
      if (current.mode === 'cube' && applySnap && options.snap?.()) {
        const snapped = snapDirection(controls.azimuthAngle, controls.polarAngle, cubeData)
        if (snapped) void align(snapped.normal, snapped.face)
      }
      suppressNextClick = true
      setTimeout(() => { suppressNextClick = false }, 0)
      return
    }
    if (activateTap && current.targetIndex >= 0) {
      const region = regions[current.targetIndex]
      if (region) {
        const now = Date.now()
        const isTouchDoubleTap = current.pointerType === 'touch' &&
          region.face &&
          lastTap !== undefined &&
          lastTap.index === region.index &&
          now - lastTap.time < 360
        if (isTouchDoubleTap) {
          lastTap = undefined
          void alignAndFrame(region.normal, region.face)
        } else {
          lastTap = region.face && current.pointerType === 'touch' ? { time: now, index: region.index } : undefined
          void align(region.normal, region.face)
        }
        // Suppress the follow-up synthetic click only when we already acted on pointerup.
        if (e) {
          suppressNextClick = true
          setTimeout(() => { suppressNextClick = false }, 0)
        }
      }
    }
  }

  panel.addEventListener('pointerdown', e => {
    if (e.isPrimary === false || e.button !== 0) return
    dragged = false
    if (e.pointerType === 'touch' && !coarse) {
      coarse = true
      updateHints()
    }
    const ringHit = isRingTarget(e.target)
    if (!ringHit && !isCubeTarget(e.target)) return
    e.stopPropagation()
    markActive(1600)
    const pointerId = e.pointerId ?? 0
    const targetIndex = ringHit ? -1 : resolveCubeRegion(e)
    setHovered(targetIndex)
    if (typeof (e.target as Element).setPointerCapture === 'function') {
      try { (e.target as Element).setPointerCapture(pointerId) } catch { /* synthetic event */ }
    }
    drag = {
      id: pointerId,
      x: e.clientX,
      y: e.clientY,
      azimuth: controls.azimuthAngle,
      polar: controls.polarAngle,
      threshold: e.pointerType === 'touch' ? 9 : 4,
      targetIndex,
      pointerType: e.pointerType || 'mouse',
      mode: ringHit ? 'ring' : 'cube',
    }
  })

  panel.addEventListener('pointermove', e => {
    const pointerId = e.pointerId ?? 0
    if (drag && drag.id === pointerId) {
      e.stopPropagation()
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      if (!dragged && Math.hypot(dx, dy) < drag.threshold) return
      dragged = true
      setHovered(-1)
      panel.classList.add('dragging')
      options.onOrbit?.()
      const nextPolar = drag.mode === 'ring'
        ? drag.polar
        : Math.max(0.0001, Math.min(Math.PI - 0.0001, drag.polar - dy * 0.015))
      void controls.rotateTo(drag.azimuth - dx * 0.015, nextPolar, false)
      return
    }
    if (e.pointerType === 'touch') return
    if (isCubeTarget(e.target)) {
      setHovered(resolveCubeRegion(e))
    } else {
      setHovered(-1)
    }
  })

  panel.addEventListener('pointerup', e => {
    const pointerId = e.pointerId ?? 0
    if (drag?.id !== pointerId) return
    e.stopPropagation()
    markActive(1400)
    finishDrag(true, true, e)
  })

  panel.addEventListener('pointercancel', e => {
    const pointerId = e.pointerId ?? 0
    if (drag?.id !== pointerId) return
    finishDrag(false, false)
  })

  panel.addEventListener('lostpointercapture', e => {
    const pointerId = e.pointerId ?? 0
    if (drag?.id !== pointerId) return
    finishDrag(true, false)
  })

  panel.addEventListener('pointerleave', () => {
    if (!drag) setHovered(-1)
  })

  panel.addEventListener('keydown', e => {
    if (e.key === 'Home') {
      e.preventDefault()
      e.stopPropagation()
      markActive(1200)
      void options.home()
      return
    }
    if (e.key === 'Escape') {
      const active = root.activeElement
      if (active instanceof HTMLElement || active instanceof SVGElement) active.blur()
      return
    }
    const azStep = Math.PI / 4
    const polStep = Math.PI / 6
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      markActive(1200)
      const dir = e.key === 'ArrowLeft' ? 1 : -1
      void controls.rotateTo(controls.azimuthAngle + dir * azStep, controls.polarAngle, !prefersReducedMotion())
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      e.stopPropagation()
      markActive(1200)
      const dir = e.key === 'ArrowUp' ? -1 : 1
      const nextPolar = Math.max(0.0001, Math.min(Math.PI - 0.0001, controls.polarAngle + dir * polStep))
      void controls.rotateTo(controls.azimuthAngle, nextPolar, !prefersReducedMotion())
    }
  })

  function isDarkScene() {
    const bg = world.scene?.three?.background
    if (!(bg instanceof Color)) return false
    return (0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b) < 0.28
  }

  function bestUprightBasis(right: Vector3, up: Vector3) {
    const options90: [Vector3, Vector3][] = [
      [right, up],
      [up, right.clone().negate()],
      [right.clone().negate(), up.clone().negate()],
      [up.clone().negate(), right],
    ]
    let best = options90[0]!
    let bestY = -Infinity
    for (const pair of options90) {
      const py = project(pair[1]).y
      if (py > bestY) {
        bestY = py
        best = pair
      }
    }
    return best
  }

  const rotation = new Quaternion()
  const last = new Quaternion(0, 0, 0, 0)
  const project = (p: Vector3) => p.clone().applyQuaternion(rotation)
  const scale = 37
  let darkTheme: boolean | undefined
  let lastHostSize = 0

  function syncHostSize() {
    const w = parent!.clientWidth
    const h = parent!.clientHeight
    if (!w || !h) return
    const next = Math.max(92, Math.min(156, Math.floor(Math.min(w * 0.34, h * 0.34))))
    if (next !== lastHostSize) {
      lastHostSize = next
      host.style.width = `${next}px`
    }
  }

  // Compact preferences popover anchored to the gear icon (no bottom dock bar).
  let menuOpen = false
  let setMenuOpen = (_open: boolean) => {}
  let cleanupHud: (() => void) | undefined

  if (options.hud) {
    const hud = options.hud
    const stopAll = (el: Element) => {
      for (const evt of ['pointerdown', 'pointerup', 'click', 'dblclick'] as const) {
        el.addEventListener(evt, e => e.stopPropagation())
      }
    }

    const popover = document.createElement('div')
    popover.className = 'hud-popover'
    popover.setAttribute('role', 'menu')
    popover.setAttribute('aria-label', 'Preferências do cubo')
    popover.hidden = true
    stopAll(popover)

    const prefTitle = document.createElement('p')
    prefTitle.className = 'hud-section-title'
    prefTitle.textContent = 'Preferências do cubo'

    const autoOrthoLabel = document.createElement('label')
    autoOrthoLabel.className = 'hud-check'
    const autoOrthoInput = document.createElement('input')
    autoOrthoInput.type = 'checkbox'
    autoOrthoInput.addEventListener('change', () => hud.setAutoOrtho(autoOrthoInput.checked))
    autoOrthoLabel.append(autoOrthoInput, document.createTextNode('Ortográfica nas faces'))

    const snapLabel = document.createElement('label')
    snapLabel.className = 'hud-check'
    const snapInput = document.createElement('input')
    snapInput.type = 'checkbox'
    snapInput.addEventListener('change', () => hud.setSnap(snapInput.checked))
    snapLabel.append(snapInput, document.createTextNode('Encaixar nas vistas'))

    popover.append(prefTitle, autoOrthoLabel, snapLabel)

    let customHomeBtn: HTMLButtonElement | undefined
    let clearHomeBtn: HTMLButtonElement | undefined
    let savedList: HTMLDivElement | undefined
    if (hud.architect) {
      const arch = hud.architect
      const div2 = document.createElement('div')
      div2.className = 'hud-divider'
      const archTitle = document.createElement('p')
      archTitle.className = 'hud-section-title'
      archTitle.textContent = 'Vistas do arquiteto'

      const homeRow = document.createElement('div')
      homeRow.className = 'hud-row-2'
      customHomeBtn = document.createElement('button')
      customHomeBtn.type = 'button'
      customHomeBtn.className = 'hud-action'
      customHomeBtn.addEventListener('click', () => {
        arch.setCustomHome()
        syncHud()
      })
      clearHomeBtn = document.createElement('button')
      clearHomeBtn.type = 'button'
      clearHomeBtn.className = 'hud-action'
      clearHomeBtn.textContent = 'Home padrão'
      clearHomeBtn.addEventListener('click', () => {
        arch.clearCustomHome()
        syncHud()
      })
      homeRow.append(customHomeBtn, clearHomeBtn)

      const saveBtn = document.createElement('button')
      saveBtn.type = 'button'
      saveBtn.className = 'hud-action'
      saveBtn.textContent = '+ Salvar vista atual'
      saveBtn.addEventListener('click', () => {
        arch.saveView()
        syncHud()
      })

      savedList = document.createElement('div')
      savedList.className = 'hud-saved-list'

      popover.append(div2, archTitle, homeRow, saveBtn, savedList)
    }

    shell.append(popover)

    setMenuOpen = (open: boolean) => {
      menuOpen = open
      popover.hidden = !open
      gearBtn?.setAttribute('aria-expanded', String(open))
      shell.classList.toggle('menu-open', open)
    }

    const onDocPointerDown = (e: PointerEvent) => {
      if (!menuOpen) return
      const path = typeof e.composedPath === 'function' ? e.composedPath() : []
      if (!path.includes(host)) setMenuOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) {
        e.stopPropagation()
        setMenuOpen(false)
        gearBtn?.focus()
      }
    }
    document.addEventListener('pointerdown', onDocPointerDown)
    popover.addEventListener('keydown', onKeyDown)

    function syncHud() {
      const isOrtho = hud.getProjection() === 'Orthographic'
      if (projBtn && projPerspIcon && projOrthoIcon && projTitle) {
        projBtn.setAttribute('aria-pressed', String(isOrtho))
        projPerspIcon.style.display = isOrtho ? 'none' : ''
        projOrthoIcon.style.display = isOrtho ? '' : 'none'
        projTitle.textContent = isOrtho
          ? 'Projeção ortográfica · Clique para perspectiva'
          : 'Projeção perspectiva · Clique para ortográfica'
      }
      autoOrthoInput.checked = hud.getAutoOrtho()
      snapInput.checked = hud.getSnap()

      if (backBtn) {
        const showBack = hud.getCanGoBack()
        backBtn.style.display = showBack ? '' : 'none'
        backBtn.setAttribute('tabindex', showBack ? '0' : '-1')
      }
      if (uprightBtn) {
        const showUp = hud.getIsRolled()
        uprightBtn.style.display = showUp ? '' : 'none'
        uprightBtn.setAttribute('tabindex', showUp ? '0' : '-1')
      }
      if (hud.architect && customHomeBtn && clearHomeBtn && savedList) {
        const arch = hud.architect
        const hasHome = arch.getHasCustomHome()
        customHomeBtn.textContent = hasHome ? 'Atualizar Home' : 'Definir Home'
        clearHomeBtn.hidden = !hasHome
        savedList.replaceChildren()
        for (const view of arch.getSavedViews()) {
          const row = document.createElement('div')
          row.className = 'hud-saved-row'
          const goBtn = document.createElement('button')
          goBtn.type = 'button'
          goBtn.className = 'hud-action'
          goBtn.textContent = view.name
          goBtn.addEventListener('click', () => {
            void arch.applySavedView(view.id)
            setMenuOpen(false)
          })
          const delBtn = document.createElement('button')
          delBtn.type = 'button'
          delBtn.className = 'hud-del'
          delBtn.textContent = '×'
          delBtn.setAttribute('aria-label', `Remover ${view.name}`)
          delBtn.addEventListener('click', () => {
            arch.deleteSavedView(view.id)
            syncHud()
          })
          row.append(goBtn, delBtn)
          savedList.append(row)
        }
      }
    }

    const unsubscribe = hud.subscribe(syncHud)
    syncHud()
    cleanupHud = () => {
      unsubscribe()
      document.removeEventListener('pointerdown', onDocPointerDown)
    }
  }

  let lastOrientationKey = ''

  function sceneOrientation(): ModelOrientation | undefined {
    const candidate = world.scene?.three?.userData?.czaOrientation as ModelOrientation | undefined
    if (!candidate || !Array.isArray(candidate.northXZ)) return undefined
    return candidate
  }

  function updatePlanCompass(orientation: ModelOrientation | undefined) {
    if (!orientation) {
      if (planCompassHost) planCompassHost.hidden = true
      return
    }
    ensurePlanCompass()
    if (!planCompassHost || !planCompassNeedle || !planCompassLabel || !planCompassSvg) return
    planCompassHost.hidden = false
    const northVec = new Vector3(orientation.northXZ[0], 0, orientation.northXZ[1])
    world.camera.three.getWorldQuaternion(rotation).invert()
    const projected = project(northVec)
    const screenAngleDeg = (Math.atan2(projected.x, projected.y) * 180) / Math.PI
    planCompassNeedle.setAttribute('transform', `translate(23 26) rotate(${screenAngleDeg.toFixed(1)})`)
    const northPoly = planCompassNeedle.querySelector('.north')
    northPoly?.classList.toggle('is-project', orientation.kind !== 'true')
    planCompassLabel.textContent = orientation.kind === 'true' ? 'N' : 'NP'
    planCompassSvg.setAttribute('aria-label', orientation.label)
  }

  function draw() {
    const plan = world.camera.mode.id === 'Plan'
    const orientation = sceneOrientation()
    if (host.hidden !== plan) {
      host.hidden = plan
      if (plan && menuOpen) setMenuOpen(false)
    }
    if (plan) {
      updatePlanCompass(orientation)
      return
    }
    if (planCompassHost && !planCompassHost.hidden) planCompassHost.hidden = true
    syncHostSize()
    const dark = isDarkScene()
    const themeChanged = dark !== darkTheme
    const orientationKey = orientation ? `${orientation.kind}:${orientation.northXZ[0].toFixed(3)},${orientation.northXZ[1].toFixed(3)}` : ''
    const orientationChanged = orientationKey !== lastOrientationKey
    world.camera.three.getWorldQuaternion(rotation).invert()
    if (!themeChanged && !orientationChanged && last.equals(rotation)) return
    darkTheme = dark
    lastOrientationKey = orientationKey
    const themeName = dark ? 'dark' : 'light'
    panel.dataset.theme = themeName
    shell.dataset.theme = themeName
    last.copy(rotation)

    const aligned = regions.find(r => {
      if (!r.face) return false
      if (project(r.normal).z <= 0.999) return false
      const pu = project(r.up)
      return Math.abs(pu.y) > 0.999 || Math.abs(pu.x) > 0.999
    })
    arrows.style.display = aligned ? '' : 'none'
    for (const btn of arrowButtons) btn.setAttribute('tabindex', aligned ? '0' : '-1')
    rollGroup.style.display = aligned && rollButtons.length ? '' : 'none'
    for (const btn of rollButtons) btn.setAttribute('tabindex', aligned ? '0' : '-1')
    if (aligned) {
      const [screenRight, screenUp] = bestUprightBasis(aligned.right, aligned.up)
      neighbors[0]!.copy(screenUp)
      neighbors[1]!.copy(screenRight)
      neighbors[2]!.copy(screenUp).negate()
      neighbors[3]!.copy(screenRight).negate()
    }

    const nextCandidates: ProjectedRegion[] = []
    const hitSubpaths: string[] = []
    for (const region of regions) {
      const { index, normal, vertices, polygon, label, up, right, kind } = region
      const n = project(normal)
      const visible = n.z > 0.001
      polygon.style.display = visible ? '' : 'none'
      polygon.setAttribute('tabindex', visible ? '0' : '-1')
      if (label) label.style.display = n.z > 0.28 ? '' : 'none'
      if (!visible) continue

      const projectedPts: [number, number][] = []
      let cx = 0
      let cy = 0
      const pointsAttr = vertices.map(vertex => {
        const p = project(vertex)
        const sx = p.x * scale
        const sy = -p.y * scale
        projectedPts.push([sx, sy])
        cx += sx
        cy += sy
        return `${sx},${sy}`
      }).join(' ')
      polygon.setAttribute('points', pointsAttr)
      hitSubpaths.push(`M${projectedPts.map(([x, y]) => `${x},${y}`).join('L')}Z`)
      nextCandidates.push({
        index,
        kind,
        polygon: projectedPts,
        center: [cx / projectedPts.length, cy / projectedPts.length],
      })

      const kindOffset = kind === 'face' ? 0 : kind === 'edge' ? -3 : -5
      if (dark) {
        const light = Math.max(17, Math.min(41, 23 + 11 * n.z + 6 * n.y - 3 * n.x + kindOffset))
        polygon.setAttribute('fill', `hsl(212, 24%, ${light.toFixed(1)}%)`)
      } else {
        const light = Math.max(69, Math.min(96, 78 + 12 * n.z + 7 * n.y - 4 * n.x + kindOffset))
        polygon.setAttribute('fill', `hsl(208, 28%, ${light.toFixed(1)}%)`)
      }

      if (label && n.z > 0.28) {
        const [baseRight, baseUp] = Math.abs(normal.y) > 0.5
          ? bestUprightBasis(right, up)
          : [right, up]
        const r = project(baseRight)
        const u = project(baseUp)
        if (r.x < 0) {
          r.negate()
          u.negate()
        }
        // Keep labels readable and non-clipped on foreshortened faces.
        const stretch = Math.min(1.3, 1 / Math.max(0.35, Math.hypot(u.x, u.y)))
        label.setAttribute('transform', `matrix(${r.x} ${-r.y} ${-u.x * stretch} ${u.y * stretch} ${scale * n.x} ${-scale * n.y})`)
      }
    }
    projectedCandidates = nextCandidates
    cubeHitPath.setAttribute('d', hitSubpaths.join(' '))

    for (const { direction, label, line } of axes) {
      const { x, y } = project(direction)
      line.setAttribute('x2', String(x * 16))
      line.setAttribute('y2', String(-y * 16))
      label.style.display = Math.hypot(x, y) < 0.35 ? 'none' : ''
      label.setAttribute('x', String(x * 23))
      label.setAttribute('y', String(-y * 23))
    }

    if (orientation) {
      const ringOuter = 1.48
      const ringInner = 1.28
      const ringY = -0.82
      const upProj = project(new Vector3(0, 1, 0))
      // Show ground compass ring whenever the pitch isn't strictly edge-on horizontal.
      const showRing = Math.abs(upProj.z) > 0.18
      compassRing.style.display = showRing ? '' : 'none'
      compassArrowsGroup.style.display = showRing ? '' : 'none'
      for (const btn of compassButtons) btn.group.setAttribute('tabindex', showRing ? '0' : '-1')
      if (showRing) {
        const makeCircle = (r: number) => {
          const pts: string[] = []
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * Math.PI * 2
            const p = project(new Vector3(Math.cos(a) * r, ringY, Math.sin(a) * r))
            pts.push(`${i === 0 ? 'M' : 'L'}${(p.x * scale).toFixed(1)},${(-p.y * scale).toFixed(1)}`)
          }
          return `${pts.join(' ')} Z`
        }
        compassRingBand.setAttribute('d', `${makeCircle(ringOuter)} ${makeCircle(ringInner)}`)

        const [nx, nz] = orientation.northXZ
        // East is +90° clockwise from North in XZ plane: (-nz, nx)
        compassDirs[0]!.set(nx, 0, nz)
        compassDirs[1]!.set(-nz, 0, nx)
        compassDirs[2]!.set(-nx, 0, -nz)
        compassDirs[3]!.set(nz, 0, -nx)

        const isTrue = orientation.kind === 'true'
        const trueNames = ['Alinhar ao Norte verdadeiro', 'Alinhar ao Leste', 'Alinhar ao Sul', 'Alinhar ao Oeste']
        const projNames = [
          'Alinhar ao Norte de projeto (planta)',
          'Alinhar a 90° do norte de projeto',
          'Alinhar ao oposto do norte de projeto',
          'Alinhar a 270° do norte de projeto',
        ]
        const trueLetters = ['N', 'L', 'S', 'O'] as const

        compassButtons.forEach((btn, idx) => {
          const dir = compassDirs[idx]!
          const tang = new Vector3(-dir.z, 0, dir.x)
          const isNorth = idx === 0
          const baseR = ringOuter - 0.03
          const tipR = isNorth ? ringOuter + 0.25 : ringOuter + 0.17
          const halfW = isNorth ? 0.14 : 0.10
          const pTip = project(dir.clone().multiplyScalar(tipR).setY(ringY))
          const pLeft = project(dir.clone().multiplyScalar(baseR).addScaledVector(tang, -halfW).setY(ringY))
          const pRight = project(dir.clone().multiplyScalar(baseR).addScaledVector(tang, halfW).setY(ringY))
          btn.arrow.setAttribute(
            'd',
            `M${(pTip.x * scale).toFixed(1)},${(-pTip.y * scale).toFixed(1)} L${(pLeft.x * scale).toFixed(1)},${(-pLeft.y * scale).toFixed(1)} L${(pRight.x * scale).toFixed(1)},${(-pRight.y * scale).toFixed(1)} Z`,
          )

          const pPad = project(dir.clone().multiplyScalar(ringOuter + 0.14).setY(ringY))
          btn.pad.setAttribute('cx', (pPad.x * scale).toFixed(1))
          btn.pad.setAttribute('cy', (-pPad.y * scale).toFixed(1))

          const labelR = isNorth ? ringOuter + 0.36 : ringOuter + 0.28
          const pLbl = project(dir.clone().multiplyScalar(labelR).setY(ringY))
          btn.label.setAttribute('x', (pLbl.x * scale).toFixed(1))
          btn.label.setAttribute('y', (-pLbl.y * scale).toFixed(1))

          btn.group.classList.toggle('is-north', isTrue && isNorth)
          btn.group.classList.toggle('is-project-north', !isTrue && isNorth)
          const text = isTrue ? trueLetters[idx]! : (isNorth ? 'NP' : '')
          btn.label.textContent = text
          btn.label.style.display = text ? '' : 'none'

          const ariaName = isTrue ? trueNames[idx]! : projNames[idx]!
          btn.group.setAttribute('aria-label', ariaName)
          btn.title.textContent = ariaName
        })
      }
    } else {
      compassRing.style.display = 'none'
      compassArrowsGroup.style.display = 'none'
      for (const btn of compassButtons) btn.group.setAttribute('tabindex', '-1')
    }
  }

  renderer.onAfterUpdate.add(draw)
  draw()
  return () => {
    if (activeTimer) clearTimeout(activeTimer)
    cleanupHud?.()
    renderer.onAfterUpdate.remove(draw)
    planCompassHost?.remove()
    host.remove()
  }
}
