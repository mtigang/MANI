import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { AABB } from './Collision'

type Style = 'traditional' | 'modern' | 'neighborhood' | 'shop' | 'weathered'

type Palette = {
  wall: number
  secondary: number
  trim: number
  glass: number
  metal: number
  accent: number
}

const PALETTES: Palette[] = [
  { wall: 0xb98c62, secondary: 0x9a6b4c, trim: 0xe0c7a6, glass: 0x263e4a, metal: 0x45484a, accent: 0x8e4934 },
  { wall: 0xc7c5bb, secondary: 0x969b9b, trim: 0xe8e5d9, glass: 0x304c59, metal: 0x41494d, accent: 0x667b83 },
  { wall: 0xb5a995, secondary: 0x827c70, trim: 0xe0d5c4, glass: 0x263b45, metal: 0x4a4b49, accent: 0x9b704e },
  { wall: 0xc1aa8d, secondary: 0x856b54, trim: 0xe2d2b9, glass: 0x263f49, metal: 0x3e4547, accent: 0x9b4e36 },
  { wall: 0x9e9587, secondary: 0x6e6a62, trim: 0xbdb4a5, glass: 0x293d43, metal: 0x41413e, accent: 0x785347 }
]

const STYLES: Style[] = ['traditional', 'modern', 'neighborhood', 'shop', 'weathered']

function seeded(seed: number) {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6D2B79F5) | 0
    let t = Math.imul(value ^ (value >>> 15), 1 | value)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Procedural Iranian neighbourhood buildings.
 *
 * Geometry is generated per building and merged into a small number of
 * material batches. This keeps the chunk-owned meshes self-contained, so
 * WorldStreamer can safely dispose them when a chunk unloads.
 */
