import { CanvasTexture, NearestFilter, Vector4, type Material } from 'three'
import type { Context } from '../internal/context'
import type { SpaceRegion } from './contract'

export type SpaceMode = 'isolate' | 'xray'

// Stop below the ceiling. Without a reliable height use a visual reference only.
export function roomCutHeight(room: SpaceRegion) {
  return (room.heightM ?? 2.1) - 0.02
}

/** Rasterize one plan in local XZ, preserving concavities and inner rings.
 * Sampling this per fragment also cuts shared walls and instanced meshes. */
export function roomMask(room: SpaceRegion) {
  const points = room.footprints.flatMap((f) => f.outer)
  if (!points.length) return
  const x = points.map((p) => p[0]),
    z = points.map((p) => p[1])
  const x0 = Math.min(...x) - 0.2,
    z0 = Math.min(...z) - 0.2
  const width = Math.max(...x) - x0 + 0.2,
    depth = Math.max(...z) - z0 + 0.2
  const canvas = document.createElement('canvas')
  const scale = Math.min(150, 1024 / Math.max(width, depth))
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(depth * scale)
  const pen = canvas.getContext('2d')
  if (!pen) return
  pen.scale(scale, scale)
  pen.translate(-x0, -z0)
  pen.lineWidth = 0.18
  pen.lineJoin = 'round'
  pen.fillStyle = pen.strokeStyle = '#fff'
  for (const f of room.footprints) {
    pen.beginPath()
    for (const ring of [f.outer, ...f.holes]) {
      ring.forEach(([px, pz], i) =>
        i ? pen.lineTo(px, pz) : pen.moveTo(px, pz),
      )
      pen.closePath()
    }
    pen.fill('evenodd')
    // Retain a narrow strip of the adjoining walls on the cut boundary.
    pen.stroke()
  }
  const texture = new CanvasTexture(canvas)
  texture.flipY = false
  texture.generateMipmaps = false
  texture.minFilter = texture.magFilter = NearestFilter
  return {
    texture,
    bounds: new Vector4(x0, z0, canvas.width / scale, canvas.height / scale),
  }
}

export function showRoomContext(
  ctx: Context,
  room: SpaceRegion,
  mode: SpaceMode,
) {
  const mask = roomMask(room)
  if (!mask) return
  const replacements = new Map<Material, Material>()
  const restore: (() => void)[] = []
  function material(source: Material) {
    const cached = replacements.get(source)
    if (cached) return cached
    const copy = source.clone()
    copy.customProgramCacheKey = () => 'space-cut-' + mode
    copy.onBeforeCompile = (shader) => {
      shader.uniforms.roomMask = { value: mask!.texture }
      shader.uniforms.roomBounds = { value: mask!.bounds }
      shader.uniforms.roomFloor = { value: room.floorY }
      shader.uniforms.roomHeight = { value: roomCutHeight(room) }
      shader.vertexShader =
        'varying vec3 roomPosition;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        vec4 roomVertex = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          roomVertex = instanceMatrix * roomVertex;
        #endif
        roomPosition = (modelMatrix * roomVertex).xyz;
      `,
        )
      shader.fragmentShader =
        `
        varying vec3 roomPosition;
        uniform sampler2D roomMask;
        uniform vec4 roomBounds;
        uniform float roomFloor;
        uniform float roomHeight;
      ` +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
        #include <clipping_planes_fragment>
        vec2 roomUV = (roomPosition.xz - roomBounds.xy) / roomBounds.zw;
        float roomY = roomPosition.y - roomFloor;
        if (roomY < -0.12 || roomY > roomHeight || texture2D(roomMask,roomUV).a < 0.5) {
          ${mode === 'isolate' ? 'discard;' : 'if (mod(floor(gl_FragCoord.x) + 2.0 * floor(gl_FragCoord.y), 5.0) > 0.5) discard;'}
        }
      `,
        )
    }
    replacements.set(source, copy)
    return copy
  }
  for (const { mesh } of ctx.model.items) {
    const { material: original, castShadow, receiveShadow } = mesh
    const applied = original.map(material)
    mesh.material = applied
    mesh.castShadow = mesh.receiveShadow = false
    restore.push(() => {
      if (mesh.material !== applied) return
      mesh.material = original
      mesh.castShadow = castShadow
      mesh.receiveShadow = receiveShadow
    })
  }
  return () => {
    restore.forEach((fn) => fn())
    replacements.forEach((m) => m.dispose())
    mask.texture.dispose()
  }
}
