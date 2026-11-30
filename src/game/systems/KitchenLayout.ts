import * as THREE from 'three'
import { loadModel, MODELS, groundToFloor } from './AssetLoader'
import type { AABB } from './Collision'

const WALL_FACE_Z = 5.89   // inner face of the back wall
const LEFT_WALL_X = -5.89  // inner face of the left wall
const DOOR_CLEAR_X = -0.9  // the run must end before the exit door
const AISLE = 1.05         // gap between the appliance run and the cabinet row

type Key = 'fridge' | 'sink' | 'cooker' | 'baseCabinet' | 'wallCabinet'

async function prepare(key: Key, rotY: number, height: number): Promise<THREE.Group | null> {
  try {
    const m = await loadModel(MODELS[key])
    m.rotation.y = rotY
    groundToFloor(m, height)
    return m
  } catch (e) {
    console.warn('Kitchen model failed', key, e)
    return null
  }
}

/** Move model so its min X and max Z sit exactly at the given values */
function snap(m: THREE.Group, minX: number, maxZ: number): THREE.Box3 {
  const b = new THREE.Box3().setFromObject(m)
  m.position.x += minX - b.min.x
  m.position.z += maxZ - b.max.z
  return b.setFromObject(m)
}

function commit(scene: THREE.Scene, colliders: AABB[], m: THREE.Group, b: THREE.Box3) {
  scene.add(m)
  colliders.push({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z })
}

export async function buildKitchen(scene: THREE.Scene, colliders: AABB[]) {
  // Row 1: fridge, sink, cooker, cabinet – flush to each other and to the wall
  const run: Array<[Key, number]> = [
    ['fridge', 1.9], ['sink', 1.0], ['cooker', 1.0], ['baseCabinet', 1.0]
  ]
  let cursor = LEFT_WALL_X
  let frontZ = WALL_FACE_Z
  let sinkCenterX = LEFT_WALL_X + 1.5
  for (const [key, h] of run) {
    const m = await prepare(key, Math.PI, h)
    if (!m) continue
    const box = snap(m, cursor, WALL_FACE_Z)
    if (box.max.x > DOOR_CLEAR_X) {
      console.warn('Kitchen run would block the door, skipped', key)
      continue
    }
    commit(scene, colliders, m, box)
    if (key === 'sink') sinkCenterX = (box.min.x + box.max.x) / 2
    cursor = box.max.x
    frontZ = Math.min(frontZ, box.min.z)
  }

  // Wall cabinet above the sink
  const wc = await prepare('wallCabinet', Math.PI, 0.55)
  if (wc) {
    const wb = new THREE.Box3().setFromObject(wc)
    snap(wc, sinkCenterX - (wb.max.x - wb.min.x) / 2, WALL_FACE_Z)
    wc.position.y += 1.62
    scene.add(wc)
  }

  // Row 2: cabinets only, after an aisle, facing the fridge/sink/cooker
  const rowFront = frontZ - AISLE
  let x = LEFT_WALL_X
  for (let i = 0; i < 12; i++) {
    const m = await prepare('baseCabinet', 0, 1.0)
    if (!m) break
    const probe = new THREE.Box3().setFromObject(m)
    const w = probe.max.x - probe.min.x
    if (x + w * 0.5 > cursor) break
    const box = snap(m, x, rowFront)
    commit(scene, colliders, m, box)
    x = box.max.x
  }
}