export async function addDetailedBuilding(
  scene: THREE.Object3D,
  colliders: AABB[],
  x: number,
  z: number,
  w: number,
  d: number,
  floors: number,
  colorIdx: number
): Promise<void> {
  const seed = Math.abs(Math.round(x * 13 + z * 7 + floors * 11 + colorIdx * 17)) >>> 0
  const random = seeded(seed)
  const style = STYLES[seed % STYLES.length]
  const palette = PALETTES[(Math.abs(colorIdx) + Math.floor(random() * PALETTES.length)) % PALETTES.length]
  const floorCount = THREE.MathUtils.clamp(Math.round(floors), 1, 5)
  const floorHeight = style === 'traditional' ? 2.85 : 2.72
  const height = floorCount * floorHeight + 0.32
  // Facades must abut neighbours — use full requested width (no random shrink)
  // so street rows with spacing ≈ w have zero visible gaps between buildings.
  const width = Math.max(w * 1.06, w * (1.05 + random() * 0.03))
  const depth = Math.max(4.2, d * (0.96 + random() * 0.04))
  const group = new THREE.Group()
  group.name = `procedural_building_${style}_${seed}`
  group.position.set(x, 0, z)

  const buckets = new Map<string, THREE.BufferGeometry[]>()
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  const materialDefs: Record<string, THREE.MeshStandardMaterialParameters> = {
    wall: { color: palette.wall, roughness: 0.92 },
    secondary: { color: palette.secondary, roughness: 0.9 },
    trim: { color: palette.trim, roughness: 0.82 },
    glass: { color: palette.glass, roughness: 0.24, metalness: 0.28 },
    metal: { color: palette.metal, roughness: 0.66, metalness: 0.42 },
    accent: { color: palette.accent, roughness: 0.84 },
    sign: { color: 0x26343a, roughness: 0.75 },
    awning: { color: style === 'shop' ? 0x8b4937 : palette.accent, roughness: 0.88 }
  }

  const addBox = (
    bucket: string,
    sx: number, sy: number, sz: number,
    px: number, py: number, pz: number
  ) => {
    const geometry = new THREE.BoxGeometry(sx, sy, sz)
    geometry.translate(px, py, pz)
    const list = buckets.get(bucket) ?? []
    list.push(geometry)
    buckets.set(bucket, list)
  }

  // Main mass, raised plinth and slightly stepped upper floors.
  addBox('wall', width, height - 0.28, depth, 0, (height + 0.28) / 2, 0)
  addBox('secondary', width + 0.12, 0.32, depth + 0.12, 0, 0.16, 0)
  addBox('trim', width + 0.22, 0.16, depth + 0.22, 0, height - 0.08, 0)

  // A subtle floor slab / belt course makes the facade read as separate storeys.
  for (let floor = 1; floor < floorCount; floor++) {
    const y = floor * floorHeight
    addBox('trim', width + 0.06, 0.075, depth + 0.06, 0, y, 0)
  }

  // The road runs along X. Buildings sit on the north/south sides (Z),
  // so their doors, windows, balconies and shopfronts must face along +/-Z.
  for (const side of [-1, 1]) {
    const facadeZ = side * (depth / 2 + 0.025)
    const columns = Math.max(2, Math.floor(width / 2.35))
    const spacing = width / columns
    const windowW = Math.min(1.12, spacing * 0.55)

    for (let floor = 0; floor < floorCount; floor++) {
      const y = floor * floorHeight + 1.28
      for (let col = 0; col < columns; col++) {
        const xPos = -width / 2 + spacing * (col + 0.5)
        const wideWindow = style === 'modern' && random() > 0.58
        const ww = wideWindow ? windowW * 1.35 : windowW
        const wh = style === 'traditional' ? 1.42 : 1.24

        // Recessed opening, glass, outer frame, sill and lintel on the street-facing wall.
        addBox('secondary', ww + 0.16, wh + 0.16, 0.09, xPos, y, facadeZ)
        addBox('glass', ww - 0.12, wh - 0.12, 0.105, xPos, y, facadeZ + side * 0.055)
        addBox('trim', ww + 0.24, 0.075, 0.14, xPos, y + wh / 2 + 0.055, facadeZ + side * 0.075)
        addBox('trim', ww + 0.28, 0.09, 0.16, xPos, y - wh / 2 - 0.055, facadeZ + side * 0.08)
        addBox('trim', 0.075, wh + 0.2, 0.13, xPos - ww / 2 - 0.045, y, facadeZ + side * 0.075)
        addBox('trim', 0.075, wh + 0.2, 0.13, xPos + ww / 2 + 0.045, y, facadeZ + side * 0.075)

        if (style === 'traditional') {
          addBox('metal', ww * 0.78, 0.055, 0.12, xPos, y - 0.12, facadeZ + side * 0.18)
          addBox('metal', ww * 0.78, 0.055, 0.12, xPos, y + 0.12, facadeZ + side * 0.18)
        }

        // Occasional balconies project toward the street.
        if (floor > 0 && (col + floor + seed) % 4 === 0 && width > 7) {
          const balconyW = Math.min(1.75, spacing * 0.82)
          const balconyZ = facadeZ + side * 0.42
          const railZ = facadeZ + side * 0.78
          addBox('secondary', balconyW, 0.12, 0.78, xPos, y - 0.82, balconyZ)
          addBox('metal', balconyW, 0.09, 0.58, xPos, y - 0.51, railZ)
          addBox('metal', 0.1, 0.58, 0.09, xPos - balconyW / 2, y - 0.51, railZ)
          addBox('metal', 0.1, 0.58, 0.09, xPos + balconyW / 2, y - 0.51, railZ)
          for (let rail = 1; rail <= 4; rail++) {
            addBox('metal', 0.045, 0.46, 0.07, xPos - balconyW / 2 + rail * balconyW / 5, y - 0.54, railZ)
          }
        }
      }
    }

    // Downpipes and facade wiring follow the street-facing elevation.
    const pipeX = -width * 0.38
    addBox('metal', 0.09, height - 0.45, 0.09, pipeX, height / 2, facadeZ + side * 0.13)
    if (style === 'weathered' || random() > 0.52) {
      addBox('metal', width * 0.72, 0.045, 0.055, 0, height - 0.42, facadeZ + side * 0.14)
    }

    // External AC units on selected upper floors.
    if (floorCount > 1 && (seed + side) % 2 === 0) {
      const acY = Math.min(height - 1.05, floorHeight * (floorCount - 0.5))
      addBox('metal', 0.66, 0.34, 0.48, width * 0.28, acY, facadeZ + side * 0.28)
      addBox('secondary', 0.42, 0.22, 0.035, width * 0.28, acY, facadeZ + side * 0.53)
    }
  }

  // Roof parapet, rooftop utility room, water tank and antennas.
  addBox('secondary', width + 0.16, 0.72, 0.16, 0, height + 0.34, -depth / 2 + 0.08)
  addBox('secondary', width + 0.16, 0.72, 0.16, 0, height + 0.34, depth / 2 - 0.08)
  addBox('secondary', 0.16, 0.72, depth, -width / 2 + 0.08, height + 0.34, 0)
  addBox('secondary', 0.16, 0.72, depth, width / 2 - 0.08, height + 0.34, 0)
  if (random() > 0.35) {
    addBox('wall', width * 0.28, 1.35, depth * 0.3, width * 0.18, height + 0.98, depth * 0.12)
  }
  if (random() > 0.42) {
    const tankX = (random() - 0.5) * width * 0.45
    const tankZ = (random() - 0.5) * depth * 0.45
    addBox('metal', 0.95, 0.82, 0.95, tankX, height + 1.18, tankZ)
    addBox('trim', 1.02, 0.08, 1.02, tankX, height + 1.62, tankZ)
  }
  addBox('metal', 0.055, 1.55, 0.055, width * 0.31, height + 1.2, depth * 0.2)
  addBox('metal', 0.62, 0.045, 0.045, width * 0.31, height + 1.74, depth * 0.2)

  // Shopfronts are placed on the elevations facing the street (along +/-Z).
  if (style === 'shop' || (seed % 7 === 0 && floorCount >= 2)) {
    for (const side of [-1, 1]) {
      const facadeZ = side * (depth / 2 + 0.11)
      const shopWidth = Math.min(width * 0.7, 4.1)
      addBox('sign', shopWidth, 0.58, 0.16, 0, 2.55, facadeZ)
      addBox('trim', shopWidth + 0.12, 0.075, 0.18, 0, 2.88, facadeZ + side * 0.1)
      addBox('glass', shopWidth * 0.76, 1.78, 0.075, 0, 1.18, facadeZ)
      addBox('metal', 0.12, 1.92, 0.12, -shopWidth * 0.39, 1.18, facadeZ + side * 0.08)
      addBox('metal', 0.12, 1.92, 0.12, shopWidth * 0.39, 1.18, facadeZ + side * 0.08)
      addBox('awning', shopWidth + 0.25, 0.13, 0.72, 0, 2.08, facadeZ + side * 0.38)
      if (random() > 0.5) {
        addBox('metal', shopWidth * 0.72, 1.8, 0.12, 0, 1.15, facadeZ + side * 0.11)
      }
    }
  }

  // Worn buildings get irregular patch panels and small repairs, not a flat
  // uniform cube. These stay subtle and use the same merged material batches.
  if (style === 'weathered') {
    for (let i = 0; i < Math.max(5, floorCount * 3); i++) {
      const side = random() > 0.5 ? -1 : 1
      const patchW = 0.22 + random() * 0.58
      const patchH = 0.12 + random() * 0.36
      const patchX = (random() - 0.5) * width * 0.78
      const patchY = 0.65 + random() * Math.max(0.5, height - 1.2)
      addBox('accent', patchW, patchH, 0.018, patchX, patchY, side * (depth / 2 + 0.012))
    }
  }

  // Main entrances face the street on both rows of buildings.
  for (const side of [-1, 1]) {
    const doorX = width * (random() - 0.5) * 0.34
    const facadeZ = side * (depth / 2 + 0.035)
    addBox('secondary', 1.12, 2.18, 0.12, doorX, 1.12, facadeZ)
    addBox('sign', 0.92, 1.98, 0.13, doorX, 1.03, facadeZ + side * 0.045)
    addBox('trim', 1.28, 0.12, 0.17, doorX, 2.24, facadeZ + side * 0.08)
    addBox('metal', 0.08, 0.09, 0.08, doorX + 0.31, 1.05, facadeZ + side * 0.1)
  }

  for (const [key, geometries] of buckets) {
    const merged = mergeGeometries(geometries, false)
    geometries.forEach(geometry => geometry.dispose())
    if (!merged) continue
    const material = new THREE.MeshStandardMaterial(materialDefs[key])
    materials.set(key, material)
    const mesh = new THREE.Mesh(merged, material)
    if (key === 'glass') mesh.userData.isGlass = true
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = true
    mesh.name = `building_${key}`
    group.add(mesh)
  }

  // A deterministic slight facade tone variation without mutating shared assets.
  if (style === 'traditional' || style === 'neighborhood') {
    group.rotation.y = (random() - 0.5) * 0.025
  }

  scene.add(group)
  const bounds = new THREE.Box3().setFromObject(group)
  colliders.push({
    minX: bounds.min.x - 0.08,
    maxX: bounds.max.x + 0.08,
    minZ: bounds.min.z - 0.08,
    maxZ: bounds.max.z + 0.08
  })
}
