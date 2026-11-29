import * as THREE from 'three'
import { loadModel, MODELS, groundToFloor, tintModel } from './AssetLoader'

const CHAR_KEYS = [
  'charA', 'charB', 'charC', 'charD', 'charE',
  'charF', 'charG', 'charH', 'charI', 'charJ'
] as const

export async function spawnCharacter(
  scene: THREE.Object3D,
  x: number,
  z: number,
  rotY: number,
  variant: number,
  targetHeight = 1.75,
  tint?: number
): Promise<THREE.Group | null> {
  const key = CHAR_KEYS[Math.abs(variant) % CHAR_KEYS.length]
  try {
    const m = await loadModel(MODELS[key])
    m.rotation.y = rotY
    m.position.set(x, 0, z)
    groundToFloor(m, targetHeight)
    if (tint !== undefined) tintModel(m, tint, 0.65)
    scene.add(m)
    return m
  } catch (e) {
    console.warn('Character GLB failed', key, e)
    return null
  }
}
