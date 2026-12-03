import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader()
const cache = new Map<string, THREE.Group>()

function baseUrl(path: string) {
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${path.replace(/^\//, '')}`
}

function fixMaterials(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = true
    mesh.receiveShadow = true
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const mat of mats) {
      if (!mat) continue
      const m = mat as THREE.MeshStandardMaterial
      if (mesh.geometry?.attributes?.color) m.vertexColors = true
      if (m.map) {
        m.map.colorSpace = THREE.SRGBColorSpace
        m.map.needsUpdate = true
      }
      // Ensure base color not wiped
      if (m.map && m.color) {
        // keep white multiplier so texture shows true colors
        m.color.setRGB(1, 1, 1)
      }
      m.needsUpdate = true
    }
  })
}

/** Load a GLB once and return a clone ready to place */
export async function loadModel(path: string): Promise<THREE.Group> {
  const url = baseUrl(path)
  let template = cache.get(url)
  if (!template) {
    const gltf = await loader.loadAsync(url)
    template = gltf.scene
    fixMaterials(template)
    cache.set(url, template)
  }
  const clone = template.clone(true)
  // Share geometry (big load-time win). Clone materials so tints stay per-instance.
  clone.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((material) => material.clone())
      : mesh.material.clone()
  })
  return clone
}

export function tintModel(root: THREE.Object3D, color: number, intensity = 0.55) {
  const c = new THREE.Color(color)
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || !mesh.material) return
    const apply = (mat: THREE.Material) => {
      const m = (mat as THREE.MeshStandardMaterial).clone()
      m.color.lerp(c, intensity)
      m.needsUpdate = true
      return m
    }
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(apply)
    else mesh.material = apply(mesh.material)
  })
}

export function placeModel(
  scene: THREE.Scene,
  model: THREE.Group,
  x: number,
  z: number,
  rotY = 0,
  scale = 1
) {
  model.position.set(x, 0, z)
  model.rotation.y = rotY
  if (scale !== 1) model.scale.setScalar(scale)
  scene.add(model)
  return model
}

export const MODELS = {
  sofa: 'assets/models/sofa.glb',
  bed: 'assets/models/double-bed.glb',
  coffeeTable: 'assets/models/coffee-table.glb',
  wardrobe: 'assets/models/wardrobe.glb',
  floorLamp: 'assets/models/floor-lamp.glb',
  chair: 'assets/models/dining-chair.glb',
  fridge: 'assets/models/fridge-freezer.glb',
  sink: 'assets/models/sink-unit.glb',
  cooker: 'assets/models/range-cooker.glb',
  baseCabinet: 'assets/models/base-cabinet.glb',
  wallCabinet: 'assets/models/wall-cabinet.glb',
  policeCar: 'assets/models/vehicles/police.glb',
  policeCarGrab: 'assets/models/vehicles/police-car-grab3d.glb',
  fireTruck: 'assets/models/vehicles/firetruck-grab3d.glb',
  sedan: 'assets/models/vehicles/sedan.glb',
  suv: 'assets/models/vehicles/suv.glb',
  taxi: 'assets/models/vehicles/taxi.glb',
  weapon: 'assets/models/weapons/blaster.glb',
  buildingA: 'assets/models/outdoor/building-type-a.glb',
  buildingB: 'assets/models/outdoor/building-type-b.glb',
  buildingC: 'assets/models/outdoor/building-type-c.glb',
  buildingD: 'assets/models/outdoor/building-type-d.glb',
  buildingE: 'assets/models/outdoor/building-type-e.glb',
  buildingF: 'assets/models/outdoor/building-type-f.glb',
  buildingG: 'assets/models/outdoor/building-type-g.glb',
  buildingH: 'assets/models/outdoor/building-type-h.glb',
  shopA: 'assets/models/outdoor/building-a.glb',
  shopB: 'assets/models/outdoor/building-b.glb',
  shopC: 'assets/models/outdoor/building-c.glb',
  shopD: 'assets/models/outdoor/building-d.glb',
  shopE: 'assets/models/outdoor/building-e.glb',
  charA: 'assets/models/characters/character-a.glb',
  charB: 'assets/models/characters/character-b.glb',
  charC: 'assets/models/characters/character-c.glb',
  charD: 'assets/models/characters/character-d.glb',
  charE: 'assets/models/characters/character-e.glb',
  charF: 'assets/models/characters/character-f.glb',
  charG: 'assets/models/characters/character-g.glb',
  charH: 'assets/models/characters/character-h.glb',
  charI: 'assets/models/characters/character-i.glb',
  charJ: 'assets/models/characters/character-j.glb'
} as const

export function normalizeVehicle(group: THREE.Group, targetLength: number) {
  const box = new THREE.Box3().setFromObject(group)
  const size = new THREE.Vector3()
  box.getSize(size)
  const longest = Math.max(size.x, size.z)
  if (longest > 0.001) group.scale.multiplyScalar(targetLength / longest)
  box.setFromObject(group)
  group.position.y -= box.min.y
}

export function groundToFloor(model: THREE.Group, targetHeight?: number) {
  const box = new THREE.Box3().setFromObject(model)
  const size = new THREE.Vector3()
  box.getSize(size)
  if (targetHeight && size.y > 0.01) {
    model.scale.multiplyScalar(targetHeight / size.y)
    box.setFromObject(model)
  }
  model.position.y -= box.min.y
}

/** AABB from model world bounds with padding */
export function colliderFromObject(obj: THREE.Object3D, pad = 0.1) {
  const box = new THREE.Box3().setFromObject(obj)
  return {
    minX: box.min.x - pad,
    maxX: box.max.x + pad,
    minZ: box.min.z - pad,
    maxZ: box.max.z + pad
  }
}
