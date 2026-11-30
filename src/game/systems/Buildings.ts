import * as THREE from 'three'
import type { AABB } from './Collision'
import { loadModel, MODELS, groundToFloor } from './AssetLoader'

const BUILDING_KEYS = [
  'buildingA', 'buildingB', 'buildingC', 'buildingD',
  'buildingE', 'buildingF', 'buildingG', 'buildingH',
  'shopA', 'shopB', 'shopC', 'shopD', 'shopE'
] as const

/**
 * Place a Kenney city building GLB at (x,z).
 * targetWidth approximates footprint on X; height is scaled proportionally.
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
) {
  const variationSeed = Math.abs(Math.round(x * 13 + z * 7 + floors * 11 + colorIdx * 17))
  const key = BUILDING_KEYS[variationSeed % BUILDING_KEYS.length]
  try {
    const model = await loadModel(MODELS[key])
    // Scale to approximate target footprint width
    const box = new THREE.Box3().setFromObject(model)
    const size = new THREE.Vector3()
    box.getSize(size)
    const sx = size.x > 0.01 ? w / size.x : 1
    const sz = size.z > 0.01 ? d / size.z : 1
    const sizeVariation = 0.90 + (variationSeed % 13) * 0.018
    const s = Math.min(sx, sz) * 0.95 * sizeVariation
    model.scale.setScalar(s)
    model.rotation.y = (((variationSeed % 9) - 4) * 0.035)
    // Slight facade tone variation makes adjacent houses less repetitive.
    model.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || !mesh.material) return
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      materials.forEach((material) => {
        const mat = material as THREE.MeshStandardMaterial
        if (mat.color) mat.color.offsetHSL((variationSeed % 11) * 0.009, 0.025, ((variationSeed % 7) - 3) * 0.018)
      })
    })
    groundToFloor(model)
    // Optional slight height boost for more floors
    if (floors >= 3) {
      model.scale.y *= 1 + (floors - 2) * 0.12
      groundToFloor(model)
    }
    model.position.x = x
    model.position.z = z
    scene.add(model)

    const final = new THREE.Box3().setFromObject(model)
    colliders.push({
      minX: final.min.x - 0.05,
      maxX: final.max.x + 0.05,
      minZ: final.min.z - 0.05,
      maxZ: final.max.z + 0.05
    })
  } catch (e) {
    console.warn('Building GLB failed, skipping', key, e)
    // No procedural fallback – per project request
  }
}
