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
  const key = BUILDING_KEYS[Math.abs(colorIdx) % BUILDING_KEYS.length]
  try {
    const model = await loadModel(MODELS[key])
    // Scale to approximate target footprint width
    const box = new THREE.Box3().setFromObject(model)
    const size = new THREE.Vector3()
    box.getSize(size)
    const sx = size.x > 0.01 ? w / size.x : 1
    const sz = size.z > 0.01 ? d / size.z : 1
    const s = Math.min(sx, sz) * 0.95
    model.scale.setScalar(s)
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
